// Sorteio de papéis e personagens que evita repetições entre partidas da mesma sala.
import { CHARACTERS } from '../characters';
import { roleDistribution, type Role } from '../roles';

export interface PlayerHistory { roles: Role[]; chars: string[] }
export type History = Record<string, PlayerHistory>;

const team = (r: Role) => (r === 'sheriff' || r === 'deputy' ? 'law' : r);

/**
 * Regras:
 *  - Ninguém repete o papel da partida anterior (se houver como evitar).
 *  - Preferência por papéis e equipes que a pessoa jogou menos vezes no dia.
 *  - Personagem que a pessoa já usou no dia não volta enquanto houver outros disponíveis.
 *  - O Xerife escolhido pelo anfitrião é sempre respeitado.
 */
export function assignRolesAndChars(
  keys: string[],                 // chave estável de cada jogador (ex.: apelido)
  history: History,
  rand: () => number,
  fixedSheriff?: string | null,   // chave do Xerife escolhido
  renegades?: number | null,      // quantidade de Renegados (null = padrão)
  pool?: Role[] | null,           // divisão personalizada completa (tem prioridade)
): { roles: Record<string, Role>; chars: Record<string, string> } {
  const n = keys.length;
  const rolePool = pool && pool.length === n ? pool : roleDistribution(n, renegades);
  const shuffled = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

  const cost = (k: string, r: Role) => {
    const h = history[k];
    if (!h || !h.roles.length) return 0;
    const last = h.roles[h.roles.length - 1];
    let c = 0;
    if (last === r) c += 1000;                                // regra principal
    if (team(last) === team(r)) c += 5;                       // mistura as equipes
    c += 10 * h.roles.filter(x => x === r).length;           // equilibra ao longo do dia
    c += 2 * h.roles.filter(x => team(x) === team(r)).length;
    return c;
  };

  // Busca exaustiva (no máximo 8 jogadores) com ordem embaralhada para desempatar ao acaso.
  const order = shuffled(keys);
  const counts = new Map<Role, number>();
  for (const r of rolePool) counts.set(r, (counts.get(r) ?? 0) + 1);
  const roleKinds = shuffled([...counts.keys()]);
  let best = Infinity;
  let bestPick: Role[] = [];
  const pick: Role[] = [];
  const walk = (i: number, acc: number) => {
    if (acc >= best) return;
    if (i === order.length) { best = acc; bestPick = [...pick]; return; }
    const k = order[i];
    for (const r of roleKinds) {
      const left = counts.get(r)!;
      if (!left) continue;
      if (fixedSheriff && ((k === fixedSheriff) !== (r === 'sheriff'))) continue;
      counts.set(r, left - 1);
      pick.push(r);
      walk(i + 1, acc + cost(k, r));
      pick.pop();
      counts.set(r, left);
    }
  };
  walk(0, 0);
  if (!bestPick.length) bestPick = order.map((_, i) => rolePool[i]); // segurança
  const roles: Record<string, Role> = {};
  order.forEach((k, i) => { roles[k] = bestPick[i]; });

  // Personagens: cada um recebe um que ainda não usou no dia (o menos usado, se já usou todos).
  const chars: Record<string, string> = {};
  const free = new Set(CHARACTERS.map(c => c.id));
  for (const k of shuffled(keys)) {
    const used = history[k]?.chars ?? [];
    const options = shuffled([...free]).sort((a, b) => used.filter(x => x === a).length - used.filter(x => x === b).length);
    chars[k] = options[0];
    free.delete(options[0]);
  }
  return { roles, chars };
}
