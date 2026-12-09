// Mostra na mesa as últimas ações, para acompanhar sem abrir o registro (pensado para o celular).
import { useEffect, useRef, useState } from 'react';
import type { LogView } from '@shared/protocol';

interface Item { seq: number; text: string; mine: boolean; bad: boolean }

export function ActionFeed({ log, meId, max = 3, speed = 1 }: { log: LogView[]; meId: string; max?: number; speed?: number }) {
  const [items, setItems] = useState<Item[]>([]);
  const last = useRef<number | null>(null);
  useEffect(() => {
    const top = log.length ? log[log.length - 1].seq : 0;
    if (last.current === null || top < last.current) { last.current = top; return; }
    const fresh = log.filter(e => e.seq > last.current!);
    last.current = top;
    const add: Item[] = fresh
      .filter(e => e.fx?.type !== 'turn')
      .map(e => ({
        seq: e.seq, text: e.text,
        mine: e.fx?.from === meId || e.fx?.to === meId,
        bad: e.fx?.type === 'damage' || e.fx?.type === 'death' || e.fx?.type === 'explode',
      }));
    if (!add.length) return;
    setItems(it => [...it, ...add].slice(-max));
    const timers = add.map(a => setTimeout(() => setItems(it => it.filter(x => x.seq !== a.seq)), 7000 * speed));
    return () => timers.forEach(clearTimeout);
  }, [log, meId, max, speed]);

  if (!items.length) return null;
  return (
    <div className="pointer-events-none flex flex-col items-center gap-1 px-2" aria-live="polite" aria-label="Últimas ações">
      {items.map(i => (
        <p key={i.seq} className={`anim-fade max-w-full text-center text-[13px] sm:text-sm font-bold leading-snug rounded-2xl px-3 py-1 shadow-lg
          ${i.bad ? 'bg-blood/90 text-paper' : i.mine ? 'bg-brass text-ink' : 'bg-black/80 text-paper'}`}>{i.text}</p>
      ))}
    </div>
  );
}
