// Simula milhares de partidas com jogadores aleatórios (apenas ações legais e também ilegais)
// e verifica invariantes: conservação de cartas, vidas válidas, término da partida.
import { applyAction, createGame, defaultAction, getPlayOptions, currentActor, setRandom } from '../shared/engine/engine';
import { buildView } from '../shared/engine/view';
import type { Action, GameState } from '../shared/engine/types';

let seed = 12345;
const rng = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
setRandom(rng);
const pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)];

function totalCards(s: GameState) {
  let n = s.deck.length + s.discard.length + s.store.length;
  for (const p of s.players) n += p.hand.length + p.inPlay.length;
  if (s.pending?.kind === 'kitChoose') n += s.pending.cards.length;
  return n;
}

function check(s: GameState, ctx: string) {
  const n = totalCards(s);
  if (n !== 80) throw new Error(`${ctx}: cartas = ${n}`);
  const ids = new Set<string>();
  const all = [...s.deck, ...s.discard, ...s.store, ...s.players.flatMap(p => [...p.hand, ...p.inPlay]), ...(s.pending?.kind === 'kitChoose' ? s.pending.cards : [])];
  for (const c of all) { if (ids.has(c.id)) throw new Error(ctx + ': carta duplicada'); ids.add(c.id); }
  for (const p of s.players) {
    if (p.hp > p.maxHp) throw new Error(`${ctx}: vida acima do máximo`);
    if (p.alive && p.hp <= 0) throw new Error(`${ctx}: vivo com vida ${p.hp}`);
    if (!p.alive && (p.hand.length || p.inPlay.length)) throw new Error(`${ctx}: morto com cartas`);
    const kinds = p.inPlay.map(c => c.kind);
    if (new Set(kinds).size !== kinds.length) throw new Error(`${ctx}: equipamento duplicado`);
    if (p.inPlay.filter(c => ['volcanic', 'schofield', 'remington', 'carabine', 'winchester'].includes(c.kind)).length > 1) throw new Error(ctx + ': 2 armas');
    if (p.role === 'sheriff' && s.options.revealSheriff && kinds.includes('jail')) throw new Error(ctx + ': xerife preso');
  }
  if (s.status === 'playing') {
    const actor = currentActor(s)!;
    const a = s.players.find(p => p.id === actor);
    if (!a?.alive) throw new Error(ctx + ': ator morto');
  }
}

function randomAction(s: GameState, pid: string): Action {
  const p = s.players.find(x => x.id === pid)!;
  const pend = s.pending;
  if (pend) {
    switch (pend.kind) {
      case 'turnCheck': case 'drawPhase': return { type: 'choose', choice: 'draw' };
      case 'respondBang': {
        if (pend.barrelsLeft > 0 && rng() < 0.8) return { type: 'barrel' };
        const miss = p.hand.filter(c => c.kind === 'missed' || (c.kind === 'bang' && p.character === 'belle'));
        return rng() < 0.8 && miss.length >= pend.needed ? { type: 'respond', cardIds: miss.slice(0, pend.needed).map(c => c.id) } : { type: 'respond', cardIds: [] };
      }
      case 'respondIndians': case 'respondDuel': {
        const b = p.hand.filter(c => c.kind === 'bang' || (c.kind === 'missed' && p.character === 'belle'));
        return rng() < 0.7 && b.length ? { type: 'respond', cardIds: [b[0].id] } : { type: 'respond', cardIds: [] };
      }
      case 'storePick': return { type: 'choose', choice: pick(s.store).id };
      case 'kitChoose': return { type: 'choose', choice: pend.cards.slice(0, 2).map(c => c.id) };
      case 'jesseChoose': {
        const t = s.players.filter(x => x.alive && x.id !== pid && x.hand.length);
        return { type: 'choose', choice: rng() < 0.5 && t.length ? pick(t).id : 'deck' };
      }
      case 'pedroChoose': return { type: 'choose', choice: rng() < 0.5 ? 'discard' : 'deck' };
      case 'discardExcess': return { type: 'discard', cardIds: p.hand.slice(0, pend.count).map(c => c.id) };
    }
  }
  const opts = getPlayOptions(s, pid);
  const playable = Object.entries(opts).filter(([, o]) => o.playable);
  if (p.character === 'mercer' && p.hp < p.maxHp && p.hand.length >= 4 && rng() < 0.2) return { type: 'sid', cardIds: p.hand.slice(0, 2).map(c => c.id) };
  if (playable.length && rng() < 0.85) {
    const [cardId, o] = pick(playable);
    const a: Action = { type: 'play', cardId };
    if (o.target !== 'none') {
      a.targetId = pick(o.targets!);
      if (o.target === 'playerCard') {
        const t = s.players.find(x => x.id === a.targetId)!;
        const choices = [...(t.hand.length ? ['hand'] : []), ...t.inPlay.map(c => c.id)];
        a.targetCard = pick(choices);
      }
    }
    return a;
  }
  return { type: 'endTurn' };
}

// Ações ilegais que NUNCA devem ser aceitas
function tryIllegal(s: GameState) {
  const actor = currentActor(s);
  const other = s.players.find(p => p.alive && p.id !== actor);
  if (other && other.hand.length) {
    const r = applyAction(s, other.id, { type: 'play', cardId: other.hand[0].id, targetId: actor! });
    if (r.ok && !(s.pending === null && s.turn.playerId === other.id)) throw new Error('aceitou jogada fora do turno');
    if (r.ok) throw new Error('aceitou jogada fora do turno (2)');
  }
  if (actor) {
    const r = applyAction(s, actor, { type: 'play', cardId: 'naoexiste', targetId: other?.id });
    if (r.ok) throw new Error('aceitou carta inexistente');
  }
}

const games = Number(process.argv[2] ?? 3000);
const wins: Record<string, number> = {};
let totalTurns = 0, maxSteps = 0;
const t0 = Date.now();
for (let g = 0; g < games; g++) {
  const n = 4 + (g % 5);
  const hidden = g % 3 === 1;
  const s = createGame(Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'Jogador' + i })), { revealSheriff: !hidden, sheriffId: g % 4 === 0 ? 'p2' : null, renegades: g % 5 === 2 ? 0 : g % 5 === 3 ? 2 : null });
  if (g % 4 === 0 && s.players.find(p => p.id === 'p2')!.role !== 'sheriff') throw new Error('xerife escolhido não respeitado');
  check(s, `g${g} início`);
  let steps = 0;
  while (s.status === 'playing') {
    if (++steps > 20000) throw new Error(`g${g}: partida não terminou`);
    if (steps % 7 === 0) tryIllegal(s);
    const actor = currentActor(s)!;
    let a = randomAction(s, actor);
    if (steps > 4000) a = defaultAction(s)!.action; // força fim de partidas longas
    const r = applyAction(s, actor, a);
    if (!r.ok) {
      const d = defaultAction(s)!;
      const r2 = applyAction(s, d.playerId, d.action);
      if (!r2.ok) throw new Error(`g${g}: ação padrão falhou: ${r2.error} ${JSON.stringify(s.pending)}`);
    }
    check(s, `g${g} passo ${steps}`);
    // visões não podem vazar mãos alheias
    if (steps % 25 === 0 && s.status === "playing") for (const p of s.players) {
      const v = JSON.stringify(buildView(s, p.id));
      for (const o of s.players) if (o.id !== p.id) for (const c of o.hand) if (v.includes(c.id) && !s.store.some(x => x.id === c.id)) {
        // a carta pode estar visível no log? não: o log não contém ids
        { const idx=v.indexOf(c.id); throw new Error(`g${g}: visão de ${p.id} vaza carta ${c.id} da mão de ${o.id}: ...${v.slice(idx-200,idx+50)}`); }
      }
      for (const c of s.deck) if (v.includes(c.id)) throw new Error('visão vaza carta do baralho');
      for (const o of s.players) if (o.id !== p.id && (o.role !== 'sheriff' || hidden) && o.alive && v.includes(`"role":"${o.role}"`) && p.role !== o.role) {
        const roleCount = (v.match(new RegExp(`"role":"${o.role}"`, 'g')) || []).length;
        const legit = s.players.filter(x => x.role === o.role && (x.id === p.id || !x.alive || (x.role === 'sheriff' && !hidden))).length;
        if (roleCount > legit) throw new Error('visão vaza papel');
      }
    }
  }
  wins[s.winner!] = (wins[s.winner!] ?? 0) + 1;
  totalTurns += s.turn.number;
  maxSteps = Math.max(maxSteps, steps);
}
console.log(`✔ ${games} partidas simuladas em ${Date.now() - t0}ms. Vitórias:`, wins, `turnos médios: ${(totalTurns / games).toFixed(1)}, máx passos: ${maxSteps}`);
