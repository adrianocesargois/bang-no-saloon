// Catálogo de cartas (jogo base, 80 cartas).
export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
export type CardKind =
  | 'bang' | 'missed' | 'beer' | 'saloon' | 'gatling' | 'indians' | 'duel'
  | 'panic' | 'catbalou' | 'stagecoach' | 'wellsfargo' | 'generalstore'
  | 'jail' | 'dynamite' | 'barrel' | 'scope' | 'mustang'
  | 'volcanic' | 'schofield' | 'remington' | 'carabine' | 'winchester';

export type CardColor = 'brown' | 'blue' | 'weapon';

export interface Card {
  id: string;
  kind: CardKind;
  suit: Suit;
  rank: number; // 2..14 (11=J, 12=Q, 13=K, 14=A)
}

export interface CardInfo {
  kind: CardKind;
  name: string;      // nome em português
  enName: string;    // nome original
  color: CardColor;
  range?: number;    // armas
  short: string;     // texto curto para a carta
  description: string;
}

export const CARD_INFO: Record<CardKind, CardInfo> = {
  bang: { kind: 'bang', name: 'BANG!', enName: 'Bang!', color: 'brown', short: 'Tira 1 vida de um jogador ao alcance.', description: 'Atire em um jogador dentro do alcance da sua arma. Ele perde 1 vida, a menos que jogue um Errou!. Apenas um BANG! por turno.' },
  missed: { kind: 'missed', name: 'Errou!', enName: 'Missed!', color: 'brown', short: 'Anula um BANG! ou tiro da Gatling.', description: 'Jogue quando for alvo de um BANG! ou da Gatling para anular o tiro. Só pode ser usada como resposta.' },
  beer: { kind: 'beer', name: 'Cerveja', enName: 'Beer', color: 'brown', short: 'Recupera 1 vida.', description: 'Recupere 1 vida (até o máximo). Sem efeito quando restam só 2 jogadores. Usada automaticamente para salvar você ao perder a última vida.' },
  saloon: { kind: 'saloon', name: 'Saloon', enName: 'Saloon', color: 'brown', short: 'Todos recuperam 1 vida.', description: 'Todos os jogadores vivos recuperam 1 vida.' },
  gatling: { kind: 'gatling', name: 'Gatling', enName: 'Gatling', color: 'brown', short: 'BANG! em todos os outros.', description: 'Cada um dos outros jogadores precisa jogar um Errou! ou perde 1 vida. Não conta como BANG!.' },
  indians: { kind: 'indians', name: 'Índios!', enName: 'Indians!', color: 'brown', short: 'Todos descartam BANG! ou perdem 1 vida.', description: 'Cada um dos outros jogadores descarta um BANG! ou perde 1 vida. Barril não protege.' },
  duel: { kind: 'duel', name: 'Duelo', enName: 'Duel', color: 'brown', short: 'Descartem BANG! alternadamente.', description: 'Desafie qualquer jogador. Começando por ele, cada um descarta um BANG! alternadamente. Quem não descartar perde 1 vida.' },
  panic: { kind: 'panic', name: 'Pânico!', enName: 'Panic!', color: 'brown', short: 'Roube 1 carta da mão, a distância 1.', description: 'Escolha um jogador a distância 1: você pega uma carta da mão dele, ao acaso. Só se a mão dele estiver vazia você escolhe uma das cartas que ele tem em jogo.' },
  catbalou: { kind: 'catbalou', name: 'Cat Balou', enName: 'Cat Balou', color: 'brown', short: 'Alguém descarta 1 carta da mão, ao acaso.', description: 'Escolha qualquer jogador: ele descarta uma carta da mão, ao acaso. Só se a mão dele estiver vazia você escolhe uma das cartas que ele tem em jogo.' },
  stagecoach: { kind: 'stagecoach', name: 'Diligência', enName: 'Stagecoach', color: 'brown', short: 'Pesque 2 cartas.', description: 'Pesque 2 cartas do baralho.' },
  wellsfargo: { kind: 'wellsfargo', name: 'Wells Fargo', enName: 'Wells Fargo', color: 'brown', short: 'Pesque 3 cartas.', description: 'Pesque 3 cartas do baralho.' },
  generalstore: { kind: 'generalstore', name: 'Armazém', enName: 'General Store', color: 'brown', short: 'Cada um escolhe 1 carta revelada.', description: 'Revele uma carta por jogador vivo. Começando por você, cada um escolhe uma.' },
  jail: { kind: 'jail', name: 'Prisão', enName: 'Jail', color: 'blue', short: 'Prende um jogador (exceto Xerife).', description: 'Coloque na frente de outro jogador (não o Xerife). No turno dele, ele pesca uma carta: com Copas escapa; caso contrário perde o turno.' },
  dynamite: { kind: 'dynamite', name: 'Dinamite', enName: 'Dynamite', color: 'blue', short: 'Explode com ♠ 2-9: 3 de dano.', description: 'Coloque na sua frente. No início do turno, pesque uma carta: de 2 a 9 de Espadas ela explode (3 de dano); senão passa ao próximo jogador. Se o dono morrer depois de ela já ter sido conferida, ela passa adiante; antes disso, sai do jogo com ele.' },
  barrel: { kind: 'barrel', name: 'Barril', enName: 'Barrel', color: 'blue', short: 'Pesque Copas e desvie do tiro.', description: 'Toda vez que for alvo de BANG! ou da Gatling, pesque uma carta: com Copas, você desvia (conta como um Errou!).' },
  scope: { kind: 'scope', name: 'Luneta', enName: 'Scope', color: 'blue', short: 'Você vê os outros a -1.', description: 'Você vê todos os outros jogadores a uma distância 1 menor.' },
  mustang: { kind: 'mustang', name: 'Mustang', enName: 'Mustang', color: 'blue', short: 'Os outros veem você a +1.', description: 'Os outros jogadores veem você a uma distância 1 maior.' },
  volcanic: { kind: 'volcanic', name: 'Volcanic', enName: 'Volcanic', color: 'weapon', range: 1, short: 'Alcance 1. BANG! ilimitado.', description: 'Arma de alcance 1. Você pode jogar quantos BANG! quiser no seu turno, desde que já esteja com ela antes do primeiro tiro. Trocar de arma depois de atirar não libera outro BANG!.' },
  schofield: { kind: 'schofield', name: 'Schofield', enName: 'Schofield', color: 'weapon', range: 2, short: 'Alcance 2.', description: 'Arma de alcance 2.' },
  remington: { kind: 'remington', name: 'Remington', enName: 'Remington', color: 'weapon', range: 3, short: 'Alcance 3.', description: 'Arma de alcance 3.' },
  carabine: { kind: 'carabine', name: 'Rev. Carabine', enName: 'Rev. Carabine', color: 'weapon', range: 4, short: 'Alcance 4.', description: 'Arma de alcance 4.' },
  winchester: { kind: 'winchester', name: 'Winchester', enName: 'Winchester', color: 'weapon', range: 5, short: 'Alcance 5.', description: 'Arma de alcance 5.' },
};

type S = 'H' | 'D' | 'C' | 'S';
const SUIT: Record<S, Suit> = { H: 'hearts', D: 'diamonds', C: 'clubs', S: 'spades' };
const R: Record<string, number> = { J: 11, Q: 12, K: 13, A: 14 };
function rk(x: string): number { return R[x] ?? Number(x); }

// Composição do baralho: [tipo, lista de "rank+naipe"]
const DECK_SPEC: [CardKind, string[]][] = [
  ['bang', ['AS', ...['2','3','4','5','6','7','8','9','10','J','Q','K','A'].map(r => r + 'D'), ...['2','3','4','5','6','7','8','9'].map(r => r + 'C'), 'QH', 'KH', 'AH']],
  ['missed', ['10C', 'JC', 'QC', 'KC', 'AC', '2S', '3S', '4S', '5S', '6S', '7S', '8S']],
  ['beer', ['6H', '7H', '8H', '9H', '10H', 'JH']],
  ['saloon', ['5H']],
  ['gatling', ['10H']],
  ['indians', ['KD', 'AD']],
  ['duel', ['QD', 'JS', '8C']],
  ['panic', ['JH', 'QH', 'AH', '8D']],
  ['catbalou', ['KH', '9D', '10D', 'JD']],
  ['stagecoach', ['9S', '9S']],
  ['wellsfargo', ['3H']],
  ['generalstore', ['9C', 'QS']],
  ['jail', ['JS', '10S', '4H']],
  ['dynamite', ['2H']],
  ['barrel', ['QS', 'KS']],
  ['scope', ['AS']],
  ['mustang', ['8H', '9H']],
  ['volcanic', ['10S', '10C']],
  ['schofield', ['JC', 'QC', 'KS']],
  ['remington', ['KC']],
  ['carabine', ['AC']],
  ['winchester', ['8S']],
];

export function buildDeck(makeId: () => string): Card[] {
  const cards: Card[] = [];
  for (const [kind, list] of DECK_SPEC) {
    for (const code of list) {
      const s = code.slice(-1) as S;
      cards.push({ id: makeId(), kind, suit: SUIT[s], rank: rk(code.slice(0, -1)) });
    }
  }
  return cards;
}

export const isWeapon = (k: CardKind) => CARD_INFO[k].color === 'weapon';
export const isBlue = (k: CardKind) => CARD_INFO[k].color !== 'brown';

export function rankLabel(rank: number): string {
  return ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' } as Record<number, string>)[rank] ?? String(rank);
}
export const SUIT_SYMBOL: Record<Suit, string> = { hearts: '♥', diamonds: '♦', clubs: '♣', spades: '♠' };
