// Personagens originais. As habilidades seguem as 16 do jogo base.
export type Ability =
  | 'drawOnDamage'      // compra 1 carta por vida perdida
  | 'blackjack'         // revela a 2ª carta comprada; se for vermelha compra mais 1
  | 'calamity'          // BANG! e Errou! são intercambiáveis
  | 'gringo'            // rouba 1 carta da mão de quem o feriu, por vida perdida
  | 'jesse'             // pode comprar a 1ª carta da mão de outro jogador
  | 'virtualBarrel'     // Barril permanente
  | 'kit'               // olha 3 cartas e fica com 2
  | 'lucky'             // nos "saques", vira 2 e escolhe a melhor
  | 'virtualMustang'    // Mustang permanente
  | 'pedro'             // pode comprar a 1ª carta do topo do descarte
  | 'virtualScope'      // Luneta permanente
  | 'sid'               // descarta 2 cartas para recuperar 1 vida
  | 'slab'              // seus BANG! exigem 2 Errou!
  | 'suzy'              // com a mão vazia, compra 1 carta
  | 'vulture'           // fica com as cartas de quem for eliminado
  | 'willy';            // BANG! ilimitado

export interface CharacterInfo {
  id: string;
  name: string;
  title: string;
  hp: number;
  ability: Ability;
  abilityName: string;
  description: string;
}

export const CHARACTERS: CharacterInfo[] = [
  { id: 'barnaby', name: 'Barnaby Coles', title: 'O Couro Duro', hp: 4, ability: 'drawOnDamage', abilityName: 'Couro Duro', description: 'Cada vez que perde 1 vida, compra 1 carta do baralho.' },
  { id: 'ace', name: 'Ace Malone', title: 'O Jogador de Cartas', hp: 4, ability: 'blackjack', abilityName: 'Carta Marcada', description: 'Na fase de compra, revela a 2ª carta: se for Copas ou Ouros, compra mais 1.' },
  { id: 'belle', name: 'Belle Starling', title: 'A Mão Ligeira', hp: 4, ability: 'calamity', abilityName: 'Tanto Faz', description: 'Pode usar BANG! como Errou! e Errou! como BANG!.' },
  { id: 'forastero', name: 'El Forastero', title: 'O Estrangeiro', hp: 3, ability: 'gringo', abilityName: 'Olho por Olho', description: 'Cada vez que perde 1 vida por carta de outro jogador, pega 1 carta ao acaso da mão dele.' },
  { id: 'jed', name: 'Jed Hawkins', title: 'O Batedor de Carteiras', hp: 4, ability: 'jesse', abilityName: 'Dedos Leves', description: 'Na fase de compra, pode pegar a 1ª carta ao acaso da mão de outro jogador.' },
  { id: 'gaston', name: 'Gaston Moreau', title: 'O Esquivo', hp: 4, ability: 'virtualBarrel', abilityName: 'Barril Embutido', description: 'Conta sempre como se tivesse um Barril em jogo.' },
  { id: 'kip', name: 'Kip Callahan', title: 'O Garimpeiro', hp: 4, ability: 'kit', abilityName: 'Peneira', description: 'Na fase de compra, olha as 3 cartas do topo, fica com 2 e devolve 1.' },
  { id: 'lou', name: 'Lucky Lou', title: 'O Sortudo', hp: 4, ability: 'lucky', abilityName: 'Ferradura', description: 'Na Prisão e na Dinamite, pesca 2 cartas, uma de cada vez, e fica com o melhor resultado. No Barril, pesca normalmente.' },
  { id: 'silas', name: 'Silas Crowe', title: 'O Fugitivo', hp: 3, ability: 'virtualMustang', abilityName: 'Sempre a Cavalo', description: 'Os outros jogadores o veem a uma distância 1 maior.' },
  { id: 'diego', name: 'Diego Montoya', title: 'O Caçador de Restos', hp: 4, ability: 'pedro', abilityName: 'Segunda Mão', description: 'Na fase de compra, pode pegar a 1ª carta do topo do descarte.' },
  { id: 'hattie', name: 'Hawkeye Hattie', title: 'A Atiradora', hp: 4, ability: 'virtualScope', abilityName: 'Olho de Águia', description: 'Vê todos os outros jogadores a uma distância 1 menor.' },
  { id: 'mercer', name: 'Doc Mercer', title: 'O Curandeiro', hp: 4, ability: 'sid', abilityName: 'Elixir', description: 'A qualquer momento do seu turno, descarta 2 cartas para recuperar 1 vida. Também o salva da morte se tiver cartas.' },
  { id: 'cutter', name: 'Cutter Graves', title: 'O Matador', hp: 4, ability: 'slab', abilityName: 'Bala Dupla', description: 'Seus BANG! precisam de 2 Errou! para serem anulados.' },
  { id: 'dolly', name: 'Dolly Fairweather', title: 'A Dama do Saloon', hp: 4, ability: 'suzy', abilityName: 'Mão Cheia', description: 'Sempre que fica sem cartas na mão, compra 1 carta.' },
  { id: 'buzzard', name: 'Buzzard Pete', title: 'O Abutre', hp: 4, ability: 'vulture', abilityName: 'Carniça', description: 'Quando um jogador é eliminado, fica com todas as cartas dele.' },
  { id: 'rawlins', name: 'Kid Rawlins', title: 'O Gatilho Rápido', hp: 4, ability: 'willy', abilityName: 'Gatilho Solto', description: 'Pode jogar quantos BANG! quiser no seu turno.' },
];

export const CHARACTER_BY_ID: Record<string, CharacterInfo> = Object.fromEntries(CHARACTERS.map(c => [c.id, c]));
