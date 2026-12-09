// Motor de regras autoritativo. Roda SOMENTE no servidor.
import { buildDeck, CARD_INFO, isWeapon, type Card, type CardKind } from '../cards';
import { CHARACTERS, CHARACTER_BY_ID, type Ability } from '../characters';
import { roleDistribution, ROLE_INFO, type Role } from '../roles';
import type { Action, ActionResult, Fx, GameOptions, GameState, Pending, PlayOption, PlayerState, Step } from './types';

// ---------------------------------------------------------------- aleatoriedade
let rand: () => number = () => {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return a[0] / 4294967296;
};
/** Permite injetar um gerador determinístico (testes). */
export function setRandom(fn: () => number) { rand = fn; }
const randInt = (n: number) => Math.floor(rand() * n);
export function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
const makeId = () => Math.floor(rand() * 2 ** 48).toString(36).padStart(9, '0');

// ---------------------------------------------------------------- utilidades
export const getPlayer = (s: GameState, id: string) => s.players.find(p => p.id === id);
const P = (s: GameState, id: string) => {
  const p = getPlayer(s, id);
  if (!p) throw new Error('jogador inexistente ' + id);
  return p;
};
export const ability = (p: PlayerState): Ability => CHARACTER_BY_ID[p.character].ability;
const has = (p: PlayerState, a: Ability) => p.alive && ability(p) === a;
export const alivePlayers = (s: GameState) => s.players.filter(p => p.alive);
const cardName = (k: CardKind) => CARD_INFO[k].name;

function log(s: GameState, text: string, fx?: Fx, priv?: { for: string[]; text: string; fx?: Fx }) {
  s.seq++;
  s.log.push({ seq: s.seq, ts: Date.now(), text, fx, privateFor: priv?.for, privateText: priv?.text, privateFx: priv?.fx });
  if (s.log.length > 250) s.log.splice(0, s.log.length - 250);
}

/** Registro externo (ex.: servidor avisando tempo esgotado). */
export function addLog(s: GameState, text: string, fx?: Fx) { log(s, text, fx); }

/** Jogadores vivos em ordem horária começando DEPOIS de `id` (exclusivo). */
export function othersInOrder(s: GameState, id: string): PlayerState[] {
  const seats = [...s.players].sort((a, b) => a.seat - b.seat);
  const i = seats.findIndex(p => p.id === id);
  const out: PlayerState[] = [];
  for (let k = 1; k < seats.length; k++) {
    const p = seats[(i + k) % seats.length];
    if (p.alive) out.push(p);
  }
  return out;
}
const nextAlive = (s: GameState, id: string) => othersInOrder(s, id)[0];

// ---------------------------------------------------------------- distância
export function seatDistance(s: GameState, a: string, b: string): number {
  const alive = alivePlayers(s).sort((x, y) => x.seat - y.seat);
  const i = alive.findIndex(p => p.id === a);
  const j = alive.findIndex(p => p.id === b);
  if (i < 0 || j < 0) return Infinity;
  const d = Math.abs(i - j);
  return Math.min(d, alive.length - d);
}
export function distance(s: GameState, fromId: string, toId: string): number {
  const from = P(s, fromId), to = P(s, toId);
  let d = seatDistance(s, fromId, toId);
  if (to.inPlay.some(c => c.kind === 'mustang')) d++;
  if (has(to, 'virtualMustang')) d++;
  if (from.inPlay.some(c => c.kind === 'scope')) d--;
  if (has(from, 'virtualScope')) d--;
  return Math.max(1, d);
}
export function weaponRange(p: PlayerState): number {
  const w = p.inPlay.find(c => isWeapon(c.kind));
  return w ? CARD_INFO[w.kind].range! : 1;
}

// ---------------------------------------------------------------- baralho
function takeTop(s: GameState): Card | null {
  if (s.deck.length === 0) {
    if (s.discard.length <= 1) return null;
    const top = s.discard.pop()!;
    s.deck = shuffle(s.discard);
    s.discard = [top];
    log(s, 'O descarte foi embaralhado e virou o novo baralho.', { type: 'info' });
  }
  return s.deck.pop() ?? null;
}
function drawCards(s: GameState, p: PlayerState, n: number, reason?: string) {
  let got = 0;
  for (let i = 0; i < n; i++) {
    const c = takeTop(s);
    if (!c) break;
    p.hand.push(c);
    got++;
  }
  if (got > 0) log(s, `${p.name} pescou ${got} carta${got > 1 ? 's' : ''}${reason ? ` (${reason})` : ''}.`, { type: 'draw', to: p.id, amount: got });
}
function discardCard(s: GameState, c: Card) { s.discard.push(c); }
function removeFromHand(p: PlayerState, cardId: string): Card | null {
  const i = p.hand.findIndex(c => c.id === cardId);
  return i < 0 ? null : p.hand.splice(i, 1)[0];
}

/**
 * Conferência ("pescar") para Barril, Prisão ou Dinamite. Cada carta virada vai para o descarte
 * e é mostrada a todos. Lucky Lou (Ferradura) vira 2 cartas, uma de cada vez, só para Prisão e Dinamite,
 * e vale o melhor resultado.
 */
function drawCheck(s: GameState, p: PlayerState, purpose: 'barrel' | 'jail' | 'dynamite', chance?: { step: number; steps: number }): { card: Card | null; success: boolean } {
  const good = (c: Card) => purpose === 'dynamite'
    ? !(c.suit === 'spades' && c.rank >= 2 && c.rank <= 9) // sucesso = não explodir
    : c.suit === 'hearts';
  const lucky = has(p, 'lucky') && purpose !== 'barrel';
  const n = lucky ? 2 : 1;
  const flipped: Card[] = [];
  for (let i = 0; i < n; i++) { const c = takeTop(s); if (c) flipped.push(c); }
  if (!flipped.length) return { card: null, success: purpose === 'dynamite' };
  const success = flipped.some(good);
  const label = { barrel: 'Barril', jail: 'Prisão', dynamite: 'Dinamite' }[purpose];
  const outcome = purpose === 'dynamite' ? (success ? 'não explodiu' : 'EXPLODIU!') : success ? 'sucesso' : 'falhou';
  flipped.forEach((c, i) => {
    discardCard(s, c);
    const last = i === flipped.length - 1;
    if (lucky) {
      log(s, `${p.name} pescou a ${i + 1}ª carta para ${label} (Ferradura): ${cardLabel(c)}${last ? ` — ${outcome}.` : '.'}`,
        { type: 'check', to: p.id, checkCard: c, success: good(c), card: purpose, step: i + 1, steps: flipped.length, overall: last ? success : undefined });
    } else {
      const extra = chance && chance.steps > 1 ? ` (${chance.step}ª chance)` : '';
      log(s, `${p.name} pescou para ${label}${extra}: ${cardLabel(c)} — ${outcome}.`,
        { type: 'check', to: p.id, checkCard: c, success: good(c), card: purpose, step: chance?.step, steps: chance?.steps, overall: success });
    }
  });
  return { card: flipped.find(good) ?? flipped[0], success };
}
const SUIT_CH = { hearts: '♥', diamonds: '♦', clubs: '♣', spades: '♠' } as const;
function cardLabel(c: Card) {
  const r = ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' } as Record<number, string>)[c.rank] ?? c.rank;
  return `${r}${SUIT_CH[c.suit]}`;
}

// ---------------------------------------------------------------- criação
export interface NewPlayer { id: string; name: string }

export interface CreateOptions {
  /** id do jogador que será o Xerife; ausente = sorteio */
  sheriffId?: string | null;
  /** Xerife revelado no início (padrão: sim) */
  revealSheriff?: boolean;
  /** papéis e personagens já definidos por jogador (sorteio sem repetição, feito pelo servidor) */
  roles?: Record<string, Role>;
  chars?: Record<string, string>;
  /** quantidade de Renegados (null/ausente = tabela padrão) */
  renegades?: number | null;
  /** divisão personalizada completa (um papel por jogador) */
  pool?: Role[] | null;
}

export function createGame(players: NewPlayer[], opts: CreateOptions = {}): GameState {
  const n = players.length;
  const options: GameOptions = { revealSheriff: opts.revealSheriff !== false };
  const chars = shuffle(CHARACTERS.map(c => c.id)).slice(0, n);
  // Os assentos seguem a ordem do lobby embaralhada.
  const order = shuffle([...players]);
  const roles = shuffle(opts.pool && opts.pool.length === n ? [...opts.pool] : roleDistribution(n, opts.renegades));
  const chosen = opts.sheriffId ? order.findIndex(p => p.id === opts.sheriffId) : -1;
  if (chosen >= 0) {
    // coloca o papel de Xerife na posição do jogador escolhido; o resto continua sorteado
    const si = roles.indexOf('sheriff');
    [roles[si], roles[chosen]] = [roles[chosen], roles[si]];
  }
  const ps: PlayerState[] = order.map((pl, i) => {
    const role = opts.roles?.[pl.id] ?? roles[i];
    const ch = CHARACTER_BY_ID[opts.chars?.[pl.id] ?? chars[i]];
    // Com o Xerife secreto, ele não ganha a vida extra (senão a vida a mais o denunciaria).
    const max = ch.hp + (role === 'sheriff' && options.revealSheriff ? 1 : 0);
    return {
      id: pl.id, name: pl.name, seat: i, role, character: ch.id, hp: max, maxHp: max,
      hand: [], inPlay: [], alive: true, deathOrder: null, killedBy: null,
      stats: { kills: 0, damageDealt: 0, damageTaken: 0, cardsPlayed: 0, bangsPlayed: 0, missedPlayed: 0 },
    };
  });
  const s: GameState = {
    players: ps, deck: shuffle(buildDeck(makeId)), discard: [],
    turn: { playerId: '', phase: 'draw', number: 0, bangsPlayed: 0 },
    queue: [], pending: null, store: [], status: 'playing', winner: null, winners: [],
    log: [], seq: 0, actionSeq: 0, deaths: 0, startedAt: Date.now(), endedAt: null, options, explosions: [],
  };
  log(s, 'A partida começou! Os papéis foram distribuídos.', { type: 'info' });
  for (const p of ps) drawCards(s, p, p.hp, 'mão inicial');
  if (options.revealSheriff) {
    const sheriff = ps.find(p => p.role === 'sheriff')!;
    log(s, `${sheriff.name} é o Xerife e começa jogando.`, { type: 'info' });
    startTurn(s, sheriff.id);
  } else {
    // quem começa é sorteado, para não denunciar o Xerife secreto
    const first = ps[randInt(ps.length)];
    log(s, `O Xerife está escondido entre vocês! ${first.name} foi sorteado para começar.`, { type: 'info' });
    startTurn(s, first.id);
  }
  settle(s);
  return s;
}

// ---------------------------------------------------------------- turnos
function startTurn(s: GameState, id: string) {
  if (s.status !== 'playing') return;
  const p = P(s, id);
  s.turn = { playerId: id, phase: 'draw', number: s.turn.number + 1, bangsPlayed: 0 };
  s.actionSeq++;
  log(s, `É a vez de ${p.name}.`, { type: 'turn', to: id });
  turnStartChecks(s, p);
}

/** Início do turno: Dinamite e Prisão exigem que o jogador "pesque" (botão), depois vem a pesca normal. */
function turnStartChecks(s: GameState, p: PlayerState) {
  if (!s.turn.dynDone && p.inPlay.some(c => c.kind === 'dynamite')) {
    s.pending = { kind: 'turnCheck', playerId: p.id, check: 'dynamite' };
    return;
  }
  if (p.inPlay.some(c => c.kind === 'jail')) {
    s.pending = { kind: 'turnCheck', playerId: p.id, check: 'jail' };
    return;
  }
  beginDrawPhase(s, p);
}

function resolveTurnCheck(s: GameState, p: PlayerState, check: 'dynamite' | 'jail') {
  s.pending = null;
  if (check === 'dynamite') {
    s.turn.dynDone = true;
    const dyn = p.inPlay.find(c => c.kind === 'dynamite');
    if (dyn) {
      const r = drawCheck(s, p, 'dynamite');
      p.inPlay = p.inPlay.filter(c => c !== dyn);
      if (!r.success) {
        discardCard(s, dyn);
        log(s, `💥 A Dinamite explodiu na mão de ${p.name}!`, { type: 'explode', to: p.id });
        damage(s, p, 3, null);
        s.explosions.push({ playerId: p.id, turn: s.turn.number, died: !p.alive });
        if (s.status !== 'playing' || !p.alive) return; // settle() passa o turno
      } else {
        s.dynamiteChecked = true;
        const nx = nextAlive(s, p.id);
        if (nx && nx.id !== p.id && !nx.inPlay.some(c => c.kind === 'dynamite')) {
          nx.inPlay.push(dyn);
          log(s, `A Dinamite passou para ${nx.name}.`, { type: 'equip', from: p.id, to: nx.id, card: 'dynamite' });
        } else {
          p.inPlay.push(dyn);
        }
      }
    }
    turnStartChecks(s, p);
    return;
  }
  const jail = p.inPlay.find(c => c.kind === 'jail');
  if (jail) {
    const r = drawCheck(s, p, 'jail');
    p.inPlay = p.inPlay.filter(c => c !== jail);
    discardCard(s, jail);
    if (!r.success) {
      log(s, `${p.name} continua preso e perde o turno.`, { type: 'jail', to: p.id });
      nextTurn(s);
      return;
    }
    log(s, `${p.name} escapou da Prisão!`, { type: 'jail', to: p.id, success: true });
  }
  turnStartChecks(s, p);
}

function beginDrawPhase(s: GameState, p: PlayerState) {
  s.turn.phase = 'draw';
  const a = ability(p);
  if (a === 'jesse' && othersInOrder(s, p.id).some(o => o.hand.length > 0)) {
    s.pending = { kind: 'jesseChoose', playerId: p.id };
    return;
  }
  if (a === 'pedro' && s.discard.length > 0) {
    s.pending = { kind: 'pedroChoose', playerId: p.id };
    return;
  }
  if (a === 'kit') {
    const cards: Card[] = [];
    for (let i = 0; i < 3; i++) { const c = takeTop(s); if (c) cards.push(c); }
    if (cards.length > 2) {
      s.pending = { kind: 'kitChoose', playerId: p.id, cards };
      return;
    }
    p.hand.push(...cards);
    log(s, `${p.name} pescou ${cards.length} cartas.`, { type: 'draw', to: p.id, amount: cards.length });
    s.turn.phase = 'play';
    return;
  }
  // pesca normal: o jogador aperta o botão "Pescar"
  s.pending = { kind: 'drawPhase', playerId: p.id };
}

function doNormalDraw(s: GameState, p: PlayerState) {
  if (ability(p) === 'blackjack') {
    drawCards(s, p, 1);
    const second = takeTop(s);
    if (second) {
      p.hand.push(second);
      const red = second.suit === 'hearts' || second.suit === 'diamonds';
      log(s, `${p.name} revelou a 2ª carta: ${cardName(second.kind)} ${cardLabel(second)}${red ? ' — vermelha, pesca mais uma!' : '.'}`,
        { type: 'draw', to: p.id, amount: 1, checkCard: second, success: red });
      if (red) drawCards(s, p, 1, 'Carta Marcada');
    }
  } else {
    drawCards(s, p, 2);
  }
  s.turn.phase = 'play';
}

function nextTurn(s: GameState) {
  if (s.status !== 'playing') return;
  const nx = nextAlive(s, s.turn.playerId);
  if (nx) startTurn(s, nx.id);
}

// ---------------------------------------------------------------- dano e morte
function heal(s: GameState, p: PlayerState, n: number, why: string) {
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + n);
  if (p.hp > before) log(s, `${p.name} recuperou ${p.hp - before} vida (${why}).`, { type: 'heal', to: p.id, amount: p.hp - before });
}

function damage(s: GameState, target: PlayerState, amount: number, sourceId: string | null) {
  if (!target.alive || s.status !== 'playing') return;
  target.hp -= amount;
  target.stats.damageTaken += amount;
  const src = sourceId ? getPlayer(s, sourceId) : undefined;
  if (src && src !== target) src.stats.damageDealt += amount;
  log(s, `${target.name} perdeu ${amount} vida${amount > 1 ? 's' : ''}.`, { type: 'damage', from: sourceId ?? undefined, to: target.id, amount });

  if (target.hp <= 0) trySave(s, target);
  if (target.hp <= 0) { kill(s, target, sourceId); return; }

  if (ability(target) === 'drawOnDamage') drawCards(s, target, amount, 'Couro Duro');
  if (ability(target) === 'gringo' && src && src.alive && src !== target) {
    for (let i = 0; i < amount && src.hand.length; i++) {
      const c = src.hand.splice(randInt(src.hand.length), 1)[0];
      target.hand.push(c);
      log(s, `${target.name} pegou uma carta da mão de ${src.name} (Olho por Olho).`, { type: 'steal', from: src.id, to: target.id },
        { for: [src.id, target.id], text: `${target.name} pegou ${cardName(c.kind)} da mão de ${src.name} (Olho por Olho).`, fx: { type: 'steal', from: src.id, to: target.id, shown: c } });
    }
  }
}

/** Ao perder a última vida: Cervejas automáticas (com 3+ vivos) e, para Doc Mercer, o Elixir. */
function trySave(s: GameState, p: PlayerState) {
  const canBeer = alivePlayers(s).length > 2;
  while (p.hp <= 0 && canBeer) {
    const beer = p.hand.find(c => c.kind === 'beer');
    if (!beer) break;
    removeFromHand(p, beer.id);
    discardCard(s, beer);
    p.hp++;
    p.stats.cardsPlayed++;
    log(s, `${p.name} bebeu uma Cerveja para continuar vivo!`, { type: 'heal', to: p.id, amount: 1, card: 'beer' });
  }
  while (p.hp <= 0 && ability(p) === 'sid' && p.hand.length >= 2) {
    const ranked = [...p.hand].sort((a, b) => cardValue(a) - cardValue(b));
    for (const c of ranked.slice(0, 2)) { removeFromHand(p, c.id); discardCard(s, c); }
    p.hp++;
    log(s, `${p.name} usou o Elixir (descartou 2 cartas) e se salvou!`, { type: 'heal', to: p.id, amount: 1 });
  }
}
function cardValue(c: Card): number {
  return ({ missed: 9, beer: 10, bang: 8, panic: 6, catbalou: 5, duel: 5, gatling: 7, indians: 6 } as Partial<Record<CardKind, number>>)[c.kind] ?? 3;
}

function kill(s: GameState, victim: PlayerState, killerId: string | null) {
  victim.alive = false;
  victim.hp = 0;
  victim.deathOrder = ++s.deaths;
  const killer = killerId && killerId !== victim.id ? getPlayer(s, killerId) : undefined;
  victim.killedBy = killer?.id ?? null;
  log(s, `☠ ${victim.name} foi eliminado! Era ${ROLE_INFO[victim.role].name}.`, { type: 'death', from: killer?.id, to: victim.id });

  // A Dinamite não morre com o dono: continua acesa e passa para o próximo jogador vivo.
  const dyn = victim.inPlay.find(c => c.kind === 'dynamite');
  const cards = [...victim.hand, ...victim.inPlay.filter(c => c !== dyn)];
  victim.hand = [];
  victim.inPlay = [];
  if (dyn && !s.dynamiteChecked) {
    // ainda não deu a volta nem foi conferida: sai do jogo junto com o jogador
    s.discard.push(dyn);
    log(s, `A Dinamite saiu do jogo com ${victim.name} (ainda não tinha sido conferida).`, { type: 'discard', to: victim.id, card: 'dynamite' });
  } else if (dyn) {
    const nx = othersInOrder(s, victim.id).find(o => !o.inPlay.some(c => c.kind === 'dynamite'));
    if (nx) {
      nx.inPlay.push(dyn);
      log(s, `A Dinamite de ${victim.name} continua acesa e passou para ${nx.name}.`, { type: 'equip', from: victim.id, to: nx.id, card: 'dynamite' });
    } else {
      cards.push(dyn);
    }
  }
  const vulture = alivePlayers(s).find(p => ability(p) === 'vulture');
  if (vulture && cards.length) {
    vulture.hand.push(...cards);
    log(s, `${vulture.name} ficou com as ${cards.length} cartas de ${victim.name} (Carniça).`, { type: 'steal', from: victim.id, to: vulture.id, amount: cards.length });
  } else {
    s.discard.push(...cards);
  }

  if (checkVictory(s)) return;

  if (killer && killer.alive) {
    killer.stats.kills++;
    if (victim.role === 'outlaw') drawCards(s, killer, 3, 'recompensa por eliminar um Fora da Lei');
    if (victim.role === 'deputy' && killer.role === 'sheriff') {
      const lost = [...killer.hand, ...killer.inPlay];
      killer.hand = [];
      killer.inPlay = [];
      s.discard.push(...lost);
      log(s, `O Xerife eliminou um Vice e descartou todas as suas cartas como penalidade!`, { type: 'discard', to: killer.id });
    }
  }
}

function checkVictory(s: GameState): boolean {
  const alive = alivePlayers(s);
  const sheriff = s.players.find(p => p.role === 'sheriff')!;
  let winner: GameState['winner'] = null;
  if (!sheriff.alive) {
    winner = alive.length === 1 && alive[0].role === 'renegade' ? 'renegade' : 'outlaws';
  } else if (!alive.some(p => p.role === 'outlaw' || p.role === 'renegade')) {
    winner = 'law';
  }
  if (!winner) return false;
  s.status = 'ended';
  s.winner = winner;
  s.endedAt = Date.now();
  s.pending = null;
  s.queue = [];
  s.winners = s.players.filter(p =>
    winner === 'law' ? (p.role === 'sheriff' || p.role === 'deputy')
      : winner === 'outlaws' ? p.role === 'outlaw'
        : p.role === 'renegade' && p.alive).map(p => p.id);
  const label = { law: 'O Xerife e seus Vices venceram!', outlaws: 'Os Fora da Lei venceram!', renegade: 'O Renegado venceu!' }[winner];
  log(s, `🏆 ${label}`, { type: 'win' });
  return true;
}

// ---------------------------------------------------------------- fila de efeitos
function settle(s: GameState) {
  for (let guard = 0; guard < 500; guard++) {
    if (s.status !== 'playing') return;
    suzyCheck(s);
    if (s.pending) return;
    if (s.queue.length) { processStep(s); continue; }
    if (s.store.length) { s.discard.push(...s.store); s.store = []; }
    const cur = getPlayer(s, s.turn.playerId);
    if (cur && !cur.alive) { nextTurn(s); continue; }
    return;
  }
}

function suzyCheck(s: GameState) {
  for (const p of alivePlayers(s)) {
    if (ability(p) === 'suzy' && p.hand.length === 0 && s.status === 'playing') {
      // não compra durante a escolha do próprio descarte
      drawCards(s, p, 1, 'Mão Cheia');
    }
  }
}

function processStep(s: GameState) {
  const step = s.queue[0];
  switch (step.k) {
    case 'bang': {
      const t = getPlayer(s, step.targetId);
      if (!t || !t.alive) { s.queue.shift(); return; }
      const barrels = (t.inPlay.some(c => c.kind === 'barrel') ? 1 : 0) + (ability(t) === 'virtualBarrel' ? 1 : 0);
      s.pending = { kind: 'respondBang', playerId: t.id, attackerId: step.attackerId, needed: step.needed, source: step.source, barrelsLeft: barrels, barrelsTotal: barrels };
      return;
    }
    case 'indians': {
      const t = getPlayer(s, step.targetId);
      if (!t || !t.alive) { s.queue.shift(); return; }
      s.pending = { kind: 'respondIndians', playerId: t.id, attackerId: step.attackerId };
      return;
    }
    case 'duel': {
      const a = getPlayer(s, step.attackerId), t = getPlayer(s, step.targetId);
      if (!a?.alive || !t?.alive) { s.queue.shift(); return; }
      const opp = step.turnOf === a.id ? t.id : a.id;
      s.pending = { kind: 'respondDuel', playerId: step.turnOf, opponentId: opp, attackerId: a.id };
      return;
    }
    case 'store': {
      const p = getPlayer(s, step.playerId);
      if (!p || !p.alive || !s.store.length) { s.queue.shift(); return; }
      if (s.store.length === 1) {
        const c = s.store.pop()!;
        p.hand.push(c);
        log(s, `${p.name} ficou com ${cardName(c.kind)} do Armazém.`, { type: 'draw', to: p.id, card: c.kind, amount: 1 });
        s.queue.shift();
        return;
      }
      s.pending = { kind: 'storePick', playerId: p.id };
      return;
    }
  }
}

// ---------------------------------------------------------------- opções de jogada
export function getPlayOptions(s: GameState, pid: string): Record<string, PlayOption> {
  const out: Record<string, PlayOption> = {};
  const p = getPlayer(s, pid);
  if (!p) return out;
  const myTurn = s.status === 'playing' && !s.pending && s.turn.playerId === pid && s.turn.phase === 'play' && p.alive;
  const others = othersInOrder(s, pid);
  const aliveCount = alivePlayers(s).length;
  for (const c of p.hand) {
    const no = (reason: string): PlayOption => ({ playable: false, reason, target: 'none' });
    if (!myTurn) { out[c.id] = no(s.turn.playerId === pid ? 'Aguarde' : 'Não é o seu turno'); continue; }
    let kind: CardKind = c.kind;
    let asKind: CardKind | undefined;
    if (kind === 'missed' && ability(p) === 'calamity') { kind = 'bang'; asKind = 'bang'; }
    let o: PlayOption;
    switch (kind) {
      case 'bang': {
        // Regra da mesa: trocar de arma depois de atirar não libera outro BANG! (nem para a Volcanic).
        const unlimited = ability(p) === 'willy' || (p.inPlay.some(x => x.kind === 'volcanic') && !s.turn.weaponSwapAfterBang);
        if (!unlimited && s.turn.bangsPlayed >= 1) { o = no('Você já jogou um BANG! neste turno'); break; }
        const range = weaponRange(p);
        const targets = others.filter(t => distance(s, pid, t.id) <= range).map(t => t.id);
        o = targets.length ? { playable: true, target: 'player', targets } : no('Ninguém ao alcance da sua arma');
        break;
      }
      case 'missed': o = no('Só pode ser usado para se defender'); break;
      case 'beer':
        if (aliveCount <= 2) o = no('Sem efeito com apenas 2 jogadores');
        else if (p.hp >= p.maxHp) o = no('Sua vida já está cheia');
        else o = { playable: true, target: 'none' };
        break;
      case 'saloon': case 'gatling': case 'indians': case 'stagecoach': case 'wellsfargo': case 'generalstore':
        o = { playable: true, target: 'none' }; break;
      case 'duel':
        o = { playable: true, target: 'player', targets: others.map(t => t.id) }; break;
      case 'panic': {
        const targets = others.filter(t => distance(s, pid, t.id) <= 1 && (t.hand.length || t.inPlay.length)).map(t => t.id);
        o = targets.length ? { playable: true, target: 'playerCard', targets } : no('Ninguém a distância 1 com cartas');
        break;
      }
      case 'catbalou': {
        const targets = others.filter(t => t.hand.length || t.inPlay.length).map(t => t.id);
        o = targets.length ? { playable: true, target: 'playerCard', targets } : no('Ninguém tem cartas');
        break;
      }
      case 'jail': {
        // Com o Xerife secreto, qualquer um pode ser preso (bloquear o Xerife o denunciaria).
        const targets = others.filter(t => (t.role !== 'sheriff' || !s.options.revealSheriff) && !t.inPlay.some(x => x.kind === 'jail')).map(t => t.id);
        o = targets.length ? { playable: true, target: 'player', targets } : no('Ninguém pode ser preso');
        break;
      }
      case 'dynamite': case 'barrel': case 'scope': case 'mustang':
        o = p.inPlay.some(x => x.kind === kind) ? no('Você já tem essa carta em jogo') : { playable: true, target: 'none' };
        break;
      default: // armas
        o = p.inPlay.some(x => x.kind === kind) ? no('Você já está com essa arma') : { playable: true, target: 'none' };
    }
    if (asKind) o.asKind = asKind;
    out[c.id] = o;
  }
  return out;
}

// ---------------------------------------------------------------- ações
export function currentActor(s: GameState): string | null {
  if (s.status !== 'playing') return null;
  return s.pending?.playerId ?? s.turn.playerId;
}

export function applyAction(s: GameState, pid: string, a: Action): ActionResult {
  if (s.status !== 'playing') return { ok: false, error: 'A partida terminou' };
  const p = getPlayer(s, pid);
  if (!p || !p.alive) return { ok: false, error: 'Você não está participando' };
  if (!a || typeof a !== 'object' || typeof (a as Action).type !== 'string') return { ok: false, error: 'Ação inválida' };
  let r: ActionResult;
  try {
    switch (a.type) {
      case 'play': r = doPlay(s, p, a); break;
      case 'endTurn': r = doEndTurn(s, p); break;
      case 'respond': r = doRespond(s, p, Array.isArray(a.cardIds) ? a.cardIds.map(String) : []); break;
      case 'choose': r = doChoose(s, p, a.choice); break;
      case 'discard': r = doDiscard(s, p, Array.isArray(a.cardIds) ? a.cardIds.map(String) : []); break;
      case 'sid': r = doSid(s, p, Array.isArray(a.cardIds) ? a.cardIds.map(String) : []); break;
      case 'barrel': r = doBarrel(s, p); break;
      default: r = { ok: false, error: 'Ação desconhecida' };
    }
  } catch (e) {
    console.error(e);
    return { ok: false, error: 'Erro interno' };
  }
  if (r.ok) { s.actionSeq++; settle(s); }
  return r;
}

const fail = (error: string): ActionResult => ({ ok: false, error });
const OK: ActionResult = { ok: true };

function doPlay(s: GameState, p: PlayerState, a: Extract<Action, { type: 'play' }>): ActionResult {
  if (s.pending) return fail('Aguarde a resolução da jogada atual');
  if (s.turn.playerId !== p.id) return fail('Não é o seu turno');
  if (s.turn.phase !== 'play') return fail('Fora da fase de jogar cartas');
  const card = p.hand.find(c => c.id === a.cardId);
  if (!card) return fail('Você não tem essa carta');
  const opt = getPlayOptions(s, p.id)[card.id];
  if (!opt?.playable) return fail(opt?.reason ?? 'Carta não pode ser jogada');
  let target: PlayerState | undefined;
  if (opt.target !== 'none') {
    if (!a.targetId || !opt.targets?.includes(a.targetId)) return fail('Alvo inválido');
    target = P(s, a.targetId);
  }
  let targetCard: 'hand' | Card | undefined;
  if (opt.target === 'playerCard') {
    // Pânico! e Cat Balou: a carta sai sempre da mão, ao acaso. Só com a mão vazia se escolhe uma carta em jogo.
    if (target!.hand.length) targetCard = 'hand';
    else {
      targetCard = target!.inPlay.find(c => c.id === a.targetCard);
      if (!targetCard) return fail('Escolha uma carta em jogo do alvo');
    }
  }

  const kind = opt.asKind ?? card.kind;
  removeFromHand(p, card.id);
  p.stats.cardsPlayed++;
  const info = CARD_INFO[card.kind];
  const goesInPlay = info.color !== 'brown';
  if (!goesInPlay) discardCard(s, card);

  switch (kind) {
    case 'bang': {
      s.turn.bangsPlayed++;
      p.stats.bangsPlayed++;
      const needed = ability(p) === 'slab' ? 2 : 1;
      log(s, `${p.name} atirou em ${target!.name}${card.kind === 'missed' ? ' (Errou! usado como BANG!)' : ''}!`, { type: 'shot', from: p.id, to: target!.id, card: 'bang' });
      s.queue.push({ k: 'bang', attackerId: p.id, targetId: target!.id, needed, source: 'bang', barrelDone: false });
      break;
    }
    case 'beer':
      log(s, `${p.name} bebeu uma Cerveja.`, { type: 'play', from: p.id, card: 'beer' });
      heal(s, p, 1, 'Cerveja');
      break;
    case 'saloon':
      log(s, `${p.name} pagou uma rodada no Saloon!`, { type: 'play', from: p.id, card: 'saloon' });
      for (const x of alivePlayers(s)) heal(s, x, 1, 'Saloon');
      break;
    case 'gatling':
      log(s, `${p.name} disparou a Gatling contra todos!`, { type: 'shot', from: p.id, card: 'gatling' });
      for (const t of othersInOrder(s, p.id)) s.queue.push({ k: 'bang', attackerId: p.id, targetId: t.id, needed: 1, source: 'gatling', barrelDone: false });
      break;
    case 'indians':
      log(s, `${p.name} jogou Índios! Todos devem descartar um BANG!.`, { type: 'play', from: p.id, card: 'indians' });
      for (const t of othersInOrder(s, p.id)) s.queue.push({ k: 'indians', attackerId: p.id, targetId: t.id });
      break;
    case 'duel':
      log(s, `${p.name} desafiou ${target!.name} para um Duelo!`, { type: 'play', from: p.id, to: target!.id, card: 'duel' });
      s.queue.push({ k: 'duel', attackerId: p.id, targetId: target!.id, turnOf: target!.id });
      break;
    case 'panic':
    case 'catbalou': {
      const t = target!;
      let taken: Card;
      let where: string;
      if (targetCard === 'hand') {
        taken = t.hand.splice(randInt(t.hand.length), 1)[0];
        where = 'da mão';
      } else {
        taken = targetCard as Card;
        t.inPlay = t.inPlay.filter(c => c.id !== taken.id);
        where = `em jogo (${cardName(taken.kind)})`;
      }
      if (kind === 'panic') {
        p.hand.push(taken);
        const fromHand = targetCard === 'hand';
        const fx: Fx = { type: 'steal', from: t.id, to: p.id, card: 'panic', shown: fromHand ? undefined : taken };
        const priv = fromHand ? { for: [p.id, t.id], text: `${p.name} roubou ${cardName(taken.kind)} da mão de ${t.name} (Pânico!).`, fx: { ...fx, shown: taken } } : undefined;
        log(s, `${p.name} roubou uma carta ${where} de ${t.name} (Pânico!).`, fx, priv);
      } else {
        discardCard(s, taken);
        log(s, `${p.name} usou Cat Balou: ${t.name} descartou ${cardName(taken.kind)} ${targetCard === 'hand' ? 'da mão, ao acaso' : 'que estava em jogo'}.`,
          { type: 'discard', from: p.id, to: t.id, card: 'catbalou', shown: taken });
      }
      break;
    }
    case 'stagecoach':
      log(s, `${p.name} jogou Diligência.`, { type: 'play', from: p.id, card: 'stagecoach' });
      drawCards(s, p, 2, 'Diligência');
      break;
    case 'wellsfargo':
      log(s, `${p.name} jogou Wells Fargo.`, { type: 'play', from: p.id, card: 'wellsfargo' });
      drawCards(s, p, 3, 'Wells Fargo');
      break;
    case 'generalstore': {
      const order = [p, ...othersInOrder(s, p.id)];
      for (let i = 0; i < order.length; i++) { const c = takeTop(s); if (c) s.store.push(c); }
      log(s, `${p.name} abriu o Armazém: ${s.store.length} cartas reveladas.`, { type: 'play', from: p.id, card: 'generalstore' });
      for (const x of order) s.queue.push({ k: 'store', playerId: x.id });
      break;
    }
    case 'jail':
      target!.inPlay.push(card);
      log(s, `${p.name} mandou ${target!.name} para a Prisão!`, { type: 'equip', from: p.id, to: target!.id, card: 'jail' });
      break;
    default: {
      if (isWeapon(card.kind)) {
        if (s.turn.bangsPlayed > 0) s.turn.weaponSwapAfterBang = true;
        const old = p.inPlay.find(c => isWeapon(c.kind));
        if (old) { p.inPlay = p.inPlay.filter(c => c !== old); discardCard(s, old); }
      }
      p.inPlay.push(card);
      if (card.kind === 'dynamite') s.dynamiteChecked = false;
      log(s, `${p.name} equipou ${info.name}.`, { type: 'equip', from: p.id, to: p.id, card: card.kind });
    }
  }
  return OK;
}

function doEndTurn(s: GameState, p: PlayerState): ActionResult {
  if (s.pending) return fail('Há uma decisão pendente');
  if (s.turn.playerId !== p.id || s.turn.phase !== 'play') return fail('Não é o seu turno');
  // Regra da mesa: o limite de cartas é a vida inicial (máxima) do personagem.
  const excess = p.hand.length - p.maxHp;
  if (excess > 0) {
    s.turn.phase = 'discard';
    s.pending = { kind: 'discardExcess', playerId: p.id, count: excess };
    return OK;
  }
  log(s, `${p.name} encerrou o turno.`, { type: 'info', from: p.id });
  nextTurn(s);
  return OK;
}

function isMissLike(p: PlayerState, c: Card) {
  return c.kind === 'missed' || (c.kind === 'bang' && ability(p) === 'calamity');
}
function isBangLike(p: PlayerState, c: Card) {
  return c.kind === 'bang' || (c.kind === 'missed' && ability(p) === 'calamity');
}
function pickCards(p: PlayerState, ids: string[]): Card[] | null {
  if (new Set(ids).size !== ids.length) return null;
  const cards = ids.map(id => p.hand.find(c => c.id === id));
  return cards.every(Boolean) ? (cards as Card[]) : null;
}

function doRespond(s: GameState, p: PlayerState, ids: string[]): ActionResult {
  const pend = s.pending;
  if (!pend || pend.playerId !== p.id) return fail('Não há nada para você responder');
  const cards = pickCards(p, ids);
  if (!cards) return fail('Carta inválida');
  const step = s.queue[0];
  switch (pend.kind) {
    case 'respondBang': {
      if (cards.length) {
        if (cards.length !== pend.needed) return fail(`Você precisa de ${pend.needed} Errou! para escapar`);
        if (!cards.every(c => isMissLike(p, c))) return fail('Use Errou!' + (ability(p) === 'calamity' ? ' ou BANG!' : ''));
        for (const c of cards) { removeFromHand(p, c.id); discardCard(s, c); }
        p.stats.cardsPlayed += cards.length;
        p.stats.missedPlayed += cards.length;
        log(s, `${p.name} se esquivou com ${cards.length > 1 ? cards.length + ' cartas!' : cardName(cards[0].kind)}`, { type: 'miss', from: pend.attackerId, to: p.id, card: 'missed' });
      } else {
        damage(s, p, 1, pend.attackerId);
      }
      s.pending = null;
      s.queue.shift();
      return OK;
    }
    case 'respondIndians': {
      if (cards.length > 1) return fail('Descarte apenas um BANG!');
      if (cards.length) {
        if (!isBangLike(p, cards[0])) return fail('Descarte um BANG!');
        removeFromHand(p, cards[0].id); discardCard(s, cards[0]);
        p.stats.cardsPlayed++;
        log(s, `${p.name} descartou um BANG! e escapou dos Índios.`, { type: 'miss', to: p.id, card: 'indians' });
      } else {
        damage(s, p, 1, pend.attackerId);
      }
      s.pending = null;
      s.queue.shift();
      return OK;
    }
    case 'respondDuel': {
      if (cards.length > 1) return fail('Descarte apenas um BANG!');
      if (!step || step.k !== 'duel') return fail('Estado inválido');
      if (cards.length) {
        if (!isBangLike(p, cards[0])) return fail('Descarte um BANG!');
        removeFromHand(p, cards[0].id); discardCard(s, cards[0]);
        p.stats.cardsPlayed++;
        log(s, `${p.name} respondeu ao Duelo com um BANG!`, { type: 'shot', from: p.id, to: pend.opponentId, card: 'duel' });
        step.turnOf = pend.opponentId;
      } else {
        log(s, `${p.name} desistiu do Duelo.`, { type: 'info', to: p.id });
        s.queue.shift();
        damage(s, p, 1, pend.opponentId);
      }
      s.pending = null;
      return OK;
    }
    default:
      return fail('Use a escolha indicada');
  }
}

function doBarrel(s: GameState, p: PlayerState): ActionResult {
  const pend = s.pending;
  if (!pend || pend.kind !== 'respondBang' || pend.playerId !== p.id) return fail('Não há tiro para desviar');
  if (pend.barrelsLeft <= 0) return fail('Você já usou o Barril neste tiro');
  const total = pend.barrelsTotal ?? pend.barrelsLeft;
  pend.barrelsLeft--;
  const r = drawCheck(s, p, 'barrel', { step: total - pend.barrelsLeft, steps: total });
  if (r.success) {
    pend.needed--;
    log(s, `O tiro em ${p.name} acertou o Barril!`, { type: 'miss', to: p.id, card: 'barrel' });
    if (pend.needed <= 0) { s.pending = null; s.queue.shift(); }
  }
  return OK;
}

function doChoose(s: GameState, p: PlayerState, choice: string | string[]): ActionResult {
  const pend = s.pending;
  if (!pend || pend.playerId !== p.id) return fail('Nada para escolher');
  switch (pend.kind) {
    case 'turnCheck':
      resolveTurnCheck(s, p, pend.check);
      return OK;
    case 'drawPhase':
      s.pending = null;
      doNormalDraw(s, p);
      return OK;
    case 'storePick': {
      const id = String(choice);
      const i = s.store.findIndex(c => c.id === id);
      if (i < 0) return fail('Carta indisponível');
      const c = s.store.splice(i, 1)[0];
      p.hand.push(c);
      log(s, `${p.name} pegou ${cardName(c.kind)} do Armazém.`, { type: 'draw', to: p.id, card: c.kind, amount: 1 });
      s.pending = null;
      s.queue.shift();
      return OK;
    }
    case 'kitChoose': {
      const ids = Array.isArray(choice) ? choice.map(String) : [];
      if (ids.length !== 2 || new Set(ids).size !== 2) return fail('Escolha exatamente 2 cartas');
      const keep = pend.cards.filter(c => ids.includes(c.id));
      if (keep.length !== 2) return fail('Carta inválida');
      const back = pend.cards.filter(c => !ids.includes(c.id));
      p.hand.push(...keep);
      s.deck.push(...back);
      log(s, `${p.name} olhou 3 cartas e ficou com 2 (Peneira).`, { type: 'draw', to: p.id, amount: 2 });
      s.pending = null;
      s.turn.phase = 'play';
      return OK;
    }
    case 'jesseChoose': {
      const id = String(choice);
      if (id === 'deck') { s.pending = null; drawCards(s, p, 2); s.turn.phase = 'play'; return OK; }
      const t = getPlayer(s, id);
      if (!t || !t.alive || t.id === p.id || !t.hand.length) return fail('Escolha um jogador com cartas');
      const c = t.hand.splice(randInt(t.hand.length), 1)[0];
      p.hand.push(c);
      log(s, `${p.name} pegou uma carta da mão de ${t.name} (Dedos Leves).`, { type: 'steal', from: t.id, to: p.id },
        { for: [p.id, t.id], text: `${p.name} pegou ${cardName(c.kind)} da mão de ${t.name} (Dedos Leves).`, fx: { type: 'steal', from: t.id, to: p.id, shown: c } });
      s.pending = null;
      drawCards(s, p, 1);
      s.turn.phase = 'play';
      return OK;
    }
    case 'pedroChoose': {
      const id = String(choice);
      if (id === 'deck') { s.pending = null; drawCards(s, p, 2); s.turn.phase = 'play'; return OK; }
      if (id !== 'discard' || !s.discard.length) return fail('Escolha inválida');
      const c = s.discard.pop()!;
      p.hand.push(c);
      log(s, `${p.name} pegou ${cardName(c.kind)} do descarte (Segunda Mão).`, { type: 'draw', to: p.id, card: c.kind, amount: 1 });
      s.pending = null;
      drawCards(s, p, 1);
      s.turn.phase = 'play';
      return OK;
    }
    default:
      return fail('Escolha inválida');
  }
}

function doDiscard(s: GameState, p: PlayerState, ids: string[]): ActionResult {
  const pend = s.pending;
  if (!pend || pend.kind !== 'discardExcess' || pend.playerId !== p.id) return fail('Não é hora de descartar');
  const cards = pickCards(p, ids);
  if (!cards || cards.length !== pend.count) return fail(`Descarte exatamente ${pend.count} carta(s)`);
  for (const c of cards) { removeFromHand(p, c.id); discardCard(s, c); }
  log(s, `${p.name} descartou ${cards.length} carta${cards.length > 1 ? 's' : ''} e encerrou o turno.`, { type: 'discard', to: p.id, amount: cards.length });
  s.pending = null;
  nextTurn(s);
  return OK;
}

function doSid(s: GameState, p: PlayerState, ids: string[]): ActionResult {
  if (ability(p) !== 'sid') return fail('Seu personagem não tem essa habilidade');
  if (s.pending || s.turn.playerId !== p.id || s.turn.phase !== 'play') return fail('Use no seu turno');
  if (p.hp >= p.maxHp) return fail('Sua vida já está cheia');
  const cards = pickCards(p, ids);
  if (!cards || cards.length !== 2) return fail('Escolha 2 cartas');
  for (const c of cards) { removeFromHand(p, c.id); discardCard(s, c); }
  log(s, `${p.name} descartou 2 cartas para usar o Elixir.`, { type: 'play', from: p.id });
  heal(s, p, 1, 'Elixir');
  return OK;
}

/** Ação padrão quando o tempo acaba ou o jogador está ausente. */
export function defaultAction(s: GameState): { playerId: string; action: Action } | null {
  if (s.status !== 'playing') return null;
  const pend: Pending | null = s.pending;
  if (pend) {
    const p = P(s, pend.playerId);
    switch (pend.kind) {
      case 'respondBang':
        if (pend.barrelsLeft > 0) return { playerId: p.id, action: { type: 'barrel' } };
        return { playerId: p.id, action: { type: 'respond', cardIds: [] } };
      case 'respondIndians': case 'respondDuel':
        return { playerId: p.id, action: { type: 'respond', cardIds: [] } };
      case 'turnCheck': case 'drawPhase':
        return { playerId: p.id, action: { type: 'choose', choice: 'draw' } };
      case 'storePick': return { playerId: p.id, action: { type: 'choose', choice: s.store[0].id } };
      case 'kitChoose': return { playerId: p.id, action: { type: 'choose', choice: pend.cards.slice(0, 2).map(c => c.id) } };
      case 'jesseChoose': case 'pedroChoose': return { playerId: p.id, action: { type: 'choose', choice: 'deck' } };
      case 'discardExcess': return { playerId: p.id, action: { type: 'discard', cardIds: p.hand.slice(-pend.count).map(c => c.id) } };
    }
  }
  return { playerId: s.turn.playerId, action: { type: 'endTurn' } };
}

export type { Step };
