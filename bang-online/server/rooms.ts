// Gerenciamento de salas, sessões e timers. Fonte única da verdade.
import crypto from 'node:crypto';
import { addLog, applyAction, createGame, currentActor, defaultAction } from '../shared/engine/engine';
import { assignRolesAndChars, type History } from '../shared/engine/assign';
import { buildView } from '../shared/engine/view';
import type { Action, GameState } from '../shared/engine/types';
import { customRolesProblem, MAX_PLAYERS, MAX_RENEGADES, MIN_PLAYERS, rolesFromCounts } from '../shared/roles';
import { DEFAULT_SETTINGS, TIMEOUT_OPTIONS, type ChatMessage, type GameView, type RoomInfo, type RoomSettings } from '../shared/protocol';
import * as store from './persistence';

export interface RoomPlayer {
  id: string;
  token: string;
  name: string;
  avatar: number;
  connected: boolean;
  lastSeen: number;
  left: boolean;
}

export interface Room {
  code: string;
  hostId: string;
  settings: RoomSettings;
  players: RoomPlayer[];
  status: 'lobby' | 'playing' | 'ended';
  game: GameState | null;
  chat: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  deadline: number | null;
  timerSig: string | null;
  /** papéis e personagens de cada apelido nas partidas do dia (evita repetição) */
  history: History;
  historyAt: number;
}

/** Fallback quando o jogador da vez está desconectado e a sala não tem limite de tempo. */
const DISCONNECTED_TIMEOUT = 40;
const MIN_TO_START = Math.max(2, Number(process.env.MIN_PLAYERS ?? MIN_PLAYERS));

export type Emit = (room: Room) => void;

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rid = (n = 16) => crypto.randomBytes(n).toString('base64url');

export class RoomManager {
  rooms = new Map<string, Room>();
  private timers = new Map<string, NodeJS.Timeout>();
  constructor(private onChange: Emit) {}

  // ------------------------------------------------------------- ciclo de vida
  restore() {
    for (const r of store.loadAll<Room>()) {
      if (!r?.code || Date.now() - r.updatedAt > 24 * 3600_000) { if (r?.code) store.remove(r.code); continue; }
      r.players.forEach(p => { p.connected = false; });
      r.settings = sanitizeSettings(r.settings);
      r.history ??= {};
      r.historyAt ??= Date.now();
      if (r.game && !r.game.options) r.game.options = { revealSheriff: true };
      if (r.game && !r.game.explosions) r.game.explosions = [];
      r.timerSig = null;
      this.rooms.set(r.code, r);
      this.refreshTimer(r);
    }
    console.log(`[salas] ${this.rooms.size} sala(s) restaurada(s) do disco`);
  }

  serialize(r: Room) {
    return r; // nada de sockets dentro da sala: pode ser gravado como está
  }

  touch(r: Room) {
    r.updatedAt = Date.now();
    store.saveSoon(r.code, () => this.serialize(r));
    this.refreshTimer(r);
    this.onChange(r);
  }

  private newCode(): string {
    for (;;) {
      let c = '';
      const b = crypto.randomBytes(5);
      for (let i = 0; i < 5; i++) c += CODE_ALPHABET[b[i] % CODE_ALPHABET.length];
      if (!this.rooms.has(c)) return c;
    }
  }

  private uniqueName(r: Room, name: string) {
    let n = name, i = 2;
    while (r.players.some(p => p.name.toLowerCase() === n.toLowerCase())) n = `${name} ${i++}`;
    return n;
  }

  // ------------------------------------------------------------- operações
  create(name: string, avatar: number, settings?: Partial<RoomSettings>) {
    const code = this.newCode();
    const player = this.makePlayer(name, avatar);
    const r: Room = {
      code, hostId: player.id, settings: sanitizeSettings({ ...DEFAULT_SETTINGS, ...settings }), players: [player],
      status: 'lobby', game: null, chat: [], createdAt: Date.now(), updatedAt: Date.now(), deadline: null, timerSig: null, history: {}, historyAt: Date.now(),
    };
    this.rooms.set(code, r);
    this.touch(r);
    return { room: r, player };
  }

  private makePlayer(name: string, avatar: number): RoomPlayer {
    return { id: rid(8), token: rid(24), name, avatar, connected: false, lastSeen: Date.now(), left: false };
  }

  join(code: string, name: string, avatar: number): { room: Room; player: RoomPlayer } | { error: string } {
    const r = this.rooms.get(code);
    if (!r) return { error: 'Sala não encontrada. Confira o código.' };
    if (r.status !== 'lobby') return { error: 'A partida já começou nesta sala.' };
    if (r.players.length >= r.settings.maxPlayers) return { error: 'A sala está cheia.' };
    const player = this.makePlayer(this.uniqueName(r, name), avatar);
    r.players.push(player);
    this.systemChat(r, `${player.name} entrou na sala.`);
    this.touch(r);
    return { room: r, player };
  }

  resume(code: string, token: string) {
    const r = this.rooms.get(code);
    const p = r?.players.find(x => x.token === token);
    if (!r || !p) return null;
    p.left = false;
    return { room: r, player: p };
  }

  setConnected(r: Room, playerId: string, connected: boolean) {
    const p = r.players.find(x => x.id === playerId);
    if (!p || p.connected === connected) return;
    p.connected = connected;
    p.lastSeen = Date.now();
    this.touch(r);
  }

  leave(r: Room, playerId: string) {
    const p = r.players.find(x => x.id === playerId);
    if (!p) return;
    if (r.status === 'lobby') {
      r.players = r.players.filter(x => x.id !== playerId);
      if (r.settings.sheriffId === playerId) r.settings.sheriffId = null;
      this.systemChat(r, `${p.name} saiu da sala.`);
    } else {
      p.left = true;
      p.connected = false;
      this.systemChat(r, `${p.name} saiu da partida (pode voltar com o mesmo aparelho).`);
    }
    if (r.hostId === playerId) {
      const next = r.players.find(x => !x.left && x.id !== playerId);
      if (next) { r.hostId = next.id; this.systemChat(r, `${next.name} agora é o anfitrião.`); }
    }
    if (!r.players.some(x => !x.left)) { this.destroy(r); return; }
    this.touch(r);
  }

  kick(r: Room, hostId: string, targetId: string): string | null {
    if (r.hostId !== hostId) return 'Apenas o anfitrião pode remover jogadores';
    if (r.status !== 'lobby') return 'Só é possível remover jogadores no lobby';
    if (targetId === hostId) return 'Você não pode remover a si mesmo';
    const p = r.players.find(x => x.id === targetId);
    if (!p) return 'Jogador não encontrado';
    r.players = r.players.filter(x => x.id !== targetId);
    if (r.settings.sheriffId === targetId) r.settings.sheriffId = null;
    this.systemChat(r, `${p.name} foi removido pelo anfitrião.`);
    this.touch(r);
    return null;
  }

  destroy(r: Room) {
    this.clearTimer(r.code);
    this.rooms.delete(r.code);
    store.remove(r.code);
  }

  updateSettings(r: Room, playerId: string, s: Partial<RoomSettings>): string | null {
    if (r.hostId !== playerId) return 'Apenas o anfitrião pode alterar as configurações';
    if (r.status === 'playing') return 'Não é possível alterar durante a partida';
    const next = sanitizeSettings({ ...r.settings, ...s });
    if (next.maxPlayers < r.players.length) return `Já há ${r.players.length} jogadores na sala`;
    r.settings = next;
    this.touch(r);
    return null;
  }

  start(r: Room, playerId: string): string | null {
    if (r.hostId !== playerId) return 'Apenas o anfitrião pode iniciar';
    if (r.status === 'playing') return 'A partida já está em andamento';
    const players = r.players.filter(p => !p.left);
    if (players.length < MIN_TO_START) return `São necessários pelo menos ${MIN_TO_START} jogadores`;
    if (players.length > MAX_PLAYERS) return `Máximo de ${MAX_PLAYERS} jogadores`;
    const custom = r.settings.customRoles;
    if (custom) { const problem = customRolesProblem(custom, players.length); if (problem) return `Divisão de papéis: ${problem}`; }
    const pool = custom ? rolesFromCounts(custom) : null;
    r.players = players;
    const sheriffId = players.some(p => p.id === r.settings.sheriffId) ? r.settings.sheriffId : null;
    // O "dia de jogo" recomeça depois de 12 horas sem partidas.
    if (Date.now() - r.historyAt > 12 * 3600_000) r.history = {};
    const key = (name: string) => name.trim().toLowerCase();
    const byKey = new Map(players.map(p => [key(p.name), p.id]));
    const rand = () => crypto.randomInt(0, 2 ** 31) / 2 ** 31;
    const sheriffKey = sheriffId ? key(players.find(p => p.id === sheriffId)!.name) : null;
    const a = assignRolesAndChars([...byKey.keys()], r.history, rand, sheriffKey, r.settings.renegades, pool);
    const roles = Object.fromEntries([...byKey].map(([k, id]) => [id, a.roles[k]]));
    const chars = Object.fromEntries([...byKey].map(([k, id]) => [id, a.chars[k]]));
    r.game = createGame(players.map(p => ({ id: p.id, name: p.name })), { sheriffId, revealSheriff: r.settings.revealSheriff, roles, chars, renegades: r.settings.renegades, pool });
    if (process.env.TEST_GIVE_CARD) {
      // somente para testes visuais: dá uma carta ao jogador da vez (ex.: TEST_GIVE_CARD=generalstore)
      const g = r.game, cur = g.players.find(p => p.id === g.turn.playerId)!;
      const i = g.deck.findIndex(c => c.kind === process.env.TEST_GIVE_CARD);
      if (i >= 0) cur.hand.unshift(g.deck.splice(i, 1)[0]);
    }
    r.status = 'playing';
    r.timerSig = null;
    this.systemChat(r, 'A partida começou. Boa sorte, forasteiros!');
    this.touch(r);
    return null;
  }

  backToLobby(r: Room, playerId: string): string | null {
    if (r.hostId !== playerId) return 'Apenas o anfitrião pode fazer isso';
    if (r.status === 'playing') return 'A partida ainda está em andamento';
    r.status = 'lobby';
    r.game = null;
    r.players = r.players.filter(p => !p.left);
    this.touch(r);
    return null;
  }

  action(r: Room, playerId: string, a: Action): string | null {
    if (!r.game || r.status !== 'playing') return 'Nenhuma partida em andamento';
    const res = applyAction(r.game, playerId, a);
    if (!res.ok) return res.error ?? 'Ação inválida';
    this.afterGameChange(r);
    return null;
  }

  private afterGameChange(r: Room) {
    if (r.game && r.game.status === 'ended' && r.status === 'playing') {
      r.status = 'ended';
      // guarda papel e personagem de cada um para a próxima partida não repetir
      for (const p of r.game.players) {
        const k = p.name.trim().toLowerCase();
        const h = (r.history[k] ??= { roles: [], chars: [] });
        h.roles.push(p.role);
        h.chars.push(p.character);
      }
      r.historyAt = Date.now();
      this.systemChat(r, 'Fim de jogo!');
    }
    this.touch(r);
  }

  chat(r: Room, playerId: string, text: string): ChatMessage | null {
    const p = r.players.find(x => x.id === playerId);
    const clean = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 280);
    if (!p || !clean) return null;
    const m: ChatMessage = { id: rid(6), playerId, name: p.name, text: clean, ts: Date.now() };
    r.chat.push(m);
    if (r.chat.length > 100) r.chat.splice(0, r.chat.length - 100);
    store.saveSoon(r.code, () => this.serialize(r));
    return m;
  }

  private systemChat(r: Room, text: string) {
    r.chat.push({ id: rid(6), playerId: 'system', name: 'Saloon', text, ts: Date.now() });
    if (r.chat.length > 100) r.chat.splice(0, r.chat.length - 100);
  }

  // ------------------------------------------------------------- visões
  info(r: Room): RoomInfo {
    return {
      code: r.code, hostId: r.hostId, status: r.status, settings: r.settings, deadline: r.deadline,
      players: r.players.map(p => ({ id: p.id, name: p.name, avatar: p.avatar, connected: p.connected && !p.left, isHost: p.id === r.hostId })),
    };
  }
  view(r: Room, playerId: string): GameView | null {
    return r.game ? buildView(r.game, playerId) : null;
  }

  // ------------------------------------------------------------- timers
  private clearTimer(code: string) {
    const t = this.timers.get(code);
    if (t) clearTimeout(t);
    this.timers.delete(code);
  }

  refreshTimer(r: Room) {
    const g = r.game;
    if (!g || r.status !== 'playing' || g.status !== 'playing') {
      this.clearTimer(r.code);
      r.deadline = null;
      r.timerSig = null;
      return;
    }
    const actorId = currentActor(g)!;
    const actor = r.players.find(p => p.id === actorId);
    const online = !!actor?.connected && !actor.left;
    const sig = `${g.actionSeq}|${actorId}|${g.pending?.kind ?? 'turn'}|${online}`;
    if (sig === r.timerSig) return;
    r.timerSig = sig;
    this.clearTimer(r.code);
    let secs = r.settings.actionTimeout;
    if (!online) secs = secs ? Math.min(secs, DISCONNECTED_TIMEOUT) : DISCONNECTED_TIMEOUT;
    if (!secs) { r.deadline = null; return; }
    r.deadline = Date.now() + secs * 1000;
    const delay = Math.max(500, r.deadline - Date.now());
    this.timers.set(r.code, setTimeout(() => this.onTimeout(r.code, sig), delay));
  }

  private onTimeout(code: string, sig: string) {
    const r = this.rooms.get(code);
    if (!r || !r.game || r.timerSig !== sig) return;
    this.timers.delete(code);
    const g = r.game;
    const d = defaultAction(g);
    if (!d) return;
    const who = g.players.find(p => p.id === d.playerId);
    addLog(g, `⏱ Tempo esgotado para ${who?.name ?? '?'}.`, { type: 'info', to: d.playerId });
    applyAction(g, d.playerId, d.action);
    // Continua resolvendo pelo mesmo jogador: decisões pendentes dele (ex.: pescou pelo Barril e falhou);
    // se ele estiver desconectado, passa o turno inteiro de uma vez.
    const player = r.players.find(p => p.id === d.playerId);
    const offline = !player?.connected || !!player.left;
    for (let i = 0; i < 12 && g.status === 'playing' && currentActor(g) === d.playerId && (g.pending || offline); i++) {
      const nx = defaultAction(g);
      if (!nx || !applyAction(g, nx.playerId, nx.action).ok) break;
    }
    r.timerSig = null;
    this.afterGameChange(r);
  }

  // ------------------------------------------------------------- limpeza
  sweep() {
    const now = Date.now();
    for (const r of [...this.rooms.values()]) {
      if (r.status === 'lobby') {
        const before = r.players.length;
        r.players = r.players.filter(p => p.connected || now - p.lastSeen < 3 * 60_000);
        if (!r.players.length) { this.destroy(r); continue; }
        if (!r.players.some(p => p.id === r.hostId)) r.hostId = r.players[0].id;
        if (r.settings.sheriffId && !r.players.some(p => p.id === r.settings.sheriffId)) r.settings.sheriffId = null;
        if (r.players.length !== before) this.touch(r);
      }
      const anyoneOnline = r.players.some(p => p.connected);
      if (!anyoneOnline && now - r.updatedAt > 12 * 3600_000) this.destroy(r);
    }
  }
}

export function sanitizeSettings(s: Partial<RoomSettings>): RoomSettings {
  const maxPlayers = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.round(Number(s.maxPlayers) || DEFAULT_SETTINGS.maxPlayers)));
  const t = Number(s.actionTimeout);
  const actionTimeout = TIMEOUT_OPTIONS.includes(t) ? t : DEFAULT_SETTINGS.actionTimeout;
  const animSpeed = s.animSpeed === 'slow' || s.animSpeed === 'fast' ? s.animSpeed : 'normal';
  const sheriffId = typeof s.sheriffId === 'string' && s.sheriffId.length <= 32 ? s.sheriffId : null;
  const rn = s.renegades === null || s.renegades === undefined ? null : Math.round(Number(s.renegades));
  const renegades = rn !== null && rn >= 0 && rn <= MAX_RENEGADES ? rn : null;
  let customRoles: RoomSettings['customRoles'] = null;
  if (s.customRoles && typeof s.customRoles === 'object') {
    const n = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
    customRoles = { deputy: n(s.customRoles.deputy, MAX_PLAYERS), renegade: n(s.customRoles.renegade, MAX_PLAYERS), outlaw: n(s.customRoles.outlaw, MAX_PLAYERS) };
  }
  return { maxPlayers, actionTimeout, music: s.music !== false, animSpeed, revealSheriff: s.revealSheriff !== false, sheriffId, renegades, customRoles };
}
