// Painel do Armazém: todas as cartas reveladas ficam na tela para todos.
// Quando alguém escolhe, a carta sai com o nome de quem pegou.
import { useEffect, useRef, useState } from 'react';
import type { Card } from '@shared/cards';
import type { GameView } from '@shared/protocol';
import { GameCard } from '../components/GameCard';

interface Slot { card: Card; takenBy?: string }

export function StorePanel({ view, meId, onPick, busy, wide, speed }: {
  view: GameView; meId: string; onPick: (cardId: string) => void; busy: boolean; wide: boolean; speed: number;
}) {
  const [slots, setSlots] = useState<Slot[]>([]);
  const timers = useRef<number[]>([]);
  const storeKey = view.store.map(c => c.id).join(',');

  useEffect(() => {
    setSlots(prev => {
      const now = new Set(view.store.map(c => c.id));
      const next: Slot[] = prev.map(s => {
        if (now.has(s.card.id) || s.takenBy) return s;
        // quem pegou: a entrada mais recente do registro sobre o Armazém com essa carta
        const entry = [...view.log].reverse().find(e => e.fx?.type === 'draw' && e.fx.card === s.card.kind && e.text.includes('Armazém'));
        const name = entry ? view.players.find(p => p.id === entry.fx?.to)?.name : undefined;
        const id = s.card.id;
        timers.current.push(window.setTimeout(() => setSlots(cur => cur.filter(x => x.card.id !== id)), 1400 * speed));
        return { ...s, takenBy: entry?.fx?.to === meId ? 'Você' : name ?? '?' };
      });
      for (const c of view.store) if (!next.some(s => s.card.id === c.id)) next.push({ card: c });
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeKey]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  if (!slots.length) return null;
  const picker = view.pending?.kind === 'storePick' ? view.pending.playerId : null;
  const mine = picker === meId;
  const pickerName = view.players.find(p => p.id === picker)?.name;
  return (
    <div className="fixed inset-x-0 top-[13%] sm:top-[16%] z-30 flex justify-center px-2 pointer-events-none">
      <section aria-label="Armazém" className="pointer-events-auto rounded-xl border-2 border-brass-2 bg-[#2a180d]/95 shadow-2xl px-3 pt-2 pb-3 max-w-[min(96vw,760px)] anim-fade">
        <div className="flex items-baseline justify-between gap-3 mb-2">
          <h2 className="font-display text-brass-2 text-lg sm:text-xl">Armazém</h2>
          <p className={`text-sm sm:text-base font-bold ${mine ? 'text-brass-2' : 'text-paper/85'}`} aria-live="polite">
            {mine ? 'Sua vez: toque numa carta para pegar' : picker ? `${pickerName} está escolhendo…` : 'Distribuindo…'}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2 sm:gap-3">
          {slots.map(s => (
            <div key={s.card.id} className={`relative ${s.takenBy ? 'anim-out' : 'anim-spin'}`}>
              <GameCard card={s.card} size={wide ? 'md' : 'sm'}
                className={mine && !s.takenBy ? 'ring-2 ring-brass-2/70' : ''}
                onClick={mine && !s.takenBy && !busy ? () => onPick(s.card.id) : undefined} />
              {s.takenBy && (
                <span className="absolute inset-x-0 bottom-1/3 mx-auto w-max max-w-[110%] rounded bg-brass text-ink text-[11px] sm:text-xs font-bold px-1.5 py-0.5 text-center shadow">
                  {s.takenBy}
                </span>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
