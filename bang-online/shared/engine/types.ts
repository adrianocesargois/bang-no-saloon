import type { Card, CardKind } from '../cards';
import type { Role } from '../roles';

export interface PlayerStats {
  kills: number;
  damageDealt: number;
  damageTaken: number;
  cardsPlayed: number;
  bangsPlayed: number;
  missedPlayed: number;
}

export interface PlayerState {
  id: string;
  name: string;
  seat: number;
  role: Role;
  character: string;
  hp: number;
  maxHp: number;
  hand: Card[];
  inPlay: Card[];
  alive: boolean;
  deathOrder: number | null;
  killedBy: string | null;
  stats: PlayerStats;
}

export type Step =
  | { k: 'bang'; attackerId: string; targetId: string; needed: number; source: 'bang' | 'gatling'; barrelDone?: boolean }
  | { k: 'indians'; attackerId: string; targetId: string }
  | { k: 'duel'; attackerId: string; targetId: string; turnOf: string }
  | { k: 'store'; playerId: string };

export type Pending =
  | { kind: 'respondBang'; playerId: string; attackerId: string; needed: number; source: 'bang' | 'gatling'; barrelsLeft: number; barrelsTotal?: number }
  | { kind: 'turnCheck'; playerId: string; check: 'dynamite' | 'jail' }
  | { kind: 'drawPhase'; playerId: string }
  | { kind: 'respondIndians'; playerId: string; attackerId: string }
  | { kind: 'respondDuel'; playerId: string; opponentId: string; attackerId: string }
  | { kind: 'storePick'; playerId: string }
  | { kind: 'kitChoose'; playerId: string; cards: Card[] }
  | { kind: 'jesseChoose'; playerId: string }
  | { kind: 'pedroChoose'; playerId: string }
  | { kind: 'discardExcess'; playerId: string; count: number };

export type FxType =
  | 'shot' | 'miss' | 'damage' | 'heal' | 'death' | 'draw' | 'play' | 'check'
  | 'explode' | 'jail' | 'turn' | 'steal' | 'discard' | 'win' | 'info' | 'equip';

export interface Fx {
  type: FxType;
  from?: string;
  to?: string;
  card?: CardKind;
  amount?: number;
  checkCard?: Card;
  /** carta revelada na tela (Cat Balou, Pânico, roubos) */
  shown?: Card;
  /** pescas em sequência (Ferradura / Barril duplo): esta é a step-ésima de steps */
  step?: number;
  steps?: number;
  /** resultado final da conferência (na última carta da sequência) */
  overall?: boolean;
  success?: boolean;
}

export interface LogEntry {
  seq: number;
  ts: number;
  text: string;
  fx?: Fx;
  privateFor?: string[];
  privateText?: string;
  /** efeito visto só por privateFor (ex.: a carta roubada da mão) */
  privateFx?: Fx;
}

export type Winner = 'law' | 'outlaws' | 'renegade';

export interface GameState {
  players: PlayerState[];
  deck: Card[];      // topo = último elemento
  discard: Card[];   // topo = último elemento
  turn: { playerId: string; phase: 'draw' | 'play' | 'discard'; number: number; bangsPlayed: number; dynDone?: boolean; weaponSwapAfterBang?: boolean };
  queue: Step[];
  pending: Pending | null;
  store: Card[];
  status: 'playing' | 'ended';
  winner: Winner | null;
  winners: string[];
  log: LogEntry[];
  seq: number;
  actionSeq: number;
  deaths: number;
  startedAt: number;
  endedAt: number | null;
  options: GameOptions;
  /** onde a Dinamite explodiu (mostrado no fim do jogo) */
  explosions: { playerId: string; turn: number; died: boolean }[];
  /** a Dinamite em jogo já foi conferida ao menos uma vez desde que foi ativada */
  dynamiteChecked?: boolean;
}

export interface GameOptions {
  /** Xerife revelado a todos no início (regra oficial). Se falso, o papel fica secreto até ele morrer. */
  revealSheriff: boolean;
}

export type Action =
  | { type: 'play'; cardId: string; targetId?: string; targetCard?: string }
  | { type: 'endTurn' }
  | { type: 'respond'; cardIds: string[] }
  | { type: 'choose'; choice: string | string[] }
  | { type: 'discard'; cardIds: string[] }
  | { type: 'sid'; cardIds: string[] }
  | { type: 'barrel' };

export interface PlayOption {
  playable: boolean;
  reason?: string;
  /** none: joga direto; player: escolhe jogador; playerCard: escolhe jogador e carta dele */
  target: 'none' | 'player' | 'playerCard';
  targets?: string[];
  /** Calamity: Errou! jogado como BANG! */
  asKind?: CardKind;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
}
