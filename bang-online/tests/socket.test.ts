// Teste multiplayer real: sobe o servidor, conecta 5 clientes via Socket.IO,
// joga uma partida inteira usando apenas a visão que cada cliente recebe,
// e testa reconexão no meio do jogo.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { io, type Socket } from 'socket.io-client';
import type { GameView, RoomInfo } from '../shared/protocol';

const PORT = 3900 + Math.floor(Math.random() * 90);
const URL = `http://localhost:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bang-'));
const srv = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir }, stdio: ['ignore', 'pipe', 'inherit'] });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

interface Client { name: string; sock: Socket; view: GameView | null; room: RoomInfo | null; token?: string; playerId?: string }
function connect(name: string): Client {
  const c: Client = { name, sock: io(URL, { transports: ['websocket'], forceNew: true }), view: null, room: null };
  c.sock.on('game:view', v => { c.view = v; });
  c.sock.on('room:state', r => { c.room = r; });
  return c;
}
const emit = <T,>(c: Client, ev: string, payload: unknown) => new Promise<T>(res => c.sock.emit(ev, payload, res));

async function main() {
  for (let i = 0; i < 50; i++) { try { await fetch(URL + '/health'); break; } catch { await sleep(200); } }

  let host = connect('Ana');
  const created = await emit<{ ok: boolean; code: string; token: string; playerId: string }>(host, 'room:create', { name: 'Ana', avatar: 1, settings: { maxPlayers: 5, actionTimeout: 0 } });
  assert.ok(created.ok);
  host.token = created.token; host.playerId = created.playerId;
  const code = created.code;
  console.log('  ✓ sala criada', code);

  const bad = await emit<{ ok: boolean }>(connect('X'), 'room:join', { code: 'ZZZZZ', name: 'X' });
  assert.equal(bad.ok, false);

  const others = ['Bruno', 'Carla', 'Davi', 'Eva'].map(connect);
  for (const c of others) {
    const r = await emit<{ ok: boolean; token: string; playerId: string }>(c, 'room:join', { code, name: c.name, avatar: 2 });
    assert.ok(r.ok);
    c.token = r.token; c.playerId = r.playerId;
  }
  await sleep(200);
  assert.equal(host.room?.players.length, 5);
  console.log('  ✓ 4 jogadores entraram pelo código');

  const notHost = await emit<{ ok: boolean }>(others[0], 'game:start', {});
  assert.equal(notHost.ok, false);
  const extra = connect('Fred');
  const full = await emit<{ ok: boolean; error: string }>(extra, 'room:join', { code, name: 'Fred' });
  assert.equal(full.ok, false);
  console.log('  ✓ só o anfitrião inicia; sala cheia recusa entrada');

  const st = await emit<{ ok: boolean; error?: string }>(host, 'game:start', {});
  assert.ok(st.ok, st.error ?? "");
  await sleep(300);
  const all = [host, ...others];
  for (const c of all) {
    assert.ok(c.view?.me, 'cada um recebe sua visão');
    const raw = JSON.stringify(c.view);
    const hiddenRoles = c.view!.players.filter(p => p.id !== c.view!.me!.id && p.role && p.role !== 'sheriff');
    assert.equal(hiddenRoles.length, 0, 'papéis alheios ocultos');
    assert.ok(!raw.includes('"hand":[{') || c.view!.players.every(p => !('hand' in p)), 'mãos alheias não enviadas');
    assert.ok(!('deck' in c.view!));
  }
  console.log('  ✓ partida iniciada; papéis e mãos alheias não chegam ao navegador');

  // ação ilegal: jogar fora do turno
  const turnId = host.view!.turn.playerId;
  const notTurn = all.find(c => c.view!.me!.id !== turnId)!;
  const ill = await emit<{ ok: boolean }>(notTurn, 'game:action', { action: { type: 'play', cardId: notTurn.view!.me!.hand[0].id, targetId: turnId } });
  assert.equal(ill.ok, false);
  console.log('  ✓ jogada fora do turno recusada pelo servidor');

  let steps = 0, reconnected = false;
  while (host.view?.status === 'playing' && steps < 3000) {
    steps++;
    const v = host.view;
    const actorId = v.pending?.playerId ?? v.turn.playerId;
    let actor = all.find(c => c.view?.me?.id === actorId);
    if (!actor) { await sleep(50); continue; }

    for (let i = 0; i < 50 && actor.view!.actionSeq !== host.view!.actionSeq; i++) await sleep(10);
    // Reconexão no meio da partida
    if (!reconnected && steps === 15) {
      reconnected = true;
      const handBefore = actor.view!.me!.hand.map(c => c.id).sort().join();
      const roleBefore = actor.view!.me!.role;
      actor.sock.disconnect();
      await sleep(300);
      const watcher = all.find(c => c !== actor)!;
      const seenOffline = watcher.room!.players.find(p => p.id === actorId)!.connected === false;
      assert.ok(seenOffline, 'os outros veem o indicador de desconexão');
      const fresh = connect(actor.name);
      fresh.token = actor.token; fresh.playerId = actor.playerId;
      const rr = await emit<{ ok: boolean }>(fresh, 'room:resume', { code, token: actor.token });
      assert.ok(rr.ok);
      await sleep(300);
      assert.equal(fresh.view!.me!.hand.map(c => c.id).sort().join(), handBefore);
      assert.equal(fresh.view!.me!.role, roleBefore);
      all[all.indexOf(actor)] = fresh;
      if (actor === host) host = fresh;
      actor = fresh;
      console.log('  ✓ reconexão manteve papel, mão e posição');
    }

    const me = actor.view!;
    let action: unknown;
    const pend = me.pending;
    if (pend && pend.playerId === me.me!.id) {
      switch (pend.kind) {
        case 'turnCheck': case 'drawPhase': action = { type: 'choose', choice: 'draw' }; break;
        case 'respondBang': {
          if (pend.barrelsLeft > 0) { action = { type: 'barrel' }; break; }
          const miss = me.me!.hand.filter(c => c.kind === 'missed');
          action = { type: 'respond', cardIds: miss.length >= pend.needed ? miss.slice(0, pend.needed).map(c => c.id) : [] };
          break;
        }
        case 'respondIndians': case 'respondDuel': {
          const b = me.me!.hand.find(c => c.kind === 'bang');
          action = { type: 'respond', cardIds: b ? [b.id] : [] };
          break;
        }
        case 'storePick': action = { type: 'choose', choice: me.store[0].id }; break;
        case 'kitChoose': action = { type: 'choose', choice: pend.cards!.slice(0, 2).map(c => c.id) }; break;
        case 'jesseChoose': case 'pedroChoose': action = { type: 'choose', choice: 'deck' }; break;
        case 'discardExcess': action = { type: 'discard', cardIds: me.me!.hand.slice(0, pend.count).map(c => c.id) }; break;
      }
    } else {
      const entry = Object.entries(me.me!.options).find(([, o]) => o.playable);
      if (entry && Math.random() < 0.8) {
        const [cardId, o] = entry;
        const a: Record<string, string> = { type: 'play', cardId };
        if (o.target !== 'none') {
          a.targetId = o.targets![0];
          if (o.target === 'playerCard') {
            const t = me.players.find(p => p.id === a.targetId)!;
            a.targetCard = t.handCount ? 'hand' : t.inPlay[0].id;
          }
        }
        action = a;
      } else action = { type: 'endTurn' };
    }
    const seqBefore = host.view!.actionSeq;
    const r = await emit<{ ok: boolean; error?: string }>(actor, 'game:action', { action });
    if (!r.ok && r.error?.includes('Muitas')) { await sleep(300); continue; }
    if (!r.ok) {
      // ex.: alvo inválido por mudança de estado; encerra o turno
      if (!pend) await emit(actor, 'game:action', { action: { type: 'endTurn' } });
      else throw new Error('resposta recusada: ' + r.error);
    }
    for (let i = 0; i < 40 && host.view!.actionSeq === seqBefore && host.view!.status === 'playing'; i++) await sleep(10);
  }
  assert.equal(host.view?.status, 'ended', 'partida terminou');
  assert.ok(host.view!.players.every(p => p.role), 'no fim todos os papéis são revelados');
  console.log(`  ✓ partida completa em ${steps} ações — vencedor: ${host.view!.winner}`);
  const prev = Object.fromEntries(host.view!.players.map(p => [p.id, { role: p.role, char: p.character }]));

  // chat
  let got = '';
  all.find(c => c !== host)!.sock.on('chat:message', m => { got = m.text; });
  host.sock.emit('chat:send', { text: 'Boa partida!' });
  await sleep(300);
  assert.equal(got, 'Boa partida!');
  console.log('  ✓ chat em tempo real');

  // persistência
  await sleep(1200);
  assert.ok(fs.existsSync(path.join(dataDir, 'rooms', code + '.json')));
  console.log('  ✓ sala persistida em disco');

  const back = await emit<{ ok: boolean }>(host, 'room:toLobby', {});
  assert.ok(back.ok);
  await sleep(200);
  assert.equal(host.room?.status, 'lobby');
  console.log('  ✓ voltar ao lobby');
  await emit(host, 'room:settings', { settings: { customRoles: { deputy: 1, renegade: 1, outlaw: 1 } } });
  const bad2 = await emit<{ ok: boolean; error?: string }>(host, 'game:start', {});
  assert.equal(bad2.ok, false, 'divisão que não bate com os jogadores é recusada');
  await emit(host, 'room:settings', { settings: { customRoles: { deputy: 2, renegade: 0, outlaw: 2 } } });
  const again = await emit<{ ok: boolean; error?: string }>(host, 'game:start', {});
  assert.ok(again.ok, again.error ?? '');
  await sleep(400);
  for (const c of all) {
    const me = c.view!.me!;
    const mine = c.view!.players.find(p => p.id === me.id)!;
    assert.notEqual(me.role, prev[me.id].role, `${c.name} repetiu o papel`);
    assert.notEqual(mine.character, prev[me.id].char, `${c.name} repetiu o personagem`);
  }
  console.log('  ✓ nova partida: ninguém repetiu papel nem personagem');
  const rolesNow = all.map(c => c.view!.me!.role).sort();
  assert.deepEqual(rolesNow, ['deputy', 'deputy', 'outlaw', 'outlaw', 'sheriff']);
  console.log('  ✓ divisão personalizada (2 Vices, 0 Renegados, 2 Fora da Lei) aplicada');
  console.log('✔ teste multiplayer passou');
}

main().then(() => { srv.kill(); process.exit(0); }).catch(e => { console.error(e); srv.kill(); process.exit(1); });
