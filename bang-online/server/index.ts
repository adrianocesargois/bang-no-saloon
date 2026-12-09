import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import { RoomManager, type Room } from './rooms';
import { flushAll } from './persistence';
import type { Ack, Action, RoomSettings } from '../shared/protocol';

const PORT = Number(process.env.PORT ?? 3000);
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CORS_ORIGIN?.split(',') ?? true },
  pingInterval: 10_000,
  pingTimeout: 15_000,
  connectionStateRecovery: { maxDisconnectionDuration: 0 },
});

// sockets de cada jogador (um jogador pode ter mais de uma aba aberta)
const playerSockets = new Map<string, Set<string>>();
const key = (code: string, pid: string) => `${code}:${pid}`;

function broadcast(room: Room) {
  const info = rooms.info(room);
  io.to('room:' + room.code).emit('room:state', info);
  for (const p of room.players) {
    const set = playerSockets.get(key(room.code, p.id));
    if (!set?.size) continue;
    const view = rooms.view(room, p.id);
    for (const sid of set) io.to(sid).emit('game:view', view);
  }
}

const rooms = new RoomManager(broadcast);
rooms.restore();
setInterval(() => rooms.sweep(), 30_000).unref();

// ------------------------------------------------------------------ HTTP
app.get('/health', (_req, res) => { res.json({ ok: true, version: '1.11', rooms: rooms.rooms.size }); });
const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = [path.join(here, 'public'), path.join(here, '../dist/public')].find(d => fs.existsSync(path.join(d, 'index.html')));
if (publicDir) {
  app.use(express.static(publicDir, { maxAge: '1h', index: false }));
  app.get(/.*/, (_req, res) => { res.sendFile(path.join(publicDir, 'index.html')); });
} else {
  app.get('/', (_req, res) => { res.send('Servidor do jogo ativo. Rode "npm run dev:client" para a interface.'); });
}

// ------------------------------------------------------------------ helpers
interface SockData { code?: string; playerId?: string; lastChat?: number; bucket?: number; bucketTs?: number }
const str = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
const cleanName = (v: unknown) => str(v, 18) || 'Forasteiro';
const cleanAvatar = (v: unknown) => Math.max(0, Math.min(15, Math.floor(Number(v) || 0)));

function limited(sock: Socket): boolean {
  const d = sock.data as SockData;
  const now = Date.now();
  d.bucket = Math.min(40, (d.bucket ?? 40) + ((now - (d.bucketTs ?? now)) / 1000) * 20);
  d.bucketTs = now;
  if (d.bucket < 1) return true;
  d.bucket -= 1;
  return false;
}

function attach(sock: Socket, room: Room, playerId: string) {
  detach(sock);
  const d = sock.data as SockData;
  d.code = room.code;
  d.playerId = playerId;
  sock.join('room:' + room.code);
  const k = key(room.code, playerId);
  if (!playerSockets.has(k)) playerSockets.set(k, new Set());
  playerSockets.get(k)!.add(sock.id);
  sock.emit('chat:history', room.chat.slice(-60));
  rooms.setConnected(room, playerId, true);
  broadcast(room);
}

function detach(sock: Socket) {
  const d = sock.data as SockData;
  if (!d.code || !d.playerId) return;
  const k = key(d.code, d.playerId);
  const set = playerSockets.get(k);
  set?.delete(sock.id);
  sock.leave('room:' + d.code);
  const room = rooms.rooms.get(d.code);
  if (room && !set?.size) {
    playerSockets.delete(k);
    rooms.setConnected(room, d.playerId, false);
  }
  d.code = undefined;
  d.playerId = undefined;
}

function ctx(sock: Socket) {
  const d = sock.data as SockData;
  const room = d.code ? rooms.rooms.get(d.code) : undefined;
  return room && d.playerId ? { room, playerId: d.playerId } : null;
}

// ------------------------------------------------------------------ sockets
io.on('connection', sock => {
  sock.on('room:create', (p: { name?: string; avatar?: number; settings?: Partial<RoomSettings> }, ack: Ack<{ code: string; playerId: string; token: string }>) => {
    if (typeof ack !== 'function') return;
    if (limited(sock)) return ack({ ok: false, error: 'Muitas tentativas. Aguarde um instante.' });
    const { room, player } = rooms.create(cleanName(p?.name), cleanAvatar(p?.avatar), p?.settings);
    attach(sock, room, player.id);
    ack({ ok: true, code: room.code, playerId: player.id, token: player.token });
  });

  sock.on('room:join', (p: { code?: string; name?: string; avatar?: number }, ack: Ack<{ code: string; playerId: string; token: string }>) => {
    if (typeof ack !== 'function') return;
    if (limited(sock)) return ack({ ok: false, error: 'Muitas tentativas. Aguarde um instante.' });
    const code = str(p?.code, 8).toUpperCase();
    const r = rooms.join(code, cleanName(p?.name), cleanAvatar(p?.avatar));
    if ('error' in r) return ack({ ok: false, error: r.error });
    attach(sock, r.room, r.player.id);
    ack({ ok: true, code: r.room.code, playerId: r.player.id, token: r.player.token });
  });

  sock.on('room:resume', (p: { code?: string; token?: string }, ack: Ack<{ code: string; playerId: string }>) => {
    if (typeof ack !== 'function') return;
    if (limited(sock)) return ack({ ok: false, error: 'Muitas tentativas. Aguarde um instante.' });
    const r = rooms.resume(str(p?.code, 8).toUpperCase(), str(p?.token, 64));
    if (!r) return ack({ ok: false, error: 'Sessão expirada ou sala encerrada.' });
    attach(sock, r.room, r.player.id);
    ack({ ok: true, code: r.room.code, playerId: r.player.id });
  });

  sock.on('room:leave', (_: unknown, ack?: Ack) => {
    const c = ctx(sock);
    if (c) {
      const { room, playerId } = c;
      detach(sock);
      // desconecta as outras abas do mesmo jogador
      const set = playerSockets.get(key(room.code, playerId));
      set?.forEach(sid => { const s = io.sockets.sockets.get(sid); if (s) detach(s); });
      rooms.leave(room, playerId);
      if (rooms.rooms.has(room.code)) broadcast(room);
    }
    if (typeof ack === 'function') ack({ ok: true });
  });

  const hostOp = (name: string, fn: (room: Room, pid: string, payload: Record<string, unknown>) => string | null) => {
    sock.on(name, (payload: Record<string, unknown>, ack?: Ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      if (limited(sock)) return reply({ ok: false, error: 'Calma, forasteiro! Muitas ações seguidas.' });
      const c = ctx(sock);
      if (!c) return reply({ ok: false, error: 'Você não está em uma sala' });
      const err = fn(c.room, c.playerId, payload ?? {});
      reply(err ? { ok: false, error: err } : { ok: true });
    });
  };

  hostOp('room:settings', (room, pid, p) => rooms.updateSettings(room, pid, (p.settings ?? {}) as Partial<RoomSettings>));
  hostOp('room:kick', (room, pid, p) => {
    const target = str(p.playerId, 32);
    const err = rooms.kick(room, pid, target);
    if (!err) {
      const set = playerSockets.get(key(room.code, target));
      set?.forEach(sid => { const s = io.sockets.sockets.get(sid); if (s) { s.emit('room:kicked'); detach(s); } });
      playerSockets.delete(key(room.code, target));
      broadcast(room);
    }
    return err;
  });
  hostOp('game:start', (room, pid) => rooms.start(room, pid));
  hostOp('game:restart', (room, pid) => rooms.start(room, pid));
  hostOp('room:toLobby', (room, pid) => rooms.backToLobby(room, pid));
  hostOp('game:action', (room, pid, p) => rooms.action(room, pid, p.action as Action));

  sock.on('chat:send', (p: { text?: string }) => {
    const c = ctx(sock);
    const d = sock.data as SockData;
    if (!c || (d.lastChat && Date.now() - d.lastChat < 400)) return;
    d.lastChat = Date.now();
    const m = rooms.chat(c.room, c.playerId, str(p?.text, 280));
    if (m) io.to('room:' + c.room.code).emit('chat:message', m);
  });

  sock.on('disconnect', () => detach(sock));
});

server.listen(PORT, () => console.log(`🤠 Servidor rodando em http://localhost:${PORT}`));

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, async () => {
    await flushAll(() => [...rooms.rooms.values()].map(r => [r.code, rooms.serialize(r)]));
    process.exit(0);
  });
}
