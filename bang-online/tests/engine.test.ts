// Testes das regras com cenários controlados.
import assert from 'node:assert/strict';
import { applyAction, createGame, distance, getPlayOptions } from '../shared/engine/engine';
import { buildView } from '../shared/engine/view';
import type { Card, CardKind, Suit } from '../shared/cards';
import { CHARACTER_BY_ID } from '../shared/characters';
import type { GameState } from '../shared/engine/types';
import type { Role } from '../shared/roles';
import { assignRolesAndChars, type History } from '../shared/engine/assign';

import { ROLE_DISTRIBUTION, customRolesProblem, roleDistribution, rolesFromCounts } from '../shared/roles';
const ROLE_DISTRIBUTION_FOR = (n: number) => ROLE_DISTRIBUTION[n];
let uid = 0;
const C = (kind: CardKind, suit: Suit = 'clubs', rank = 5): Card => ({ id: 'k' + uid++, kind, suit, rank });

/** Cria uma mesa controlada: jogador i no assento i. Turno de p0, fase de jogo. */
function table(spec: { role: Role; char?: string; hp?: number; hand?: Card[]; inPlay?: Card[] }[], deckTop: Card[] = []): GameState {
  const s = createGame(spec.map((_, i) => ({ id: 'p' + i, name: 'J' + i })));
  s.players.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  spec.forEach((sp, i) => {
    const p = s.players[i];
    p.seat = i; p.role = sp.role; p.character = sp.char ?? 'barnaby_plain';
    p.maxHp = 4 + (sp.role === 'sheriff' ? 1 : 0); p.hp = sp.hp ?? p.maxHp;
    p.hand = sp.hand ?? []; p.inPlay = sp.inPlay ?? [];
  });
  s.deck = [...Array.from({ length: 30 }, () => C('stagecoach', 'clubs', 10)), ...deckTop.slice().reverse()];
  s.discard = [];
  s.pending = null; s.queue = []; s.store = [];
  s.turn = { playerId: 'p0', phase: 'play', number: 1, bangsPlayed: 0 };
  return s;
}
// personagem "sem habilidade" para testes
CHARACTER_BY_ID['barnaby_plain'] = { id: 'barnaby_plain', name: 'Teste', title: '', hp: 4, ability: 'virtualScope' as never, abilityName: '', description: '' };
(CHARACTER_BY_ID['barnaby_plain'] as { ability: string }).ability = 'none';

const ok = (r: { ok: boolean; error?: string }) => assert.ok(r.ok, r.error ?? "");
const no = (r: { ok: boolean }) => assert.ok(!r.ok);
let n = 0;
function test(name: string, fn: () => void) { fn(); n++; console.log('  ✓ ' + name); }

console.log('Regras:');

test('BANG! respeita o alcance e Errou! anula', () => {
  const bang = C('bang'), bang2 = C('bang'), miss = C('missed');
  const s = table([{ role: 'sheriff', hand: [bang, bang2] }, { role: 'outlaw', hand: [miss] }, { role: 'outlaw' }, { role: 'renegade' }, { role: 'outlaw' }]);
  assert.equal(distance(s, 'p0', 'p2'), 2);
  no(applyAction(s, 'p0', { type: 'play', cardId: bang.id, targetId: 'p2' }));
  ok(applyAction(s, 'p0', { type: 'play', cardId: bang.id, targetId: 'p1' }));
  assert.equal(s.pending?.kind, 'respondBang');
  no(applyAction(s, 'p0', { type: 'play', cardId: bang2.id, targetId: 'p4' })); // aguardando resposta
  ok(applyAction(s, 'p1', { type: 'respond', cardIds: [miss.id] }));
  assert.equal(s.players[1].hp, 4);
  no(applyAction(s, 'p0', { type: 'play', cardId: bang2.id, targetId: 'p4' })); // 1 BANG por turno
});

test('Sem Errou!, o alvo perde 1 vida', () => {
  const bang = C('bang');
  const s = table([{ role: 'sheriff', hand: [bang] }, { role: 'outlaw' }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: bang.id, targetId: 'p3' }));
  ok(applyAction(s, 'p3', { type: 'respond', cardIds: [] }));
  assert.equal(s.players[3].hp, 3);
});

test('Ninguém joga fora do turno nem carta que não tem', () => {
  const b = C('bang');
  const s = table([{ role: 'sheriff', hand: [C('bang')] }, { role: 'outlaw', hand: [b] }, { role: 'outlaw' }, { role: 'renegade' }]);
  no(applyAction(s, 'p1', { type: 'play', cardId: b.id, targetId: 'p0' }));
  no(applyAction(s, 'p0', { type: 'play', cardId: b.id, targetId: 'p1' }));
  no(applyAction(s, 'p1', { type: 'endTurn' }));
});

test('Volcanic e Kid Rawlins permitem vários BANG!', () => {
  const b1 = C('bang'), b2 = C('bang');
  const s = table([{ role: 'sheriff', hand: [b1, b2], inPlay: [C('volcanic')] }, { role: 'outlaw' }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: b1.id, targetId: 'p1' }));
  ok(applyAction(s, 'p1', { type: 'respond', cardIds: [] }));
  ok(applyAction(s, 'p0', { type: 'play', cardId: b2.id, targetId: 'p1' }));
  const c1 = C('bang'), c2 = C('bang');
  const t = table([{ role: 'sheriff', char: 'rawlins', hand: [c1, c2] }, { role: 'outlaw' }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(t, 'p0', { type: 'play', cardId: c1.id, targetId: 'p1' }));
  ok(applyAction(t, 'p1', { type: 'respond', cardIds: [] }));
  ok(applyAction(t, 'p0', { type: 'play', cardId: c2.id, targetId: 'p1' }));
});

test('Cutter Graves exige 2 Errou!', () => {
  const b = C('bang'), m1 = C('missed'), m2 = C('missed');
  const s = table([{ role: 'sheriff', char: 'cutter', hand: [b] }, { role: 'outlaw', hand: [m1, m2] }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: b.id, targetId: 'p1' }));
  no(applyAction(s, 'p1', { type: 'respond', cardIds: [m1.id] }));
  ok(applyAction(s, 'p1', { type: 'respond', cardIds: [m1.id, m2.id] }));
  assert.equal(s.players[1].hp, 4);
});

test('Barril: o alvo aperta "pescar"; Copas anula o tiro', () => {
  const b = C('bang');
  const s = table([{ role: 'sheriff', hand: [b] }, { role: 'outlaw', inPlay: [C('barrel')] }, { role: 'outlaw' }, { role: 'renegade' }], [C('beer', 'hearts', 7)]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: b.id, targetId: 'p1' }));
  assert.equal(s.pending?.kind, 'respondBang');
  no(applyAction(s, 'p2', { type: 'barrel' }));
  ok(applyAction(s, 'p1', { type: 'barrel' }));
  assert.equal(s.pending, null);
  assert.equal(s.players[1].hp, 4);
});

test('Barril sem Copas: não pode pescar de novo, mas ainda pode responder', () => {
  const b = C('bang');
  const s = table([{ role: 'sheriff', hand: [b] }, { role: 'outlaw', inPlay: [C('barrel')] }, { role: 'outlaw' }, { role: 'renegade' }], [C('beer', 'spades', 7)]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: b.id, targetId: 'p1' }));
  ok(applyAction(s, 'p1', { type: 'barrel' }));
  assert.equal(s.pending?.kind, 'respondBang');
  no(applyAction(s, 'p1', { type: 'barrel' }));
  ok(applyAction(s, 'p1', { type: 'respond', cardIds: [] }));
  assert.equal(s.players[1].hp, 3);
});

test('Barril vale para todo tiro: cada BANG! e cada tiro da Gatling', () => {
  const b1 = C('bang'), g = C('gatling');
  const s = table([{ role: 'sheriff', char: 'rawlins', hand: [b1, g] }, { role: 'outlaw', inPlay: [C('barrel')] }, { role: 'outlaw' }, { role: 'renegade' }],
    [C('beer', 'hearts', 7), C('beer', 'hearts', 8)]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: b1.id, targetId: 'p1' }));
  ok(applyAction(s, 'p1', { type: 'barrel' }));
  ok(applyAction(s, 'p0', { type: 'play', cardId: g.id }));
  ok(applyAction(s, 'p1', { type: 'barrel' }));
  assert.equal(s.players[1].hp, 4);
});

test('Prisão: não prende o Xerife; Copas escapa; senão perde o turno', () => {
  const j = C('jail'), j2 = C('jail');
  const s = table([{ role: 'deputy', hand: [j] }, { role: 'sheriff' }, { role: 'outlaw' }, { role: 'renegade' }], []);
  no(applyAction(s, 'p0', { type: 'play', cardId: j.id, targetId: 'p1' }));
  // p2 preso; turno: p0 -> p1 (xerife) -> p2 (preso, falha) -> p3
  ok(applyAction(s, 'p0', { type: 'play', cardId: j.id, targetId: 'p2' }));
  s.players[0].hand = [];
  ok(applyAction(s, 'p0', { type: 'endTurn' }));
  assert.equal(s.turn.playerId, 'p1');
  assert.equal(s.pending?.kind, 'drawPhase', 'pesca manual');
  ok(applyAction(s, 'p1', { type: 'choose', choice: 'draw' }));
  s.players[1].hand = [];
  ok(applyAction(s, 'p1', { type: 'endTurn' }));
  assert.equal(s.pending?.kind, 'turnCheck');
  s.deck.push(C('bang', 'spades', 9)); // pesca da prisão (topo)
  ok(applyAction(s, 'p2', { type: 'choose', choice: 'draw' }));
  assert.equal(s.turn.playerId, 'p3');
  assert.equal(s.players[2].inPlay.length, 0);
  // fuga com copas
  const t = table([{ role: 'sheriff', hand: [j2] }, { role: 'outlaw' }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(t, 'p0', { type: 'play', cardId: j2.id, targetId: 'p1' }));
  ok(applyAction(t, 'p0', { type: 'endTurn' }));
  t.deck.push(C('bang', 'hearts', 9));
  ok(applyAction(t, 'p1', { type: 'choose', choice: 'draw' }));
  assert.equal(t.turn.playerId, 'p1');
  assert.equal(t.pending?.kind, 'drawPhase');
});

test('Dinamite explode com 2-9 de Espadas e causa 3 de dano', () => {
  const s = table([{ role: 'sheriff' }, { role: 'outlaw', inPlay: [C('dynamite')] }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'endTurn' }));
  assert.deepEqual(s.pending, { kind: 'turnCheck', playerId: 'p1', check: 'dynamite' });
  s.deck.push(C('bang', 'spades', 5));
  ok(applyAction(s, 'p1', { type: 'choose', choice: 'draw' }));
  assert.equal(s.players[1].hp, 1);
  assert.equal(s.players[1].inPlay.length, 0);
  assert.deepEqual(s.explosions.map(e => e.playerId), ['p1']);
});

test('Dinamite que não explode passa adiante', () => {
  const s = table([{ role: 'sheriff' }, { role: 'outlaw', inPlay: [C('dynamite')] }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'endTurn' }));
  s.deck.push(C('bang', 'hearts', 5));
  ok(applyAction(s, 'p1', { type: 'choose', choice: 'draw' }));
  assert.equal(s.players[1].hp, 4);
  assert.ok(s.players[2].inPlay.some(c => c.kind === 'dynamite'));
});

test('Cerveja salva da morte (com 3+ vivos), mas não com 2', () => {
  const b = C('bang');
  const s = table([{ role: 'sheriff', hand: [b] }, { role: 'outlaw', hp: 1, hand: [C('beer')] }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: b.id, targetId: 'p1' }));
  ok(applyAction(s, 'p1', { type: 'respond', cardIds: [] }));
  assert.equal(s.players[1].alive, true);
  assert.equal(s.players[1].hp, 1);
  const b2 = C('bang');
  const t = table([{ role: 'sheriff', hand: [b2] }, { role: 'renegade', hp: 1, hand: [C('beer')] }]);
  ok(applyAction(t, 'p0', { type: 'play', cardId: b2.id, targetId: 'p1' }));
  ok(applyAction(t, 'p1', { type: 'respond', cardIds: [] }));
  assert.equal(t.status, 'ended');
  assert.equal(t.winner, 'law');
});

test('Cerveja não pode ser jogada com vida cheia', () => {
  const beer = C('beer');
  const s = table([{ role: 'sheriff', hand: [beer] }, { role: 'outlaw' }, { role: 'outlaw' }, { role: 'renegade' }]);
  assert.equal(getPlayOptions(s, 'p0')[beer.id].playable, false);
});

test('Eliminar Fora da Lei dá 3 cartas; Xerife que mata Vice perde tudo', () => {
  const b = C('bang');
  const s = table([{ role: 'deputy', hand: [b] }, { role: 'outlaw', hp: 1 }, { role: 'sheriff' }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: b.id, targetId: 'p1' }));
  ok(applyAction(s, 'p1', { type: 'respond', cardIds: [] }));
  assert.equal(s.players[1].alive, false);
  assert.equal(s.players[0].hand.length, 3);
  const b2 = C('bang');
  const t = table([{ role: 'sheriff', hand: [b2, C('beer')], inPlay: [C('scope')] }, { role: 'deputy', hp: 1 }, { role: 'outlaw' }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(t, 'p0', { type: 'play', cardId: b2.id, targetId: 'p1' }));
  ok(applyAction(t, 'p1', { type: 'respond', cardIds: [] }));
  assert.equal(t.players[0].hand.length, 0);
  assert.equal(t.players[0].inPlay.length, 0);
});

test('Vitórias: Fora da Lei, Renegado e Lei', () => {
  const b = C('bang');
  const s = table([{ role: 'outlaw', hand: [b] }, { role: 'sheriff', hp: 1 }, { role: 'renegade' }, { role: 'outlaw' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: b.id, targetId: 'p1' }));
  ok(applyAction(s, 'p1', { type: 'respond', cardIds: [] }));
  assert.equal(s.winner, 'outlaws');
  assert.deepEqual(s.winners.sort(), ['p0', 'p3']);
  const b2 = C('bang');
  const r = table([{ role: 'renegade', hand: [b2] }, { role: 'sheriff', hp: 1 }]);
  ok(applyAction(r, 'p0', { type: 'play', cardId: b2.id, targetId: 'p1' }));
  ok(applyAction(r, 'p1', { type: 'respond', cardIds: [] }));
  assert.equal(r.winner, 'renegade');
});

test('Duelo alterna até alguém não ter BANG!', () => {
  const d = C('duel'), a1 = C('bang'), t1 = C('bang'), t2 = C('bang');
  const s = table([{ role: 'sheriff', hand: [d, a1] }, { role: 'outlaw' }, { role: 'outlaw', hand: [t1, t2] }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: d.id, targetId: 'p2' }));
  assert.equal(s.pending?.playerId, 'p2');
  ok(applyAction(s, 'p2', { type: 'respond', cardIds: [t1.id] }));
  assert.equal(s.pending?.playerId, 'p0');
  ok(applyAction(s, 'p0', { type: 'respond', cardIds: [a1.id] }));
  assert.equal(s.pending?.playerId, 'p2');
  ok(applyAction(s, 'p2', { type: 'respond', cardIds: [t2.id] }));
  ok(applyAction(s, 'p0', { type: 'respond', cardIds: [] }));
  assert.equal(s.players[0].hp, 4);
  assert.equal(s.pending, null);
});

test('Índios e Gatling atingem todos os outros, em ordem', () => {
  const g = C('gatling'), m = C('missed'), b = C('bang');
  const s = table([{ role: 'sheriff', hand: [g] }, { role: 'outlaw', hand: [m] }, { role: 'outlaw' }, { role: 'renegade', inPlay: [C('barrel')] }], [C('bang', 'diamonds', 2)]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: g.id }));
  assert.equal(s.pending?.playerId, 'p1');
  ok(applyAction(s, 'p1', { type: 'respond', cardIds: [m.id] }));
  ok(applyAction(s, 'p2', { type: 'respond', cardIds: [] }));
  ok(applyAction(s, 'p3', { type: 'respond', cardIds: [] }));
  assert.deepEqual(s.players.map(p => p.hp), [5, 4, 3, 3]);
  const i = C('indians');
  const t = table([{ role: 'sheriff', hand: [i] }, { role: 'outlaw', hand: [b] }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(t, 'p0', { type: 'play', cardId: i.id }));
  ok(applyAction(t, 'p1', { type: 'respond', cardIds: [b.id] }));
  ok(applyAction(t, 'p2', { type: 'respond', cardIds: [] }));
  ok(applyAction(t, 'p3', { type: 'respond', cardIds: [] }));
  assert.deepEqual(t.players.map(p => p.hp), [5, 4, 3, 3]);
});

test('Armazém: cada vivo escolhe uma carta em ordem', () => {
  const g = C('generalstore');
  const s = table([{ role: 'sheriff', hand: [g] }, { role: 'outlaw' }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: g.id }));
  assert.equal(s.store.length, 4);
  no(applyAction(s, 'p1', { type: 'choose', choice: s.store[0].id }));
  ok(applyAction(s, 'p0', { type: 'choose', choice: s.store[0].id }));
  ok(applyAction(s, 'p1', { type: 'choose', choice: s.store[0].id }));
  ok(applyAction(s, 'p2', { type: 'choose', choice: s.store[0].id }));
  assert.equal(s.store.length, 0);
  assert.deepEqual(s.players.map(p => p.hand.length), [1, 1, 1, 1]);
});

test('Pânico só a distância 1; Mustang afasta; Luneta aproxima', () => {
  const pa = C('panic');
  const s = table([{ role: 'sheriff', hand: [pa] }, { role: 'outlaw', inPlay: [C('mustang')], hand: [C('bang')] }, { role: 'outlaw', hand: [C('bang')] }, { role: 'renegade', hand: [C('bang')] }]);
  assert.equal(distance(s, 'p0', 'p1'), 2);
  assert.deepEqual(getPlayOptions(s, 'p0')[pa.id].targets, ['p3']);
  s.players[0].inPlay.push(C('scope'));
  assert.deepEqual(getPlayOptions(s, 'p0')[pa.id].targets!.sort(), ['p1', 'p2', 'p3']);
  s.players[1].hand = []; // com a mão vazia, escolhe-se a carta em jogo
  ok(applyAction(s, 'p0', { type: 'play', cardId: pa.id, targetId: 'p1', targetCard: s.players[1].inPlay[0].id }));
  assert.equal(s.players[1].inPlay.length, 0);
  assert.equal(s.players[0].hand[0].kind, 'mustang');
});

test('Cat Balou descarta carta em jogo de qualquer distância', () => {
  const cb = C('catbalou');
  const s = table([{ role: 'sheriff', hand: [cb] }, { role: 'outlaw' }, { role: 'outlaw', inPlay: [C('barrel')] }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: cb.id, targetId: 'p2', targetCard: s.players[2].inPlay[0].id }));
  assert.equal(s.players[2].inPlay.length, 0);
  assert.equal(s.discard[s.discard.length - 1].kind, 'barrel');
});

test('Equipamento duplicado é proibido; arma nova substitui a antiga', () => {
  const m1 = C('mustang'), w = C('winchester');
  const s = table([{ role: 'sheriff', hand: [m1, w], inPlay: [C('mustang'), C('schofield')] }, { role: 'outlaw' }, { role: 'outlaw' }, { role: 'renegade' }]);
  no(applyAction(s, 'p0', { type: 'play', cardId: m1.id }));
  ok(applyAction(s, 'p0', { type: 'play', cardId: w.id }));
  assert.deepEqual(s.players[0].inPlay.map(c => c.kind).sort(), ['mustang', 'winchester']);
});

test('Limite de mão = vida inicial do personagem (não a vida atual)', () => {
  const t = table([{ role: 'sheriff', hp: 2, hand: [C('bang'), C('bang'), C('missed'), C('beer')] }, { role: 'outlaw' }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(t, 'p0', { type: 'endTurn' }));
  assert.equal(t.turn.playerId, 'p1', 'ferido com 4 cartas e vida inicial 5: não descarta');
  const s = table([{ role: 'sheriff', hp: 2, hand: Array.from({ length: 7 }, () => C('bang')) }, { role: 'outlaw' }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'endTurn' }));
  assert.equal(s.pending?.kind, 'discardExcess');
  no(applyAction(s, 'p0', { type: 'discard', cardIds: [s.players[0].hand[0].id] }));
  ok(applyAction(s, 'p0', { type: 'discard', cardIds: s.players[0].hand.slice(0, 2).map(c => c.id) }));
  assert.equal(s.turn.playerId, 'p1');
});

test('Belle Starling usa Errou! como BANG! e vice-versa', () => {
  const m = C('missed'), b = C('bang');
  const s = table([{ role: 'sheriff', char: 'belle', hand: [m] }, { role: 'outlaw', char: 'belle', hand: [b] }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: m.id, targetId: 'p1' }));
  ok(applyAction(s, 'p1', { type: 'respond', cardIds: [b.id] }));
  assert.equal(s.players[1].hp, 4);
});

test('Buzzard Pete fica com as cartas do eliminado', () => {
  const b = C('bang');
  const s = table([{ role: 'sheriff', hand: [b] }, { role: 'outlaw', hp: 1, hand: [C('missed', 'hearts')], inPlay: [C('barrel')] }, { role: 'deputy', char: 'buzzard' }, { role: 'renegade' }], [C('bang', 'spades', 3)]);
  s.players[1].hand = [C('panic')];
  ok(applyAction(s, 'p0', { type: 'play', cardId: b.id, targetId: 'p1' }));
  ok(applyAction(s, 'p1', { type: 'respond', cardIds: [] }));
  assert.equal(s.players[1].alive, false);
  assert.equal(s.players[2].hand.length, 2);
});

test('Barnaby Coles compra ao ser ferido; El Forastero rouba do atacante', () => {
  const b = C('bang');
  const s = table([{ role: 'sheriff', hand: [b, C('beer')] }, { role: 'outlaw', char: 'forastero' }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: b.id, targetId: 'p1' }));
  ok(applyAction(s, 'p1', { type: 'respond', cardIds: [] }));
  assert.equal(s.players[1].hand.length, 1);
  assert.equal(s.players[0].hand.length, 0);
  const b2 = C('bang');
  const t = table([{ role: 'sheriff', hand: [b2] }, { role: 'outlaw', char: 'barnaby' }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(t, 'p0', { type: 'play', cardId: b2.id, targetId: 'p1' }));
  ok(applyAction(t, 'p1', { type: 'respond', cardIds: [] }));
  assert.equal(t.players[1].hand.length, 1);
});

test('Kip Callahan escolhe 2 de 3; Diego pega do descarte; Jed pega da mão alheia', () => {
  const s = table([{ role: 'sheriff' }, { role: 'outlaw', char: 'kip' }, { role: 'outlaw', char: 'diego' }, { role: 'renegade', char: 'jed' }]);
  s.players[0].hand = [];
  ok(applyAction(s, 'p0', { type: 'endTurn' }));
  assert.equal(s.pending?.kind, 'kitChoose');
  const v = buildView(s, 'p0');
  assert.equal((v.pending as { cards?: Card[] }).cards, undefined, 'outros não veem as 3 cartas');
  const cards = (s.pending as { cards: Card[] }).cards;
  ok(applyAction(s, 'p1', { type: 'choose', choice: [cards[0].id, cards[2].id] }));
  assert.equal(s.players[1].hand.length, 2);
  s.players[1].hand = [];
  s.discard.push(C('beer'));
  ok(applyAction(s, 'p1', { type: 'endTurn' }));
  ok(applyAction(s, 'p2', { type: 'choose', choice: 'discard' }));
  assert.ok(s.players[2].hand.some(c => c.kind === 'beer'));
  s.players[2].hand = [];
  s.players[0].hand = [C('missed')];
  ok(applyAction(s, 'p2', { type: 'endTurn' }));
  ok(applyAction(s, 'p3', { type: 'choose', choice: 'p0' }));
  assert.ok(s.players[3].hand.some(c => c.kind === 'missed'));
  assert.equal(s.players[0].hand.length, 0);
});

test('A visão de um jogador não contém papéis nem mãos alheias', () => {
  const s = table([{ role: 'sheriff', hand: [C('bang')] }, { role: 'outlaw', hand: [C('beer')] }, { role: 'renegade' }, { role: 'outlaw' }]);
  const v = buildView(s, 'p1');
  assert.equal(v.players[2].role, null);
  assert.equal(v.players[0].role, 'sheriff');
  assert.equal(v.players[1].role, 'outlaw');
  assert.equal(v.me?.hand.length, 1);
  assert.ok(!JSON.stringify(v).includes(s.players[0].hand[0].id));
  assert.ok(!('deck' in v));
});

test('Turno pula jogadores mortos', () => {
  const b = C('bang');
  const s = table([{ role: 'sheriff', hand: [b] }, { role: 'outlaw', hp: 1 }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: b.id, targetId: 'p1' }));
  ok(applyAction(s, 'p1', { type: 'respond', cardIds: [] }));
  s.players[0].hand = [];
  ok(applyAction(s, 'p0', { type: 'endTurn' }));
  assert.equal(s.turn.playerId, 'p2');
});

test('Xerife escolhido pelo anfitrião e Xerife secreto', () => {
  const players = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id, name: id.toUpperCase() }));
  for (let i = 0; i < 20; i++) {
    const g = createGame(players, { sheriffId: 'c' });
    assert.equal(g.players.find(p => p.id === 'c')!.role, 'sheriff');
  }
  const h = createGame(players, { sheriffId: 'c', revealSheriff: false });
  const sh = h.players.find(p => p.id === 'c')!;
  assert.equal(sh.maxHp, CHARACTER_BY_ID[sh.character].hp, 'sem vida extra quando secreto');
  for (const p of h.players) {
    const v = buildView(h, p.id);
    const seen = v.players.find(x => x.id === 'c')!.role;
    assert.equal(seen, p.id === 'c' ? 'sheriff' : null, 'só o próprio Xerife sabe');
  }
  // Prisão pode mirar o Xerife secreto
  const j = C('jail');
  const t = table([{ role: 'outlaw', hand: [j] }, { role: 'sheriff' }, { role: 'outlaw' }, { role: 'renegade' }]);
  t.options.revealSheriff = false;
  ok(applyAction(t, 'p0', { type: 'play', cardId: j.id, targetId: 'p1' }));
});

test('Cat Balou tira da mão ao acaso; só com mão vazia escolhe carta em jogo', () => {
  const cb = C('catbalou'), h = C('beer');
  const s = table([{ role: 'sheriff', hand: [cb] }, { role: 'outlaw', hand: [h], inPlay: [C('barrel')] }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: cb.id, targetId: 'p1', targetCard: s.players[1].inPlay[0].id }));
  assert.equal(s.players[1].hand.length, 0, 'saiu da mão, mesmo pedindo a carta em jogo');
  assert.equal(s.players[1].inPlay.length, 1);
  const v = buildView(s, 'p2');
  assert.equal(v.log[v.log.length - 1].fx?.shown?.kind, 'beer', 'todos veem a carta descartada');
});

test('Pânico: só ladrão e vítima veem a carta roubada da mão', () => {
  const pa = C('panic'), x = C('missed');
  const s = table([{ role: 'sheriff', hand: [pa] }, { role: 'outlaw', hand: [x] }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: pa.id, targetId: 'p1', targetCard: 'hand' }));
  const fx = (id: string) => { const v = buildView(s, id); return v.log[v.log.length - 1].fx; };
  assert.equal(fx('p0')?.shown?.kind, 'missed');
  assert.equal(fx('p1')?.shown?.kind, 'missed');
  assert.equal(fx('p2')?.shown, undefined);
});

test('Pânico tira da mão ao acaso, mesmo pedindo carta em jogo', () => {
  const pa = C('panic'), h = C('beer');
  const s = table([{ role: 'sheriff', hand: [pa] }, { role: 'outlaw', hand: [h], inPlay: [C('mustang')] }, { role: 'outlaw' }, { role: 'renegade' }]);
  s.players[0].inPlay.push(C('scope'));
  ok(applyAction(s, 'p0', { type: 'play', cardId: pa.id, targetId: 'p1', targetCard: s.players[1].inPlay[0].id }));
  assert.equal(s.players[1].hand.length, 0);
  assert.equal(s.players[1].inPlay.length, 1);
  assert.equal(s.players[0].hand[0].kind, 'beer');
});

test('Partidas seguidas: ninguém repete o papel anterior nem personagem do dia', () => {
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (const size of [4, 5, 6, 7, 8]) {
    const keys = Array.from({ length: size }, (_, i) => 'j' + i);
    const hist: History = {};
    for (let game = 0; game < 8; game++) {
      const a = assignRolesAndChars(keys, hist, rnd);
      const roleList = Object.values(a.roles).sort();
      assert.deepEqual(roleList, [...(ROLE_DISTRIBUTION_FOR(size))].sort(), 'distribuição oficial mantida');
      assert.equal(new Set(Object.values(a.chars)).size, size, 'personagens distintos na mesa');
      for (const k of keys) {
        const h = (hist[k] ??= { roles: [], chars: [] });
        if (h.roles.length) assert.notEqual(a.roles[k], h.roles[h.roles.length - 1], `${size}j partida ${game}: ${k} repetiu papel`);
        if (h.chars.length < 16) assert.ok(!h.chars.includes(a.chars[k]), `${k} repetiu personagem`);
        h.roles.push(a.roles[k]); h.chars.push(a.chars[k]);
      }
    }
  }
  // Xerife escolhido pelo anfitrião é respeitado mesmo que repita
  const hist: History = { a: { roles: ['sheriff'], chars: [] } };
  const r = assignRolesAndChars(['a', 'b', 'c', 'd'], hist, rnd, 'a');
  assert.equal(r.roles.a, 'sheriff');
});

test('Quantidade de Renegados escolhida pelo anfitrião', () => {
  const count = (l: Role[], r: Role) => l.filter(x => x === r).length;
  for (let size = 4; size <= 8; size++) {
    assert.deepEqual(roleDistribution(size, null).sort(), [...ROLE_DISTRIBUTION[size]].sort(), 'padrão = tabela');
    for (const k of [0, 1, 2]) {
      const l = roleDistribution(size, k);
      assert.equal(l.length, size);
      assert.equal(count(l, 'sheriff'), 1);
      assert.equal(count(l, 'renegade'), k);
      assert.ok(count(l, 'outlaw') >= 1, 'sempre há Fora da Lei');
    }
  }
  assert.deepEqual([count(roleDistribution(8, 2), 'deputy'), count(roleDistribution(8, 2), 'outlaw')], [2, 3]);
  const g = createGame(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(id => ({ id, name: id })), { renegades: 2 });
  assert.equal(g.players.filter(p => p.role === 'renegade').length, 2);
});

test('Divisão personalizada de papéis', () => {
  assert.equal(customRolesProblem({ deputy: 2, renegade: 1, outlaw: 3 }, 7), null);
  assert.match(customRolesProblem({ deputy: 2, renegade: 1, outlaw: 2 }, 7)!, /Faltam 1/);
  assert.match(customRolesProblem({ deputy: 3, renegade: 1, outlaw: 3 }, 7)!, /Sobram 1/);
  assert.match(customRolesProblem({ deputy: 5, renegade: 1, outlaw: 0 }, 7)!, /Fora da Lei/);
  const pool = rolesFromCounts({ deputy: 3, renegade: 0, outlaw: 3 });
  const g = createGame(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id => ({ id, name: id })), { pool });
  const c = (r: Role) => g.players.filter(p => p.role === r).length;
  assert.deepEqual([c('sheriff'), c('deputy'), c('renegade'), c('outlaw')], [1, 3, 0, 3]);
  let seed = 3; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const a = assignRolesAndChars(['a', 'b', 'c', 'd', 'e', 'f', 'g'], {}, rnd, null, null, pool);
  assert.equal(Object.values(a.roles).filter(r => r === 'deputy').length, 3);
});

test('Dinamite já conferida continua no jogo quando o dono morre', () => {
  const b = C('bang');
  const s = table([{ role: 'sheriff', hand: [b] }, { role: 'outlaw', hp: 1, inPlay: [C('dynamite'), C('barrel')] }, { role: 'outlaw' }, { role: 'renegade' }]);
  s.dynamiteChecked = true;
  ok(applyAction(s, 'p0', { type: 'play', cardId: b.id, targetId: 'p1' }));
  ok(applyAction(s, 'p1', { type: 'respond', cardIds: [] }));
  assert.equal(s.players[1].alive, false);
  assert.ok(s.players[2].inPlay.some(c => c.kind === 'dynamite'), 'passou para o próximo vivo');
  assert.ok(!s.discard.some(c => c.kind === 'dynamite'));
  assert.ok(s.discard.some(c => c.kind === 'barrel'), 'o resto vai para o descarte');
  // e ela segue funcionando no turno do novo dono
  s.players[0].hand = [];
  ok(applyAction(s, 'p0', { type: 'endTurn' }));
  assert.deepEqual(s.pending, { kind: 'turnCheck', playerId: 'p2', check: 'dynamite' });
});

test('Trocar de arma depois de atirar não libera outro BANG!', () => {
  const b1 = C('bang'), b2 = C('bang'), v = C('volcanic'), w = C('winchester');
  const s = table([{ role: 'sheriff', hand: [b1, v, b2, w], inPlay: [C('schofield')] }, { role: 'outlaw' }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: b1.id, targetId: 'p1' }));
  ok(applyAction(s, 'p1', { type: 'respond', cardIds: [] }));
  ok(applyAction(s, 'p0', { type: 'play', cardId: v.id }));
  assert.equal(getPlayOptions(s, 'p0')[b2.id].playable, false, 'Volcanic depois do tiro não libera');
  ok(applyAction(s, 'p0', { type: 'play', cardId: w.id }));
  no(applyAction(s, 'p0', { type: 'play', cardId: b2.id, targetId: 'p1' }));
  // Volcanic equipada ANTES do primeiro tiro continua ilimitada
  const c1 = C('bang'), c2 = C('bang'), v2 = C('volcanic');
  const t = table([{ role: 'sheriff', hand: [v2, c1, c2] }, { role: 'outlaw' }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(t, 'p0', { type: 'play', cardId: v2.id }));
  ok(applyAction(t, 'p0', { type: 'play', cardId: c1.id, targetId: 'p1' }));
  ok(applyAction(t, 'p1', { type: 'respond', cardIds: [] }));
  ok(applyAction(t, 'p0', { type: 'play', cardId: c2.id, targetId: 'p1' }));
});

test('Dinamite ainda não conferida sai do jogo com o dono', () => {
  const b = C('bang'), d = C('dynamite');
  const s = table([{ role: 'sheriff', hand: [b] }, { role: 'outlaw', hp: 1, hand: [d] }, { role: 'outlaw' }, { role: 'renegade' }]);
  // p1 equipa a Dinamite no turno dele e morre antes de conferir
  s.turn = { playerId: 'p1', phase: 'play', number: 2, bangsPlayed: 0 };
  ok(applyAction(s, 'p1', { type: 'play', cardId: d.id }));
  s.turn = { playerId: 'p0', phase: 'play', number: 3, bangsPlayed: 0 };
  ok(applyAction(s, 'p0', { type: 'play', cardId: b.id, targetId: 'p1' }));
  ok(applyAction(s, 'p1', { type: 'respond', cardIds: [] }));
  assert.equal(s.players[1].alive, false);
  assert.ok(!s.players.some(p => p.inPlay.some(c => c.kind === 'dynamite')), 'ninguém ficou com ela');
  assert.ok(s.discard.some(c => c.kind === 'dynamite'));
});

test('Ferradura: 2 cartas, uma de cada vez, só na Prisão e na Dinamite', () => {
  const j = C('jail');
  const s = table([{ role: 'sheriff', hand: [j] }, { role: 'outlaw', char: 'lou' }, { role: 'outlaw' }, { role: 'renegade' }]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: j.id, targetId: 'p1' }));
  s.players[0].hand = [];
  ok(applyAction(s, 'p0', { type: 'endTurn' }));
  s.deck.push(C('beer', 'hearts', 3), C('bang', 'spades', 4)); // 1ª = 4♠ (falha), 2ª = 3♥ (escapa)
  ok(applyAction(s, 'p1', { type: 'choose', choice: 'draw' }));
  const checks = s.log.filter(e => e.fx?.type === 'check');
  assert.deepEqual(checks.map(e => [e.fx!.step, e.fx!.success]), [[1, false], [2, true]]);
  assert.equal(checks[1].fx!.overall, true);
  assert.equal(s.turn.playerId, 'p1', 'escapou e joga o turno');
  // Barril: Lucky Lou pesca só 1 carta
  const b = C('bang');
  const t = table([{ role: 'sheriff', hand: [b] }, { role: 'outlaw', char: 'lou', inPlay: [C('barrel')] }, { role: 'outlaw' }, { role: 'renegade' }],
    [C('bang', 'spades', 4), C('beer', 'hearts', 3)]);
  ok(applyAction(t, 'p0', { type: 'play', cardId: b.id, targetId: 'p1' }));
  ok(applyAction(t, 'p1', { type: 'barrel' }));
  assert.equal(t.pending?.kind, 'respondBang', 'só virou o 4♠ e falhou');
});

test('Barril duplo (Gaston + carta): duas chances, cada uma mostrada', () => {
  const b = C('bang');
  const s = table([{ role: 'sheriff', hand: [b] }, { role: 'outlaw', char: 'gaston', inPlay: [C('barrel')] }, { role: 'outlaw' }, { role: 'renegade' }],
    [C('bang', 'spades', 4), C('beer', 'hearts', 3)]);
  ok(applyAction(s, 'p0', { type: 'play', cardId: b.id, targetId: 'p1' }));
  ok(applyAction(s, 'p1', { type: 'barrel' }));
  ok(applyAction(s, 'p1', { type: 'barrel' }));
  const checks = s.log.filter(e => e.fx?.type === 'check');
  assert.deepEqual(checks.map(e => [e.fx!.step, e.fx!.steps, e.fx!.success]), [[1, 2, false], [2, 2, true]]);
  assert.equal(s.pending, null);
  assert.equal(s.players[1].hp, 4);
});

console.log(`✔ ${n} testes de regras passaram`);
