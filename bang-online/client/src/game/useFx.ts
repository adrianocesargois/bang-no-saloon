// Converte novas entradas do registro em efeitos visuais e sonoros.
import { useEffect, useRef, useState } from 'react';
import type { GameView } from '@shared/protocol';
import { CARD_INFO, type Card } from '@shared/cards';
import { play } from '../audio';

export interface SeatFx { key: number; kind: 'hit' | 'heal' | 'shot' | 'miss' | 'death' | 'none'; text?: string; tone?: 'bad' | 'good' | 'info' }
export interface Reveal { key: number; card: Card; tone: 'good' | 'bad' | 'info'; text: string }
export interface Banner { key: number; text: string; tone: 'turn' | 'mine' | 'boom' | 'win' }

export function useFx(view: GameView | null, meId: string | undefined, speed: number) {
  const last = useRef<number | null>(null);
  const [fx, setFx] = useState<Record<string, SeatFx>>({});
  const [banner, setBanner] = useState<Banner | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  // As cartas reveladas aparecem uma de cada vez, para todos acompanharem (ex.: 1ª e 2ª carta da Ferradura).
  const queue = useRef<Omit<Reveal, 'key'>[]>([]);
  const running = useRef(false);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const pump = () => {
    const next = queue.current.shift();
    if (!next) { running.current = false; setReveal(null); return; }
    running.current = true;
    setReveal({ ...next, key: ++k.current });
    setTimeout(pump, 2000 * speedRef.current);
  };
  const enqueue = (r: Omit<Reveal, 'key'>) => { queue.current.push(r); if (!running.current) pump(); };
  const k = useRef(0);

  useEffect(() => {
    if (!view) { last.current = null; return; }
    const maxSeq = view.log.length ? view.log[view.log.length - 1].seq : 0;
    if (last.current === null || maxSeq < last.current) { last.current = maxSeq; return; } // primeira carga: não repete o passado
    const fresh = view.log.filter(e => e.seq > last.current!);
    last.current = maxSeq;
    fresh.forEach((e, i) => {
      const f = e.fx;
      if (!f) return;
      const delay = Math.min(i, 6) * 160 * speed;
      const showCard = (card: Card, text: string, tone: Reveal['tone']) => enqueue({ card, text, tone });
      setTimeout(() => {
        const seat = (id: string | undefined, s: Omit<SeatFx, 'key'>) => { if (id) setFx(prev => ({ ...prev, [id]: { ...s, key: ++k.current } })); };
        switch (f.type) {
          case 'shot': play('shot'); seat(f.from, { kind: 'shot' }); break;
          case 'damage': play('damage'); seat(f.to, { kind: 'hit', text: `-${f.amount ?? 1}`, tone: 'bad' }); break;
          case 'heal': play('heal'); seat(f.to, { kind: 'heal', text: `+${f.amount ?? 1}`, tone: 'good' }); break;
          case 'miss': play('miss'); seat(f.to, { kind: 'miss', text: f.card === 'barrel' ? 'Barril!' : 'Errou!', tone: 'info' }); break;
          case 'death': play('death'); seat(f.to, { kind: 'death' }); break;
          case 'explode': play('explode'); setBanner({ key: ++k.current, text: 'A Dinamite explodiu!', tone: 'boom' }); break;
          case 'check': if (f.checkCard) {
            const who = view.players.find(p => p.id === f.to)?.name ?? '';
            const multi = (f.steps ?? 1) > 1;
            const final = f.overall !== undefined;
            let text = '';
            if (f.card === 'barrel') {
              const chance = multi ? ` (${f.step}ª chance)` : '';
              text = f.success ? `${who}: Barril${chance} desviou!` : `${who}: Barril${chance} falhou`;
            } else if (multi && !final) {
              // Ferradura: 1ª carta
              text = `${who} (Ferradura) 1ª carta: ${f.card === 'jail' ? (f.success ? 'Copas!' : 'não é Copas') : (f.success ? 'salvo' : 'perigo…')}`;
            } else {
              const ok = final ? f.overall : f.success;
              const pre = multi ? `2ª carta. ` : '';
              text = f.card === 'jail' ? `${pre}${ok ? `${who} escapou da Prisão!` : `${who} continua preso`}`
                : `${pre}${ok ? 'A Dinamite não explodiu' : `A Dinamite explodiu em ${who}!`}`;
            }
            showCard(f.checkCard, text, f.success ? 'good' : 'bad');
          }
          seat(f.to, { kind: 'none', text: f.checkCard ? `${({ hearts: '♥', diamonds: '♦', clubs: '♣', spades: '♠' })[f.checkCard.suit]}` : '?', tone: f.success ? 'good' : 'bad' }); play('card'); break;
          case 'turn': {
            play('turn');
            const name = view.players.find(p => p.id === f.to)?.name ?? '';
            setBanner({ key: ++k.current, text: f.to === meId ? 'Sua vez!' : `Vez de ${name}`, tone: f.to === meId ? 'mine' : 'turn' });
            break;
          }
          case 'win': play('win'); break;
          case 'steal': case 'discard': {
            play('card');
            if (f.shown) {
              const nm = (id?: string) => view.players.find(p => p.id === id)?.name ?? '?';
              const card = CARD_INFO[f.shown.kind].name;
              if (f.type === 'discard') {
                // Cat Balou: from = quem jogou, to = quem descartou
                if (f.to === meId) showCard(f.shown, `${nm(f.from)} fez você descartar ${card}`, 'bad');
                else showCard(f.shown, `${nm(f.to)} descartou ${card}`, f.from === meId ? 'good' : 'info');
              } else {
                // roubo: from = vítima, to = quem pegou
                if (f.to === meId) showCard(f.shown, `Você pegou ${card} de ${nm(f.from)}`, 'good');
                else if (f.from === meId) showCard(f.shown, `${nm(f.to)} levou seu ${card}`, 'bad');
                else showCard(f.shown, `${nm(f.to)} pegou ${card} de ${nm(f.from)}`, 'info');
              }
            }
            break;
          }
          case 'draw': case 'play': case 'equip': play('card'); break;
        }
      }, delay);
    });
  }, [view, meId, speed]);

  return { fx, banner, reveal };
}
