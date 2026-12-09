// Textos e regras de seleção das decisões pendentes (somente apresentação; o servidor valida).
import type { Card } from '@shared/cards';
import { CHARACTER_BY_ID } from '@shared/characters';
import type { GameView, PendingView } from '@shared/protocol';

export const nameOf = (v: GameView, id?: string) => v.players.find(p => p.id === id)?.name ?? '?';

export function isCalamity(v: GameView) {
  const me = v.players.find(p => p.id === v.me?.id);
  return !!me && CHARACTER_BY_ID[me.character].ability === 'calamity';
}
export function eligible(v: GameView, pend: PendingView, c: Card): boolean {
  const cal = isCalamity(v);
  if (pend.kind === 'respondBang') return c.kind === 'missed' || (cal && c.kind === 'bang');
  if (pend.kind === 'respondIndians' || pend.kind === 'respondDuel') return c.kind === 'bang' || (cal && c.kind === 'missed');
  if (pend.kind === 'discardExcess') return true;
  return false;
}
export function needCount(pend: PendingView): number {
  if (pend.kind === 'respondBang') return pend.needed;
  if (pend.kind === 'respondIndians' || pend.kind === 'respondDuel') return 1;
  if (pend.kind === 'discardExcess') return pend.count;
  return 0;
}

/** Frase para quem está ESPERANDO outro jogador decidir. */
export function waitingText(v: GameView, pend: PendingView): string {
  const who = nameOf(v, pend.playerId);
  switch (pend.kind) {
    case 'respondBang': return pend.source === 'gatling' ? `${who} está se defendendo da Gatling de ${nameOf(v, pend.attackerId)}…` : `${who} está respondendo ao BANG! de ${nameOf(v, pend.attackerId)}…`;
    case 'respondIndians': return `${who} está enfrentando os Índios…`;
    case 'respondDuel': return `${who} precisa responder no Duelo contra ${nameOf(v, pend.opponentId)}…`;
    case 'turnCheck': return pend.check === 'dynamite' ? `${who} vai pescar para a Dinamite…` : `${who} está preso e vai pescar para tentar escapar…`;
    case 'drawPhase': return `${who} vai pescar as cartas do turno…`;
    case 'storePick': return `${who} está escolhendo uma carta do Armazém…`;
    case 'kitChoose': return `${who} está peneirando as cartas do topo…`;
    case 'jesseChoose': case 'pedroChoose': return `${who} está decidindo de onde pescar…`;
    case 'discardExcess': return `${who} está descartando o excesso de cartas…`;
  }
}

/** Título e explicação para quem precisa decidir. */
export function promptText(v: GameView, pend: PendingView): { title: string; body: string } {
  const cal = isCalamity(v);
  switch (pend.kind) {
    case 'respondBang': {
      const from = nameOf(v, pend.attackerId);
      const need = pend.needed > 1 ? `${pend.needed} Errou!` : 'um Errou!';
      return {
        title: pend.source === 'gatling' ? `Gatling de ${from}!` : `${from} atirou em você!`,
        body: pend.barrelsLeft > 0
          ? `Pesque pelo Barril (com Copas você desvia${(pend.barrelsTotal ?? 1) > 1 ? `; você tem ${pend.barrelsLeft} chance${pend.barrelsLeft > 1 ? 's' : ''}` : ''}), jogue ${need}${cal ? ' (ou BANG!)' : ''} ou leve o tiro.`
          : `Jogue ${need}${cal ? ' (ou BANG!)' : ''} para escapar, ou leve o tiro e perca 1 vida.`,
      };
    }
    case 'respondIndians': return { title: 'Índios!', body: `Descarte um BANG!${cal ? ' (ou Errou!)' : ''} ou perca 1 vida.` };
    case 'respondDuel': return { title: `Duelo contra ${nameOf(v, pend.opponentId)}`, body: `Descarte um BANG!${cal ? ' (ou Errou!)' : ''} para continuar o duelo, ou desista e perca 1 vida.` };
    case 'turnCheck': return pend.check === 'dynamite'
      ? { title: 'Dinamite acesa!', body: 'Pesque uma carta: de 2 a 9 de Espadas ela explode (3 de dano). Senão, passa para o próximo jogador.' }
      : { title: 'Você está preso!', body: 'Pesque uma carta: com Copas você escapa e joga o turno. Senão, perde a vez.' };
    case 'drawPhase': return { title: 'Sua vez!', body: 'Pesque suas cartas do baralho para começar o turno.' };
    case 'storePick': return { title: 'Armazém', body: 'Toque na carta que quer pegar no painel do Armazém.' };
    case 'kitChoose': return { title: 'Peneira', body: 'Escolha 2 cartas para ficar. A outra volta para o topo do baralho.' };
    case 'jesseChoose': return { title: 'Dedos Leves', body: 'Pegue a 1ª carta da mão de alguém (ao acaso) ou pesque normalmente do baralho.' };
    case 'pedroChoose': return { title: 'Segunda Mão', body: 'Pegue a 1ª carta do topo do descarte ou pesque normalmente do baralho.' };
    case 'discardExcess': return { title: 'Mão cheia demais', body: `Você só pode terminar o turno com tantas cartas quanto sua vida inicial. Descarte ${pend.count}.` };
  }
}
