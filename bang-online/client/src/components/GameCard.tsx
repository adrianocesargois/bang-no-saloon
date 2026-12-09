import { CARD_INFO, rankLabel, SUIT_SYMBOL, type Card } from '@shared/cards';
import { CardArt } from '../art/CardArt';

type Size = 'sm' | 'hand' | 'md' | 'lg';
const W: Record<Size, string> = {
  sm: 'w-[58px] text-[8px]',
  hand: 'w-[74px] text-[8px]',
  md: 'w-[92px] sm:w-[104px] text-[10px]',
  lg: 'w-[132px] sm:w-[150px] text-[12px]',
};

const BAND = { brown: '#6b3f22', blue: '#2f4f6f', weapon: '#2f4f6f' } as const;

export function GameCard({ card, size = 'md', selected, dim, onClick, className = '', label }: {
  card: Card; size?: Size; selected?: boolean; dim?: boolean; onClick?: () => void; className?: string; label?: string;
}) {
  const info = CARD_INFO[card.kind];
  const red = card.suit === 'hearts' || card.suit === 'diamonds';
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-label={label ?? `${info.name}, ${rankLabel(card.rank)} de ${card.suit}`}
      aria-pressed={onClick ? !!selected : undefined}
      className={`relative shrink-0 aspect-[5/7] rounded-[7px] paper paper-edge select-none text-left transition-transform duration-150
        ${W[size]} ${selected ? '-translate-y-3 ring-4 ring-brass-2 z-10' : ''} ${dim ? 'opacity-45 saturate-50' : ''}
        ${onClick ? 'cursor-pointer hover:-translate-y-1 active:scale-[.98]' : ''} ${className}`}
    >
      <div className="absolute inset-[5px] flex flex-col overflow-hidden rounded-[4px]">
        <div className="flex items-center justify-center px-1 py-[3px] rounded-t-[3px]" style={{ background: BAND[info.color] }}>
          <span className={`font-display leading-none text-paper truncate ${size === 'sm' ? 'text-[7.5px]' : size === 'hand' ? 'text-[9px]' : size === 'md' ? 'text-[10.5px]' : 'text-[14px]'}`}>{info.name}</span>
        </div>
        <div className="relative flex-1 flex items-center justify-center px-[3px]">
          <CardArt kind={card.kind} className="w-full max-h-full" />
          {info.range !== undefined && (
            <span className="absolute top-0.5 right-0.5 rounded-full bg-ink text-paper font-display leading-none px-1.5 py-0.5" title={`Alcance ${info.range}`}>
              {info.range}
            </span>
          )}
        </div>
        {size !== 'sm' && <p className={`px-1 pb-[14px] leading-[1.12] text-ink/90 text-center font-medium ${size === 'hand' ? 'line-clamp-2 pb-[12px]' : 'line-clamp-3'} ${size === 'md' ? 'text-[9.5px] sm:text-[10px]' : ''}`}>{info.short}</p>}
        <span className={`absolute bottom-0.5 left-1 font-bold leading-none ${red ? 'text-blood' : 'text-ink'}`}>
          {rankLabel(card.rank)}{SUIT_SYMBOL[card.suit]}
        </span>
        {info.color !== 'brown' && size !== 'sm' && <span className="absolute bottom-0.5 right-1 text-[0.85em] text-sky font-bold leading-none">{info.color === 'weapon' ? 'arma' : 'equip.'}</span>}
      </div>
    </Tag>
  );
}

export function CardBack({ size = 'md', count, className = '' }: { size?: Size; count?: number; className?: string }) {
  return (
    <div className={`relative shrink-0 aspect-[5/7] rounded-[7px] ${W[size]} ${className}`}
      style={{
        background: 'repeating-linear-gradient(45deg, #7d231a 0 6px, #6a1c15 6px 12px)',
        boxShadow: 'inset 0 0 0 3px #2b1d12, inset 0 0 0 5px #c8963e, inset 0 0 0 7px #2b1d12, 0 4px 12px rgba(0,0,0,.5)',
      }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 m-auto w-1/2 h-1/2">
        <path d="M50 8l10 29h31l-25 18 10 30-26-19-26 19 10-30L9 37h31z" fill="#c8963e" stroke="#2b1d12" strokeWidth="4" />
      </svg>
      {count !== undefined && <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-ink border border-brass px-2 text-xs font-bold text-paper">{count}</span>}
    </div>
  );
}
