import { CARD_INFO, isWeapon } from '@shared/cards';
import { CHARACTER_BY_ID } from '@shared/characters';
import type { PublicPlayer } from '@shared/protocol';
import { Portrait } from '../art/Portrait';
import { CardArt } from '../art/CardArt';
import { EquipChip, Hp, RoleBadge, SheriffStar } from '../components/ui';
import type { SeatFx } from './useFx';

export function Seat({ p, isTurn, isActing, targetable, onTarget, onInfo, fx, connected, compact }: {
  p: PublicPlayer; isTurn: boolean; isActing: boolean; targetable: boolean; onTarget?: () => void; onInfo: () => void;
  fx?: SeatFx; connected: boolean; compact?: boolean;
}) {
  const ch = CHARACTER_BY_ID[p.character];
  const weapon = p.inPlay.find(c => isWeapon(c.kind));
  const equip = p.inPlay.filter(c => !isWeapon(c.kind));
  const click = targetable ? onTarget : onInfo;
  return (
    <button type="button" onClick={click}
      aria-label={`${p.name}, ${ch.name}, ${p.hp} vidas${targetable ? '. Toque para escolher como alvo' : ''}`}
      className={`relative w-full text-left rounded-lg transition-transform ${targetable ? 'cursor-crosshair hover:scale-[1.03]' : ''}`}>
      <div key={fx?.key} className={`relative flex gap-2 rounded-lg p-1.5 pr-2 border-2
        ${isTurn ? 'anim-turn border-brass-2 bg-[#4a2c18]' : 'border-[#7a5230] bg-[#2a180d]/90'}
        ${targetable ? '!border-dashed !border-brass-2 bg-[#5a3418]' : ''}
        ${fx?.kind === 'hit' ? 'anim-hit' : fx?.kind === 'heal' ? 'anim-heal' : ''}
        ${!p.alive ? 'opacity-70' : ''}`}>
        <div className="relative shrink-0">
          <Portrait character={p.character} size={compact ? 44 : 58} className="rounded" dead={!p.alive} />
          <StatusOverlay p={p} />
          {p.role === 'sheriff' && <span className="absolute -top-2 -left-2"><SheriffStar size={compact ? 18 : 22} /></span>}
          {!connected && p.alive && <span className="absolute -bottom-1 -right-1 rounded-full bg-zinc-700 border border-paper/60 text-[9px] px-1 text-paper" title="Desconectado">off</span>}
          {fx?.kind === 'shot' && <span className="absolute inset-0 m-auto w-10 h-10 rounded-full bg-[radial-gradient(circle,#fff6c0,#f0a030_45%,transparent_70%)] anim-muzzle pointer-events-none" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className={`font-bold truncate ${compact ? 'text-[13px]' : 'text-[15px]'} ${isTurn ? 'text-brass-2' : 'text-paper'}`}>{p.name}</span>
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            <Hp hp={p.hp} max={p.maxHp} size="sm" />
            <span className="inline-flex items-center gap-0.5 text-[12px] text-paper/80 font-bold" title={`${p.handCount} cartas na mão`}>
              <span className="inline-block w-2.5 h-3.5 rounded-[2px] bg-blood border border-brass/70" />{p.handCount}
            </span>
            {p.distance !== null && (
              <span className={`text-[11px] font-bold rounded px-1 ${p.inRange ? 'bg-blood text-paper' : 'bg-black/40 text-paper/70'}`} title={p.inRange ? 'Ao alcance da sua arma' : 'Fora do alcance'}>
                ↔{p.distance}
              </span>
            )}
          </div>
          <div className={`flex flex-wrap gap-1 mt-1 ${compact ? 'max-h-[20px] overflow-hidden' : ''}`}>
            {weapon ? <EquipChip card={weapon} /> : p.alive && <span className="text-[11px] text-paper/55">Colt 1</span>}
            {equip.map(c => <EquipChip key={c.id} card={c} />)}
          </div>
          {!compact && <p className="text-[11px] text-paper/55 truncate mt-0.5">{ch.name}</p>}
        </div>
        {!p.alive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-lg bg-black/40">
            <span className="font-display text-blood text-lg px-2 border-[3px] border-blood rounded bg-paper/85 anim-stamp">Eliminado</span>
            {p.role && <RoleBadge role={p.role} small />}
          </div>
        )}
        {isActing && p.alive && !isTurn && <span className="absolute -top-2 right-1 rounded-full bg-brass text-ink text-[10px] font-bold px-1.5">decidindo…</span>}
        {fx?.text && <span key={fx.key + 't'} className={`absolute left-1/2 top-1 font-display text-2xl pointer-events-none anim-float ${fx.tone === 'bad' ? 'text-red-400' : fx.tone === 'good' ? 'text-green-300' : 'text-brass-2'}`}
          style={{ WebkitTextStroke: '1px #2b1d12' }}>{fx.text}</span>}
      </div>
    </button>
  );
}

export function equipSummary(p: PublicPlayer) {
  return p.inPlay.map(c => CARD_INFO[c.kind].name).join(', ');
}

const jailed = (p: PublicPlayer) => p.alive && p.inPlay.some(c => c.kind === 'jail');
const dynamited = (p: PublicPlayer) => p.alive && p.inPlay.some(c => c.kind === 'dynamite');

/** Grades de cadeia por cima do retrato e selo "Preso"; ícone da Dinamite acesa. */
function StatusOverlay({ p, small }: { p: PublicPlayer; small?: boolean }) {
  return <>
    {jailed(p) && (
      <span className="absolute inset-0 rounded pointer-events-none" aria-label="Preso">
        <svg viewBox="0 0 40 40" className="absolute inset-0 w-full h-full" preserveAspectRatio="none" aria-hidden>
          {[6, 14, 22, 30, 37].map(x => <rect key={x} x={x - 1.6} y="0" width="3.2" height="40" fill="#5f5a54" stroke="#1d1a18" strokeWidth=".6" />)}
          <rect x="0" y="6" width="40" height="3" fill="#5f5a54" stroke="#1d1a18" strokeWidth=".6" />
        </svg>
        <span className={`absolute left-1/2 -translate-x-1/2 bottom-0 translate-y-1/2 rounded bg-blood text-paper font-display leading-none whitespace-nowrap ${small ? 'text-[9px] px-1 py-[2px]' : 'text-[11px] px-1.5 py-[3px]'}`}
          style={{ boxShadow: '0 0 0 1px #2b1d12' }}>Preso</span>
      </span>
    )}
    {dynamited(p) && (
      <span className={`absolute -top-2 -right-2 rounded-full bg-paper border-2 border-blood ${small ? 'w-6 h-6' : 'w-7 h-7'} flex items-center justify-center`} title="Dinamite acesa" aria-label="Com Dinamite">
        <CardArt kind="dynamite" className="w-full h-full p-[1px]" />
      </span>
    )}
  </>;
}

type SeatProps = Parameters<typeof Seat>[0];

/** Assento compacto para a mesa redonda do celular. */
export function MiniSeat({ p, isTurn, isActing, targetable, onTarget, onInfo, fx, connected }: SeatProps) {
  const weapon = p.inPlay.find(c => isWeapon(c.kind));
  const equip = p.inPlay.filter(c => !isWeapon(c.kind) && c.kind !== 'jail' && c.kind !== 'dynamite');
  return (
    <button type="button" onClick={targetable ? onTarget : onInfo}
      aria-label={`${p.name}, ${p.hp} de ${p.maxHp} vidas${jailed(p) ? ', preso' : ''}${targetable ? '. Toque para escolher como alvo' : ''}`}
      className={`relative w-[84px] flex flex-col items-center text-center ${targetable ? 'scale-105' : ''}`}>
      <div key={fx?.key} className={`relative rounded-md p-[3px] border-2
        ${isTurn ? 'anim-turn border-brass-2 bg-[#4a2c18]' : 'border-[#7a5230] bg-[#2a180d]'}
        ${targetable ? '!border-dashed !border-brass-2 bg-[#6a3c18] ring-2 ring-brass-2/60' : ''}
        ${fx?.kind === 'hit' ? 'anim-hit' : fx?.kind === 'heal' ? 'anim-heal' : ''}`}>
        <div className="relative">
          <Portrait character={p.character} size={46} className="rounded-sm block" dead={!p.alive} />
          <StatusOverlay p={p} small />
          {fx?.kind === 'shot' && <span className="absolute inset-0 m-auto w-9 h-9 rounded-full bg-[radial-gradient(circle,#fff6c0,#f0a030_45%,transparent_70%)] anim-muzzle pointer-events-none" />}
        </div>
        {p.role === 'sheriff' && <span className="absolute -top-2.5 -left-2.5"><SheriffStar size={18} /></span>}
        {!connected && p.alive && <span className="absolute -bottom-1.5 -left-1.5 rounded-full bg-zinc-700 border border-paper/60 text-[8px] px-1 text-paper">off</span>}
        {isActing && p.alive && !isTurn && <span className="absolute -top-2 right-[-6px] w-3 h-3 rounded-full bg-brass animate-pulse" title="decidindo" />}
        {!p.alive && <span className="absolute inset-0 flex items-center justify-center"><span className="font-display text-blood text-[10px] px-1 border-2 border-blood rounded bg-paper/90 anim-stamp">Morto</span></span>}
        {fx?.text && <span key={fx.key + 't'} className={`absolute left-1/2 top-0 font-display text-xl pointer-events-none anim-float ${fx.tone === 'bad' ? 'text-red-400' : fx.tone === 'good' ? 'text-green-300' : 'text-brass-2'}`} style={{ WebkitTextStroke: '1px #2b1d12' }}>{fx.text}</span>}
      </div>
      <span className={`mt-0.5 max-w-full truncate text-[12px] font-bold leading-tight px-1 rounded ${isTurn ? 'bg-brass text-ink' : 'text-paper bg-black/45'}`}>{p.name}</span>
      {p.alive ? (
        <div className="flex items-center gap-1 mt-[1px] bg-black/45 rounded px-1 py-[1px]">
          <span className="text-[11px] font-bold text-brass-2 tabular-nums">♥{p.hp}/{p.maxHp}</span>
          <span className="inline-flex items-center gap-[2px] text-[11px] text-paper/85 font-bold"><span className="inline-block w-[7px] h-[10px] rounded-[1px] bg-blood border border-brass/70" />{p.handCount}</span>
          {p.distance !== null && <span className={`text-[10px] font-bold rounded px-[3px] ${p.inRange ? 'bg-blood text-paper' : 'text-paper/65'}`}>↔{p.distance}</span>}
        </div>
      ) : p.role && <span className="mt-[1px]"><RoleBadge role={p.role} small /></span>}
      {p.alive && (weapon || equip.length > 0) && (
        <div className="flex items-center gap-[2px] mt-[1px]">
          {weapon && <span className="text-[10px] font-bold text-paper bg-sky/80 rounded px-1 leading-[14px]" title={CARD_INFO[weapon.kind].name}>{CARD_INFO[weapon.kind].name.split(' ').pop()!.slice(0, 5)} {CARD_INFO[weapon.kind].range}</span>}
          {equip.map(c => <span key={c.id} className="w-4 h-4 rounded-sm paper inline-flex" title={CARD_INFO[c.kind].name}><CardArt kind={c.kind} className="w-full h-full" /></span>)}
        </div>
      )}
    </button>
  );
}

/** Marca o seu lugar na mesa, para orientar a ordem dos assentos. */
export function MeMarker({ p, isTurn, small }: { p: PublicPlayer; isTurn: boolean; small?: boolean }) {
  return (
    <div className="flex flex-col items-center pointer-events-none">
      <div className={`relative rounded-full border-2 ${isTurn ? 'border-brass-2 anim-turn' : 'border-[#8a5a33]'} overflow-hidden`}>
        <Portrait character={p.character} size={small ? 34 : 40} dead={!p.alive} />
      </div>
      <span className={`mt-0.5 text-[11px] font-bold rounded px-1.5 ${isTurn ? 'bg-brass text-ink' : 'bg-black/50 text-paper'}`}>Você</span>
      {jailed(p) && <span className="text-[10px] font-display text-paper bg-blood rounded px-1 mt-[1px]">Preso</span>}
    </div>
  );
}
