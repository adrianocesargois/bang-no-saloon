// Tipos trocados entre cliente e servidor.
import type { GameView } from './engine/view';
export type { GameView, PublicPlayer, PendingView, LogView } from './engine/view';
export type { Action, PlayOption } from './engine/types';

import type { RoleCounts } from './roles';

export interface RoomSettings {
  maxPlayers: number;       // 4..8
  actionTimeout: number;    // segundos; 0 = sem limite
  music: boolean;
  animSpeed: 'slow' | 'normal' | 'fast';
  /** Xerife revelado a todos no início */
  revealSheriff: boolean;
  /** id do jogador escolhido como Xerife; null = sorteio */
  sheriffId: string | null;
  /** quantidade de Renegados; null = padrão para o número de jogadores */
  renegades: number | null;
  /** divisão personalizada de papéis; null = automática (tabela padrão) */
  customRoles: RoleCounts | null;
}

export const DEFAULT_SETTINGS: RoomSettings = { maxPlayers: 6, actionTimeout: 60, music: true, animSpeed: 'normal', revealSheriff: true, sheriffId: null, renegades: null, customRoles: null };
export const TIMEOUT_OPTIONS = [0, 30, 45, 60, 90, 120];

export interface LobbyPlayer {
  id: string;
  name: string;
  avatar: number;
  connected: boolean;
  isHost: boolean;
}

export interface RoomInfo {
  code: string;
  hostId: string;
  status: 'lobby' | 'playing' | 'ended';
  settings: RoomSettings;
  players: LobbyPlayer[];
  /** prazo (epoch ms) da ação atual, se houver */
  deadline: number | null;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  name: string;
  text: string;
  ts: number;
}

export interface Session { code: string; playerId: string; token: string }

export type Ack<T = object> = (res: ({ ok: true } & T) | { ok: false; error: string }) => void;

export interface ServerToClient {
  'room:state': (room: RoomInfo) => void;
  'game:view': (view: GameView | null) => void;
  'chat:message': (m: ChatMessage) => void;
  'chat:history': (m: ChatMessage[]) => void;
  'room:kicked': () => void;
}
