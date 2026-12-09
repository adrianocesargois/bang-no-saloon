export type Role = 'sheriff' | 'deputy' | 'outlaw' | 'renegade';

export const ROLE_INFO: Record<Role, { name: string; goal: string; color: string }> = {
  sheriff: { name: 'Xerife', goal: 'Elimine todos os Fora da Lei e o Renegado.', color: '#d4a017' },
  deputy: { name: 'Vice', goal: 'Proteja o Xerife. Vence com ele ao eliminar Fora da Lei e Renegado.', color: '#3b6ea5' },
  outlaw: { name: 'Fora da Lei', goal: 'Elimine o Xerife.', color: '#8b1e1e' },
  renegade: { name: 'Renegado', goal: 'Seja o último sobrevivente: elimine todos e deixe o Xerife por último.', color: '#3f7d3a' },
};

/** Distribuição oficial de papéis por número de jogadores. */
export const ROLE_DISTRIBUTION: Record<number, Role[]> = {
  4: ['sheriff', 'renegade', 'outlaw', 'outlaw'],
  5: ['sheriff', 'renegade', 'outlaw', 'outlaw', 'deputy'],
  6: ['sheriff', 'renegade', 'outlaw', 'outlaw', 'outlaw', 'deputy'],
  7: ['sheriff', 'renegade', 'outlaw', 'outlaw', 'outlaw', 'deputy', 'deputy'],
  // Regra da mesa: com 8, 3 Vices e 1 Renegado (no oficial seriam 2 Vices e 2 Renegados).
  8: ['sheriff', 'renegade', 'outlaw', 'outlaw', 'outlaw', 'deputy', 'deputy', 'deputy'],
};

/**
 * Distribuição de papéis com a quantidade de Renegados escolhida pelo anfitrião.
 * Parte da tabela padrão; cada Renegado a mais sai do grupo maior (Vices ou Fora da Lei),
 * cada Renegado a menos entra no grupo menor. Sempre fica pelo menos 1 Fora da Lei.
 */
export function roleDistribution(n: number, renegades?: number | null): Role[] {
  const base = ROLE_DISTRIBUTION[n] ?? ROLE_DISTRIBUTION[4].slice(0, n);
  let r = base.filter(x => x === 'renegade').length;
  let o = base.filter(x => x === 'outlaw').length;
  let d = base.filter(x => x === 'deputy').length;
  const want = renegades === null || renegades === undefined ? r : Math.max(0, Math.min(MAX_RENEGADES, renegades));
  while (r < want && o + d > 1) {
    if (d >= o || o <= 1) d--; else o--;
    r++;
  }
  while (r > want) {
    if (d + 1 <= o) d++; else o++;
    r--;
  }
  return ['sheriff', ...Array(r).fill('renegade'), ...Array(o).fill('outlaw'), ...Array(d).fill('deputy')] as Role[];
}

export function describeRoles(n: number, renegades?: number | null): string {
  const list = roleDistribution(n, renegades);
  const c = (r: Role) => list.filter(x => x === r).length;
  const part = (k: number, one: string, many: string) => (k ? `${k} ${k > 1 ? many : one}` : '');
  return [part(1, 'Xerife', 'Xerifes'), part(c('deputy'), 'Vice', 'Vices'), part(c('renegade'), 'Renegado', 'Renegados'), part(c('outlaw'), 'Fora da Lei', 'Fora da Lei')]
    .filter(Boolean).join(', ') + '.';
}

export const MAX_RENEGADES = 2;

/** Divisão escolhida à mão pelo anfitrião (o Xerife é sempre 1). */
export interface RoleCounts { deputy: number; renegade: number; outlaw: number }

export function countsFor(n: number): RoleCounts {
  const l = roleDistribution(n, null);
  return { deputy: l.filter(r => r === 'deputy').length, renegade: l.filter(r => r === 'renegade').length, outlaw: l.filter(r => r === 'outlaw').length };
}
export const totalRoles = (c: RoleCounts) => 1 + c.deputy + c.renegade + c.outlaw;

/** Problema da divisão para n jogadores, ou null se estiver tudo certo. */
export function customRolesProblem(c: RoleCounts, n: number): string | null {
  const t = totalRoles(c);
  if (c.outlaw < 1) return 'É preciso pelo menos 1 Fora da Lei.';
  if (t < n) return `Faltam ${n - t} papel(éis): a sala tem ${n} jogadores e a divisão soma ${t}.`;
  if (t > n) return `Sobram ${t - n} papel(éis): a sala tem ${n} jogadores e a divisão soma ${t}.`;
  return null;
}

export function rolesFromCounts(c: RoleCounts): Role[] {
  return ['sheriff', ...Array(c.deputy).fill('deputy'), ...Array(c.renegade).fill('renegade'), ...Array(c.outlaw).fill('outlaw')] as Role[];
}
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 8;
