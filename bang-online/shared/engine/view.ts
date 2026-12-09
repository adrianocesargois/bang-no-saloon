// Monta a visão PERSONALIZADA de cada jogador. Nada secreto de outros sai daqui.
import type { Card } from '../cards';
import type { Role } from '../roles';
import { ability, distance, getPlayOptions, weaponRange } from './engine';
import type { Fx, GameState, PlayOption, PlayerStats, Winner } from './types';

export interface PublicPlayer {
  id: string;
  name: string;
  seat: number;
  alive: boolean;
  hp: number;
  maxHp: number;
  character: string;
  handCount: number;
  inPlay: Card[];
  role: Role | null;           // só Xerife, mortos, você mesmo ou fim de jogo
  distance: number | null;     // de você até ele
  inRange: boolean;            // dentro do alcance da sua arma
  stats: PlayerStats | null;   // só no fim
  deathOrder: number | null;
  killedBy: string | null;
}

export type PendingView =
  | { kind: 'respondBang'; playerId: string; attackerId: string; needed: number; source: 'bang' | 'gatling'; barrelsLeft: number; barrelsTotal?: number }
  | { kind: 'turnCheck'; playerId: string; check: 'dynamite' | 'jail' }
  | { kind: 'drawPhase'; playerId: string }
  | { kind: 'respondIndians'; playerId: string; attackerId: string }
  | { kind: 'respondDuel'; playerId: string; opponentId: string; attackerId: string }
  | { kind: 'storePick'; playerId: string }
  | { kind: 'kitChoose'; playerId: string; cards?: Card[] }
  | { kind: 'jesseChoose'; playerId: string }
  | { kind: 'pedroChoose'; playerId: string }
  | { kind: 'discardExcess'; playerId: string; count: number };

export interface LogView { seq: number; ts: number; text: string; fx?: Fx }

export interface GameView {
  me: {
    id: string;
    role: Role;
    hand: Card[];
    options: Record<string, PlayOption>;
    range: number;
    canSid: boolean;
    alive: boolean;
  } | null;
  players: PublicPlayer[];
  deckCount: number;
  discardTop: Card | null;
  discardCount: number;
  store: Card[];
  turn: GameState['turn'];
  pending: PendingView | null;
  status: GameState['status'];
  winner: Winner | null;
  winners: string[];
  log: LogView[];
  actionSeq: number;
  startedAt: number;
  endedAt: number | null;
  revealSheriff: boolean;
  explosions: GameState['explosions'];
}

function maskFx(fx: Fx | undefined, seq: number): Fx | undefined {
  if (!fx) return undefined;
  return {
    ...fx,
    checkCard: fx.checkCard ? { ...fx.checkCard, id: 'log' + seq } : undefined,
    shown: fx.shown ? { ...fx.shown, id: 'shown' + seq } : undefined,
  };
}

export function buildView(s: GameState, viewerId: string): GameView {
  const me = s.players.find(p => p.id === viewerId) ?? null;
  const ended = s.status === 'ended';
  const players: PublicPlayer[] = s.players.map(p => {
    const showRole = ended || (p.role === 'sheriff' && s.options.revealSheriff) || !p.alive || p.id === viewerId;
    const dist = me && me.alive && p.alive && p.id !== me.id ? distance(s, me.id, p.id) : null;
    return {
      id: p.id, name: p.name, seat: p.seat, alive: p.alive, hp: p.hp, maxHp: p.maxHp,
      character: p.character, handCount: p.hand.length, inPlay: p.inPlay,
      role: showRole ? p.role : null,
      distance: dist,
      inRange: dist !== null && me ? dist <= weaponRange(me) : false,
      stats: ended ? p.stats : null,
      deathOrder: p.deathOrder, killedBy: p.killedBy,
    };
  });

  let pending: PendingView | null = null;
  if (s.pending) {
    if (s.pending.kind === 'kitChoose') {
      pending = { kind: 'kitChoose', playerId: s.pending.playerId, cards: s.pending.playerId === viewerId ? s.pending.cards : undefined };
    } else {
      pending = { ...s.pending };
    }
  }

  const log: LogView[] = s.log.slice(-80).map(e => ({
    seq: e.seq, ts: e.ts,
    // ids de cartas não saem no log (evita rastrear cartas entre mãos)
    fx: maskFx(e.privateFor?.includes(viewerId) && e.privateFx ? e.privateFx : e.fx, e.seq),
    text: e.privateFor && e.privateFor.includes(viewerId) && e.privateText ? e.privateText : e.text,
  }));

  return {
    me: me ? {
      id: me.id, role: me.role, hand: me.hand,
      options: getPlayOptions(s, me.id),
      range: weaponRange(me),
      canSid: me.alive && ability(me) === 'sid' && !s.pending && s.turn.playerId === me.id && s.turn.phase === 'play' && me.hp < me.maxHp && me.hand.length >= 2,
      alive: me.alive,
    } : null,
    players,
    deckCount: s.deck.length,
    discardTop: s.discard[s.discard.length - 1] ?? null,
    discardCount: s.discard.length,
    store: s.store,
    turn: s.turn,
    pending,
    status: s.status,
    winner: s.winner,
    winners: s.winners,
    log,
    actionSeq: s.actionSeq,
    startedAt: s.startedAt,
    endedAt: s.endedAt,
    revealSheriff: s.options.revealSheriff,
    explosions: s.explosions ?? [],
  };
}
