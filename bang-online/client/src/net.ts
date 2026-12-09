// Conexão em tempo real + estado global do cliente (somente o que o servidor envia).
import { io, type Socket } from 'socket.io-client';
import { useSyncExternalStore } from 'react';
import type { Action, ChatMessage, GameView, RoomInfo, RoomSettings, Session } from '@shared/protocol';

export interface ClientState {
  conn: 'connecting' | 'online' | 'offline';
  session: Session | null;
  room: RoomInfo | null;
  view: GameView | null;
  chat: ChatMessage[];
  unread: number;
  chatOpen: boolean;
  toast: { id: number; text: string; tone: 'info' | 'error' } | null;
  resuming: boolean;
}

const SESSION_KEY = 'saloon.session';
const loadSession = (): Session | null => {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null'); } catch { return null; }
};

let state: ClientState = {
  conn: 'connecting', session: loadSession(), room: null, view: null, chat: [], unread: 0, chatOpen: false, toast: null,
  resuming: !!loadSession(),
};
const listeners = new Set<() => void>();
function set(patch: Partial<ClientState>) {
  state = { ...state, ...patch };
  listeners.forEach(l => l());
}
export const getState = () => state;
export function useStore<T>(sel: (s: ClientState) => T): T {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => sel(state));
}

let toastId = 0;
export function toast(text: string, tone: 'info' | 'error' = 'info') {
  const id = ++toastId;
  set({ toast: { id, text, tone } });
  setTimeout(() => { if (state.toast?.id === id) set({ toast: null }); }, 3200);
}

export const socket: Socket = io({ transports: ['websocket', 'polling'], reconnectionDelayMax: 4000 });

function saveSession(s: Session | null) {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY);
  set({ session: s });
}

function resume() {
  const s = state.session;
  if (!s) { set({ resuming: false }); return; }
  set({ resuming: true });
  socket.emit('room:resume', { code: s.code, token: s.token }, (r: { ok: boolean; error?: string }) => {
    if (!r.ok) {
      saveSession(null);
      set({ room: null, view: null, chat: [], resuming: false });
      toast(r.error ?? 'Não foi possível voltar à sala', 'error');
    } else set({ resuming: false });
  });
}

socket.on('connect', () => { set({ conn: 'online' }); resume(); });
socket.on('disconnect', () => set({ conn: 'offline' }));
socket.io.on('reconnect_attempt', () => set({ conn: 'connecting' }));
socket.on('room:state', (room: RoomInfo) => set({ room }));
socket.on('game:view', (view: GameView | null) => set({ view }));
socket.on('chat:history', (chat: ChatMessage[]) => set({ chat }));
socket.on('chat:message', (m: ChatMessage) => set({
  chat: [...state.chat.slice(-99), m],
  unread: state.chatOpen || m.playerId === state.session?.playerId ? state.unread : state.unread + 1,
}));
socket.on('room:kicked', () => {
  saveSession(null);
  set({ room: null, view: null, chat: [] });
  toast('Você foi removido da sala pelo anfitrião.', 'error');
});

// Ao voltar para a aba (celular minimizado), garante a reconexão imediata.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !socket.connected) socket.connect();
});

type Res<T = object> = ({ ok: true } & T) | { ok: false; error: string };
function call<T = object>(ev: string, payload: unknown): Promise<Res<T>> {
  return new Promise(resolve => {
    if (!socket.connected) { resolve({ ok: false, error: 'Sem conexão com o servidor. Tentando reconectar…' }); return; }
    const t = setTimeout(() => resolve({ ok: false, error: 'O servidor demorou a responder.' }), 8000);
    socket.emit(ev, payload, (r: Res<T>) => { clearTimeout(t); resolve(r); });
  });
}

export async function createRoom(name: string, avatar: number, settings: Partial<RoomSettings>) {
  const r = await call<Session>('room:create', { name, avatar, settings });
  if (r.ok) saveSession({ code: r.code, playerId: r.playerId, token: r.token });
  return r;
}
export async function joinRoom(code: string, name: string, avatar: number) {
  const r = await call<Session>('room:join', { code, name, avatar });
  if (r.ok) saveSession({ code: r.code, playerId: r.playerId, token: r.token });
  return r;
}
export async function leaveRoom() {
  await call('room:leave', {});
  saveSession(null);
  set({ room: null, view: null, chat: [], unread: 0 });
}
async function withToast(p: Promise<Res>) {
  const r = await p;
  if (!r.ok) toast(r.error, 'error');
  return r.ok;
}
export const updateSettings = (settings: Partial<RoomSettings>) => withToast(call('room:settings', { settings }));
export const kick = (playerId: string) => withToast(call('room:kick', { playerId }));
export const startGame = () => withToast(call('game:start', {}));
export const restartGame = () => withToast(call('game:restart', {}));
export const toLobby = () => withToast(call('room:toLobby', {}));
export const act = (action: Action) => withToast(call('game:action', { action }));
export const sendChat = (text: string) => socket.emit('chat:send', { text });
export function setChatOpen(open: boolean) { set({ chatOpen: open, unread: open ? 0 : state.unread }); }
