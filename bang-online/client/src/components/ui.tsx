import { useEffect, useState, type ReactNode } from 'react';
import { CARD_INFO, type Card } from '@shared/cards';
import { ROLE_INFO, type Role } from '@shared/roles';
import { CardArt } from '../art/CardArt';

/** Vidas como balas: cheias em latão, perdidas em cápsula vazia. */
export function Hp({ hp, max, size = 'md' }: { hp: number; max: number; size?: 'sm' | 'md' }) {
  const h = size === 'sm' ? 12 : 16;
  return (
    <div className="flex items-end gap-[2px]" role="img" aria-label={`${hp} de ${max} vidas`}>
      {Array.from({ length: max }, (_, i) => (
        <svg key={i} width={h * 0.45} height={h} viewBox="0 0 9 20" className="transition-opacity" style={{ opacity: i < hp ? 1 : .35 }}>
          <path d="M1 8 Q1 1 4.5 0.5 Q8 1 8 8 Z" fill={i < hp ? '#c8963e' : 'transparent'} stroke="#e9d5a8" strokeWidth=".8" />
          <rect x="1" y="8" width="7" height="11" rx="1" fill={i < hp ? '#b8773a' : 'transparent'} stroke="#e9d5a8" strokeWidth=".8" />
        </svg>
      ))}
    </div>
  );
}

export function EquipChip({ card, onClick, selected }: { card: Card; onClick?: () => void; selected?: boolean }) {
  const info = CARD_INFO[card.kind];
  const bad = card.kind === 'jail' || card.kind === 'dynamite';
  const Tag = onClick ? 'button' : 'span';
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} title={`${info.name}: ${info.short}`}
      className={`inline-flex items-center gap-1 rounded-[4px] pl-0.5 pr-1.5 py-0.5 text-[11px] leading-none font-bold paper
        ${bad ? 'ring-2 ring-blood' : ''} ${selected ? 'ring-2 ring-brass-2' : ''} ${onClick ? 'cursor-pointer' : ''}`}>
      <CardArt kind={card.kind} className="w-5 h-4" />
      <span className="truncate max-w-[70px]">{info.name}{info.range ? ` ${info.range}` : ''}</span>
    </Tag>
  );
}

export function SheriffStar({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-label="Xerife">
      <path d="M50 4l12 28 30-2-23 20 9 30-28-16-28 16 9-30L8 30l30 2z" fill="#e2b45a" stroke="#2b1d12" strokeWidth="6" />
      <circle cx="50" cy="52" r="10" fill="#b5812c" stroke="#2b1d12" strokeWidth="4" />
    </svg>
  );
}

export function RoleBadge({ role, small }: { role: Role; small?: boolean }) {
  const r = ROLE_INFO[role];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-bold text-paper ${small ? 'px-1.5 py-[1px] text-[10px]' : 'px-2.5 py-0.5 text-xs'}`}
      style={{ background: r.color, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.4)' }}>
      {role === 'sheriff' && <SheriffStar size={small ? 10 : 13} />}{r.name}
    </span>
  );
}

export function Modal({ children, onClose, title, wide }: { children: ReactNode; onClose?: () => void; title?: string; wide?: boolean }) {
  useEffect(() => {
    if (!onClose) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 anim-fade" onClick={onClose} role="dialog" aria-modal aria-label={title}>
      <div className={`relative paper paper-edge rounded-t-xl sm:rounded-xl w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'} max-h-[88vh] overflow-y-auto p-5 anim-sheet`} onClick={e => e.stopPropagation()}>
        {title && <h2 className="font-display text-2xl text-ink mb-3 pr-8">{title}</h2>}
        {onClose && <button onClick={onClose} className="absolute right-4 top-3 text-ink/70 text-3xl leading-none" aria-label="Fechar">×</button>}
        {children}
      </div>
    </div>
  );
}

export function useNow(active: boolean, ms = 250) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [active, ms]);
  return now;
}

export function Countdown({ deadline, total }: { deadline: number | null; total: number }) {
  const now = useNow(!!deadline);
  if (!deadline) return null;
  const left = Math.max(0, deadline - now);
  const pct = total ? Math.min(100, (left / (total * 1000)) * 100) : 0;
  const urgent = left < 10_000;
  return (
    <div className="flex items-center gap-2" aria-label={`${Math.ceil(left / 1000)} segundos restantes`}>
      <div className="h-1.5 w-20 rounded-full bg-black/40 overflow-hidden">
        <div className={`h-full ${urgent ? 'bg-blood' : 'bg-brass'} transition-[width] duration-300`} style={{ width: `${pct}%` }} />
      </div>
      <span className={`tabular-nums text-sm font-bold ${urgent ? 'text-red-300' : 'text-paper/80'}`}>{Math.ceil(left / 1000)}s</span>
    </div>
  );
}
