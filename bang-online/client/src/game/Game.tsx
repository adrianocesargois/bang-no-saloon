import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { CARD_INFO, isWeapon, type Card } from '@shared/cards';
import { CHARACTER_BY_ID } from '@shared/characters';
import { ROLE_INFO } from '@shared/roles';
import type { GameView, PublicPlayer, RoomInfo } from '@shared/protocol';
import { Portrait } from '../art/Portrait';
import { audio } from '../audio';
import { CardBack, GameCard } from '../components/GameCard';
import { ChatBox, LogList } from '../components/Chat';
import { Countdown, EquipChip, Hp, Modal, RoleBadge } from '../components/ui';
import { act, leaveRoom, setChatOpen, useStore } from '../net';
import { EndScreen } from './EndScreen';
import { eligible, nameOf, needCount, promptText, waitingText } from './prompts';
import { MiniSeat, MeMarker, Seat } from './Seat';
import { useFx } from './useFx';
import { ActionFeed } from './ActionFeed';
import { StorePanel } from './StorePanel';

function useMedia(q: string) {
  return useSyncExternalStore(cb => { const m = matchMedia(q); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }, () => matchMedia(q).matches);
}
function useAudioState() {
  return useSyncExternalStore(audio.subscribe, () => `${audio.sfx}|${audio.music}`);
}

export function Game({ room, view }: { room: RoomInfo; view: GameView }) {
  const me = view.me!;
  const meP = view.players.find(p => p.id === me.id)!;
  const wide = useMedia('(min-width: 900px)');
  const xl = useMedia('(min-width: 1280px)');
  
  const speed = room.settings.animSpeed === 'slow' ? 1.6 : room.settings.animSpeed === 'fast' ? 0.55 : 1;
  const { fx, banner, reveal } = useFx(view, me.id, speed);
  const connected = useMemo(() => Object.fromEntries(room.players.map(p => [p.id, p.connected])), [room.players]);
  const unread = useStore(s => s.unread);
  const chatOpen = useStore(s => s.chatOpen);

  const [sel, setSel] = useState<string | null>(null);
  const [pickTarget, setPickTarget] = useState<string | null>(null);
  const [multi, setMulti] = useState<string[]>([]);
  const [sidMode, setSidMode] = useState(false);
  const [infoId, setInfoId] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<'chat' | 'log' | null>(null);
  const [tab, setTab] = useState<'log' | 'chat'>('log');
  const [endOpen, setEndOpen] = useState(true);
  const [roleOpen, setRoleOpen] = useState(() => !sessionStorage.getItem('role-' + view.startedAt + me.id));
  const [busy, setBusy] = useState(false);

  useEffect(() => { document.documentElement.style.setProperty('--anim', String(speed)); }, [speed]);

  // Cartas recém-pescadas ganham um brilho que some sozinho
  const prevHand = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const handKey = me.hand.map(c => c.id).join(',');
  useEffect(() => {
    const ids = new Set(me.hand.map(c => c.id));
    const prev = prevHand.current;
    prevHand.current = ids;
    if (!prev) return;
    const added = [...ids].filter(id => !prev.has(id));
    if (!added.length) return;
    setFresh(f => new Set([...f, ...added]));
    const t = setTimeout(() => setFresh(f => { const n = new Set(f); added.forEach(id => n.delete(id)); return n; }), 3200 * speed);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handKey]);
  useEffect(() => { audio.allowMusic(room.settings.music); }, [room.settings.music]);
  useEffect(() => { setChatOpen(drawer === 'chat' || (xl && tab === 'chat')); }, [drawer, xl, tab]);

  const myPrompt = view.pending && view.pending.playerId === me.id ? view.pending : null;
  const myTurn = view.status === 'playing' && view.turn.playerId === me.id;
  const canPlayNow = myTurn && !view.pending && view.turn.phase === 'play';

  // Reinicia seleções quando o estado muda de forma relevante
  const promptKey = `${view.actionSeq}|${myPrompt?.kind ?? ''}`;
  useEffect(() => {
    setPickTarget(null);
    if (myPrompt) {
      setSel(null); setSidMode(false);
      const n = needCount(myPrompt);
      const pre = myPrompt.kind === 'discardExcess' ? [] : me.hand.filter(c => eligible(view, myPrompt, c)).slice(0, n).map(c => c.id);
      setMulti(pre);
    } else {
      setMulti(m => (sidMode ? m.filter(id => me.hand.some(c => c.id === id)) : []));
      setSel(s => (s && me.hand.some(c => c.id === s) && canPlayNow ? s : null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptKey]);

  const ordered = useMemo(() => {
    const all = [...view.players].sort((a, b) => a.seat - b.seat);
    const i = all.findIndex(p => p.id === me.id);
    return [...all.slice(i + 1), ...all.slice(0, i)];
  }, [view.players, me.id]);

  const selCard = sel ? me.hand.find(c => c.id === sel) : undefined;
  const selOpt = sel ? me.options[sel] : undefined;
  const targetables = new Set(selOpt?.playable && selOpt.target !== 'none' && !pickTarget ? selOpt.targets : []);

  async function run(a: Parameters<typeof act>[0]) {
    if (busy) return;
    setBusy(true);
    audio.unlock();
    const ok = await act(a);
    setBusy(false);
    if (ok) { setSel(null); setPickTarget(null); setMulti([]); setSidMode(false); }
  }

  function chooseTarget(id: string) {
    if (!selCard || !selOpt) return;
    if (selOpt.target === 'player') run({ type: 'play', cardId: selCard.id, targetId: id });
    else if ((view.players.find(x => x.id === id)?.handCount ?? 0) > 0) {
      // Pânico! e Cat Balou: a carta sai da mão do alvo, ao acaso
      run({ type: 'play', cardId: selCard.id, targetId: id, targetCard: 'hand' });
    } else setPickTarget(id);
  }

  function clickHand(c: Card) {
    audio.unlock();
    if (myPrompt && (myPrompt.kind === 'respondBang' || myPrompt.kind === 'respondIndians' || myPrompt.kind === 'respondDuel' || myPrompt.kind === 'discardExcess')) {
      if (!eligible(view, myPrompt, c)) return;
      const n = needCount(myPrompt);
      setMulti(m => m.includes(c.id) ? m.filter(x => x !== c.id) : m.length >= n ? [...m.slice(1), c.id] : [...m, c.id]);
      return;
    }
    if (sidMode) {
      setMulti(m => m.includes(c.id) ? m.filter(x => x !== c.id) : m.length >= 2 ? [m[1], c.id] : [...m, c.id]);
      return;
    }
    setPickTarget(null);
    setSel(s => (s === c.id ? null : c.id));
  }

  const turnPlayer = view.players.find(p => p.id === view.turn.playerId);
  const statusLine = view.status === 'ended' ? 'Fim de jogo'
    : view.pending && !myPrompt ? waitingText(view, view.pending)
      : myTurn ? (myPrompt ? 'Sua decisão' : 'Sua vez de jogar')
        : `É a vez de ${turnPlayer?.name}.`;
  const timeoutTotal = room.settings.actionTimeout || 40;

  const seatProps = (p: PublicPlayer, compact: boolean) => ({
    p, compact, fx: fx[p.id], connected: connected[p.id] ?? false,
    isTurn: view.turn.playerId === p.id && view.status === 'playing',
    isActing: view.pending?.playerId === p.id,
    targetable: targetables.has(p.id),
    onTarget: () => chooseTarget(p.id),
    onInfo: () => setInfoId(p.id),
  });

  // ---------------------------------------------------------------- partes
  const audioKey = useAudioState();
  const iconBtn = 'relative w-9 h-9 shrink-0 rounded-md flex items-center justify-center hover:bg-white/10';
  const topBar = (
    <>
      <header className="flex items-center gap-1 sm:gap-2 px-2 sm:px-4 h-12 shrink-0 bg-black/45 border-b border-[#7a5230]/60 z-20">
        <span className="font-display text-brass-2 text-lg hidden sm:inline">Bang!</span>
        <span className="text-paper/60 text-sm font-bold tracking-widest" title="Código da sala">{room.code}</span>
        <p className={`hidden md:block flex-1 min-w-0 truncate text-center font-bold ${myTurn || myPrompt ? 'text-brass-2' : 'text-paper'}`} aria-live="polite">{statusLine}</p>
        <span className="flex-1 md:hidden" />
        <Countdown deadline={room.deadline} total={timeoutTotal} />
        <button className={`${iconBtn} text-paper/85`} onClick={() => audio.setSfx(!audio.sfx)} aria-label={audio.sfx ? 'Desligar sons' : 'Ligar sons'} title="Sons" data-k={audioKey}>
          <SpeakerIcon off={!audio.sfx} />
        </button>
        {room.settings.music && <button className={`${iconBtn} text-lg ${audio.music ? 'text-brass-2' : 'text-paper/50'}`} onClick={() => audio.setMusic(!audio.music)} aria-label={audio.music ? 'Desligar música' : 'Ligar música'} title="Música">♫</button>}
        {!xl && <>
          <button className={`${iconBtn} text-paper/85`} onClick={() => setDrawer('log')} aria-label="Registro da partida" title="Registro"><ScrollIcon /></button>
          <button className={`${iconBtn} text-paper/85`} onClick={() => setDrawer('chat')} aria-label="Chat" title="Chat">
            <ChatIcon />{unread > 0 && !chatOpen && <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] rounded-full bg-blood text-[11px] leading-[18px] text-center text-paper font-bold">{unread}</span>}
          </button>
        </>}
        <button className="h-9 px-2 rounded-md text-paper/60 text-sm hover:bg-white/10" onClick={() => { if (confirm('Sair da partida? Você pode voltar depois com este aparelho enquanto a sala existir.')) leaveRoom(); }}>Sair</button>
      </header>
      <p className={`md:hidden shrink-0 px-3 py-1.5 text-center text-[15px] font-bold truncate ${myTurn || myPrompt ? 'bg-brass text-ink' : 'bg-black/30 text-paper'}`} aria-live="polite">{statusLine}</p>
    </>
  );

  const center = (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-3 sm:gap-5">
      <div className="flex flex-col items-center gap-1">
        <CardBack size={wide ? 'md' : 'sm'} count={view.deckCount} />
        <span className="text-[11px] text-paper/70 mt-2">Baralho</span>
      </div>
      <div className="flex flex-col items-center gap-1">
        {view.discardTop ? <GameCard key={view.discardTop.id} card={view.discardTop} size={wide ? 'md' : 'sm'} className="anim-deal" /> : <div className={`${wide ? 'w-[104px]' : 'w-[58px]'} aspect-[5/7] rounded-[7px] border-2 border-dashed border-paper/25`} />}
        <span className="text-[11px] text-paper/70">Descarte ({view.discardCount})</span>
      </div>
    </div>
  );

  const myWeapon = meP.inPlay.find(c => isWeapon(c.kind));
  const myChar = CHARACTER_BY_ID[meP.character];
  const myInfo = (
    <div className="flex items-center gap-2 min-w-0">
      <button onClick={() => setInfoId(me.id)} className={`relative shrink-0 rounded ${myTurn ? 'anim-turn' : ''}`} aria-label="Ver meu personagem">
        <div key={fx[me.id]?.key} className={fx[me.id]?.kind === 'hit' ? 'anim-hit rounded' : fx[me.id]?.kind === 'heal' ? 'anim-heal rounded' : ''}>
          <Portrait character={meP.character} size={wide ? 46 : 34} className="rounded block" dead={!meP.alive} />
        </div>
        {fx[me.id]?.text && <span key={fx[me.id].key + 't'} className={`absolute left-1/2 top-0 font-display text-2xl anim-float pointer-events-none ${fx[me.id].tone === 'bad' ? 'text-red-400' : 'text-green-300'}`} style={{ WebkitTextStroke: '1px #2b1d12' }}>{fx[me.id].text}</span>}
      </button>
      <div className="min-w-0 leading-tight">
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-[15px] text-paper truncate max-w-[8rem]">{meP.name}</span>
          <RoleBadge role={me.role} small />
          {meP.inPlay.some(c => c.kind === 'jail') && <span className="font-display text-[11px] text-paper bg-blood rounded px-1.5">Preso</span>}
        </div>
        <div className="flex items-center gap-2 mt-[2px]">
          <Hp hp={meP.hp} max={meP.maxHp} size="sm" />
          <span className="text-[12px] text-paper/70 whitespace-nowrap" title="Alcance da arma">mira {me.range}</span>
          <span className="text-[12px] font-bold text-paper bg-blood/80 rounded px-1.5 whitespace-nowrap" title="Cartas na sua mão">{me.hand.length} na mão</span>
          <button onClick={() => setInfoId(me.id)} className="text-[12px] text-paper/65 truncate max-w-[9rem] sm:max-w-[16rem] text-left underline decoration-dotted underline-offset-2">{myChar.name}</button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1 ml-1 min-w-0">
        {myWeapon && <EquipChip card={myWeapon} />}
        {meP.inPlay.filter(c => !isWeapon(c.kind)).map(c => <EquipChip key={c.id} card={c} />)}
      </div>
    </div>
  );

  // barra de ação / decisão
  let action: React.ReactNode;
  if (!meP.alive) {
    action = <p className="text-paper/75">Você foi eliminado. Era <b>{ROLE_INFO[me.role].name}</b>. Acompanhe a mesa e torça pelo seu lado.</p>;
  } else if (myPrompt) {
    const t = promptText(view, myPrompt);
    const n = needCount(myPrompt);
    let buttons: React.ReactNode = null;
    let extra: React.ReactNode = null;
    switch (myPrompt.kind) {
      case 'respondBang': case 'respondIndians': case 'respondDuel': {
        const avail = me.hand.filter(c => eligible(view, myPrompt, c)).length;
        const label = myPrompt.kind === 'respondBang' ? `Esquivar${n > 1 ? ` (${multi.length}/${n})` : ''}` : 'Descartar BANG!';
        const barrels = myPrompt.kind === 'respondBang' ? myPrompt.barrelsLeft : 0;
        buttons = <>
          {barrels > 0 && <button className="btn btn-brass" disabled={busy} onClick={() => run({ type: 'barrel' })}>
            {myPrompt.kind === 'respondBang' && (myPrompt.barrelsTotal ?? 1) > 1 ? `Pescar pelo Barril (${(myPrompt.barrelsTotal ?? 1) - barrels + 1}ª de ${myPrompt.barrelsTotal})` : 'Pescar pelo Barril'}
          </button>}
          <button className={`btn ${barrels > 0 ? 'btn-dark' : 'btn-brass'}`} disabled={busy || multi.length !== n || avail < n} onClick={() => run({ type: 'respond', cardIds: multi })}>{label}</button>
          <button className="btn btn-red" disabled={busy} onClick={() => run({ type: 'respond', cardIds: [] })}>{myPrompt.kind === 'respondDuel' ? 'Desistir (-1 vida)' : myPrompt.kind === 'respondBang' ? 'Levar o tiro' : 'Perder 1 vida'}</button>
        </>;
        if (avail < n && !barrels) extra = <p className="text-sm text-paper/70">Você não tem cartas suficientes para se defender.</p>;
        break;
      }
      case 'turnCheck':
        buttons = <button className="btn btn-red text-lg" disabled={busy} onClick={() => run({ type: 'choose', choice: 'draw' })}>{myPrompt.check === 'dynamite' ? 'Pescar para a Dinamite' : 'Pescar para a Prisão'}</button>;
        break;
      case 'drawPhase':
        buttons = <button className="btn btn-red text-lg" disabled={busy} onClick={() => run({ type: 'choose', choice: 'draw' })}>Pescar cartas</button>;
        break;
      case 'discardExcess':
        buttons = <button className="btn btn-brass" disabled={busy || multi.length !== n} onClick={() => run({ type: 'discard', cardIds: multi })}>Descartar ({multi.length}/{n})</button>;
        extra = <p className="text-sm text-paper/70">Toque nas cartas da sua mão para escolher.</p>;
        break;
      case 'storePick':

        break;
      case 'kitChoose':
        extra = <div className="flex gap-2 py-2">{(myPrompt.cards ?? []).map(c => <GameCard key={c.id} card={c} size="md" selected={multi.includes(c.id)}
          onClick={() => setMulti(m => m.includes(c.id) ? m.filter(x => x !== c.id) : m.length >= 2 ? [m[1], c.id] : [...m, c.id])} />)}</div>;
        buttons = <button className="btn btn-brass" disabled={busy || multi.length !== 2} onClick={() => run({ type: 'choose', choice: multi })}>Ficar com estas 2</button>;
        break;
      case 'jesseChoose':
        buttons = <>
          {view.players.filter(p => p.alive && p.id !== me.id && p.handCount > 0).map(p => (
            <button key={p.id} className="btn btn-dark text-sm" disabled={busy} onClick={() => run({ type: 'choose', choice: p.id })}>Mão de {p.name} ({p.handCount})</button>
          ))}
          <button className="btn btn-brass text-sm" disabled={busy} onClick={() => run({ type: 'choose', choice: 'deck' })}>Pescar do baralho</button>
        </>;
        break;
      case 'pedroChoose':
        extra = view.discardTop && <div className="py-1"><GameCard card={view.discardTop} size="sm" /></div>;
        buttons = <>
          <button className="btn btn-dark text-sm" disabled={busy} onClick={() => run({ type: 'choose', choice: 'discard' })}>Pegar {view.discardTop ? CARD_INFO[view.discardTop.kind].name : ''} do descarte</button>
          <button className="btn btn-brass text-sm" disabled={busy} onClick={() => run({ type: 'choose', choice: 'deck' })}>Pescar do baralho</button>
        </>;
        break;
    }
    action = (
      <div className="rounded-lg border-2 border-brass-2 bg-[#4a2c18] px-3 py-2 anim-sheet" role="alertdialog" aria-label={t.title}>
        <div className="flex items-start justify-between gap-2">
          <div><p className="font-display text-base sm:text-lg text-brass-2 leading-tight">{t.title}</p><p className="text-paper/90 leading-snug">{t.body}</p></div>
          <Countdown deadline={room.deadline} total={timeoutTotal} />
        </div>
        {extra}
        {buttons && <div className="flex flex-wrap gap-2 mt-1.5">{buttons}</div>}
      </div>
    );
  } else if (sidMode) {
    action = (
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-paper flex-1 min-w-[12rem]">Elixir: escolha 2 cartas para descartar e recuperar 1 vida ({multi.length}/2).</p>
        <button className="btn btn-brass" disabled={busy || multi.length !== 2} onClick={() => run({ type: 'sid', cardIds: multi })}>Usar Elixir</button>
        <button className="btn btn-ghost" onClick={() => { setSidMode(false); setMulti([]); }}>Cancelar</button>
      </div>
    );
  } else if (selCard && selOpt) {
    const info = CARD_INFO[selOpt.asKind ?? selCard.kind];
    let body: React.ReactNode;
    if (!selOpt.playable) body = <p className="text-red-200 font-bold">{selOpt.reason}</p>;
    else if (selOpt.target === 'none') body = <button className="btn btn-red" disabled={busy} onClick={() => run({ type: 'play', cardId: selCard.id })}>{CARD_INFO[selCard.kind].color === 'brown' ? 'Jogar' : 'Equipar'} {CARD_INFO[selCard.kind].name}</button>;
    else if (!pickTarget) body = (
      <div className="flex flex-wrap gap-1.5 items-center">
        <span className="text-paper/80 text-sm mr-1">{selCard.kind === 'jail' ? 'Prender quem?' : 'Escolha o alvo:'}</span>
        {selOpt.targets!.map(id => { const p = view.players.find(x => x.id === id)!; return (
          <button key={id} className="btn btn-dark !py-1.5 !px-2.5 text-sm" disabled={busy} onClick={() => chooseTarget(id)}>{p.name} <span className="text-paper/60">↔{p.distance}</span></button>
        ); })}
      </div>
    );
    else {
      const t = view.players.find(x => x.id === pickTarget)!;
      body = (
        <div className="flex flex-wrap gap-1.5 items-center">
          <span className="text-paper/80 text-sm mr-1">{t.name} está sem cartas na mão. Escolha uma carta em jogo:</span>
          {t.inPlay.map(c => <EquipChip key={c.id} card={c} onClick={() => run({ type: 'play', cardId: selCard.id, targetId: t.id, targetCard: c.id })} />)}
          <button className="text-paper/60 text-sm underline ml-1" onClick={() => setPickTarget(null)}>outro alvo</button>
        </div>
      );
    }
    action = (
      <div className="flex flex-col gap-1.5">
        <p className="text-paper text-[15px] leading-snug"><b className="font-display text-brass-2">{info.name}</b>{selOpt.asKind && ' (Errou! como BANG!)'}: {info.description}</p>
        <div className="flex items-center gap-2 flex-wrap">{body}<button className="text-paper/60 text-sm underline ml-auto" onClick={() => setSel(null)}>cancelar</button></div>
      </div>
    );
  } else if (canPlayNow) {
    action = (
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-paper/80 flex-1 min-w-[9rem]">Toque numa carta para jogar. Limite no fim do turno: {meP.maxHp} cartas.</p>
        {me.canSid && <button className="btn btn-dark text-sm" onClick={() => { setSidMode(true); setMulti([]); }}>Elixir</button>}
        <button className="btn btn-red" disabled={busy} onClick={() => run({ type: 'endTurn' })}>Encerrar turno</button>
      </div>
    );
  } else {
    action = <p className="text-paper/60">{view.pending ? waitingText(view, view.pending) : `Aguarde sua vez. Agora joga ${turnPlayer?.name}.`}</p>;
  }

  const handSelectable = (c: Card): { selected: boolean; dim: boolean } => {
    if (myPrompt) {
      const ok = myPrompt.kind === 'discardExcess' || ((myPrompt.kind === 'respondBang' || myPrompt.kind === 'respondIndians' || myPrompt.kind === 'respondDuel') && eligible(view, myPrompt, c));
      return { selected: multi.includes(c.id), dim: !ok };
    }
    if (sidMode) return { selected: multi.includes(c.id), dim: false };
    return { selected: sel === c.id, dim: canPlayNow ? !me.options[c.id]?.playable : false };
  };

  const myArea = (
    <section className="shrink-0 z-10 border-t-4 border-[#8a5a33] bg-[linear-gradient(#2c190d,#1c110a)] pb-[env(safe-area-inset-bottom)]" aria-label="Minha área">
      <div className="px-3 pt-1 flex flex-col gap-0.5 max-w-6xl mx-auto text-[13.5px] sm:text-[15px] leading-snug">
        {myInfo}
        <div>{action}</div>
      </div>
      <div className="flex gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar px-3 pt-3 pb-1.5 snap-x max-w-6xl mx-auto" aria-label="Minha mão">
        {me.hand.length === 0 && meP.alive && <p className="text-paper/50 italic py-6">Sem cartas na mão.</p>}
        {me.hand.map(c => { const s = handSelectable(c); return (
          <div key={c.id} className="relative shrink-0 snap-start">
            {fresh.has(c.id) && <span className="absolute -inset-1.5 rounded-[11px] anim-glow pointer-events-none" aria-hidden />}
            <GameCard card={c} size={wide ? 'md' : 'hand'} className="anim-deal" selected={s.selected} dim={s.dim} onClick={() => clickHand(c)} label={fresh.has(c.id) ? `Nova: ${CARD_INFO[c.kind].name}` : undefined} />
          </div>
        ); })}
      </div>
    </section>
  );

  const bannerEl = banner && (
    <div key={banner.key} className={`pointer-events-none fixed left-1/2 top-16 z-40 anim-banner font-display px-6 py-2 rounded-md text-2xl sm:text-3xl whitespace-nowrap
      ${banner.tone === 'mine' ? 'bg-brass text-ink' : banner.tone === 'boom' ? 'bg-blood text-paper' : 'paper text-ink'}`}
      style={{ boxShadow: '0 8px 24px rgba(0,0,0,.55), inset 0 0 0 2px #2b1d12' }}>{banner.text}</div>
  );

  // ---------------------------------------------------------------- layout
  const n = ordered.length;
  return (
    <div className="h-[100dvh] flex flex-col wood-bg overflow-hidden">
      {topBar}
      <div className="flex-1 flex min-h-0">
        {wide ? (
          <div className="relative flex-1 min-w-0">
            <div className="absolute left-[11%] right-[11%] top-[13%] bottom-[11%] rounded-[50%] table-top flex items-center justify-center">
              <div className="flex flex-col items-center gap-2">
                {center}
                <p className="text-paper/75 text-sm">Turno {view.turn.number}</p>
              </div>
            </div>
            {ordered.map((p, k) => {
              const ang = (90 + ((k + 1) / (n + 1)) * 360) * Math.PI / 180;
              const x = 50 + 41 * Math.cos(ang), y = 50 + 41 * Math.sin(ang);
              return (
                <div key={p.id} className="absolute w-[216px] -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${Math.max(9, Math.min(y, 88))}%` }}>
                  <Seat {...seatProps(p, false)} />
                </div>
              );
            })}
            <div className="absolute left-1/2 bottom-[4%] -translate-x-1/2"><MeMarker p={meP} isTurn={myTurn && view.status === 'playing'} /></div>
            {!xl && <div className="absolute inset-x-[22%] top-[24%] z-20"><ActionFeed log={view.log} meId={me.id} speed={speed} /></div>}
          </div>
        ) : (
          <div className="flex-1 min-w-0 flex flex-col overflow-y-auto">
            {/* Mesa redonda: os assentos seguem a ordem real dos turnos (sentido horário) */}
            <div className="relative mx-auto w-full max-w-[480px] shrink-0" style={{ height: 'min(112vw, 480px)' }}>
              <div className="absolute inset-x-[17%] inset-y-[18%] rounded-[50%] table-top flex flex-col items-center justify-center gap-1">
                <div className="flex items-end gap-2">
                  <div className="flex flex-col items-center"><CardBack size="sm" count={view.deckCount} /></div>
                  {view.discardTop ? <GameCard key={view.discardTop.id} card={view.discardTop} size="sm" className="anim-deal" /> : <div className="w-[58px] aspect-[5/7] rounded-[7px] border-2 border-dashed border-paper/25" />}
                </div>
                <p className="text-[11px] text-paper/75 mt-2">Turno {view.turn.number}</p>
              </div>
              {ordered.map((p, k) => {
                const ang = (90 + ((k + 1) / (n + 1)) * 360) * Math.PI / 180;
                const x = 50 + 39 * Math.cos(ang), y = 51.5 + 39 * Math.sin(ang);
                return (
                  <div key={p.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}>
                    <MiniSeat {...seatProps(p, true)} />
                  </div>
                );
              })}
              <div className="absolute left-1/2 top-[91%] -translate-x-1/2 -translate-y-1/2"><MeMarker p={meP} isTurn={myTurn && view.status === 'playing'} small /></div>
            </div>
            <div className="sticky bottom-1 mt-auto z-20 pt-1"><ActionFeed log={view.log} meId={me.id} max={2} speed={speed} /></div>
          </div>
        )}
        {xl && (
          <aside className="w-80 shrink-0 flex flex-col bg-black/35 border-l border-[#7a5230]/50 p-3 min-h-0">
            <div className="flex gap-1 mb-2" role="tablist">
              {(['log', 'chat'] as const).map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                className={`flex-1 py-1.5 rounded font-bold text-sm ${tab === t ? 'bg-wood-2 text-paper' : 'text-paper/60'}`}>{t === 'log' ? 'Registro' : `Chat${unread && tab !== 'chat' ? ` (${unread})` : ''}`}</button>)}
            </div>
            {tab === 'log' ? <LogList log={view.log} className="flex-1" /> : <ChatBox className="flex-1" />}
          </aside>
        )}
      </div>
      {myArea}
      <StorePanel view={view} meId={me.id} busy={busy} wide={wide} speed={speed} onPick={id => run({ type: 'choose', choice: id })} />
      {bannerEl}
      {reveal && (
        <div key={reveal.key} className="pointer-events-none fixed left-1/2 top-[22%] z-40 flex flex-col items-center gap-2 anim-reveal" aria-live="polite">
          <GameCard card={reveal.card} size="md" />
          <span className={`font-display text-base sm:text-lg px-3 py-1 rounded text-center max-w-[90vw] ${reveal.tone === 'good' ? 'bg-sage text-paper' : reveal.tone === 'bad' ? 'bg-blood text-paper' : 'paper text-ink'}`} style={{ boxShadow: '0 6px 18px rgba(0,0,0,.6)' }}>{reveal.text}</span>
        </div>
      )}

      {drawer && (
        <Modal title={drawer === 'chat' ? 'Conversa' : 'Registro da partida'} onClose={() => setDrawer(null)}>
          <div className="rounded-lg bg-[#2a180d] p-3 h-[55vh] flex flex-col">
            {drawer === 'chat' ? <ChatBox className="flex-1" /> : <LogList log={view.log} className="flex-1" />}
          </div>
        </Modal>
      )}
      {infoId && <PlayerInfo v={view} id={infoId} onClose={() => setInfoId(null)} />}
      {roleOpen && view.status === 'playing' && (
        <Modal title="Seu papel secreto" onClose={() => { sessionStorage.setItem('role-' + view.startedAt + me.id, '1'); setRoleOpen(false); }}>
          <div className="flex flex-col items-center text-center gap-3 text-ink">
            <div className="rounded-lg px-6 py-4 w-full" style={{ background: ROLE_INFO[me.role].color }}>
              <p className="font-display text-4xl text-paper">{ROLE_INFO[me.role].name}</p>
            </div>
            <p className="text-lg">{ROLE_INFO[me.role].goal}</p>
            {(me.role !== 'sheriff' || !view.revealSheriff) && <p className="text-ink/70 text-sm">Só você sabe disso. Não conte para ninguém… a não ser que valha a pena.</p>}
            {me.role === 'sheriff' && !view.revealSheriff && <p className="text-ink/70 text-sm">Nesta mesa o Xerife é secreto: seus Vices não sabem quem você é.</p>}
            <div className="flex items-center gap-3 text-left bg-ink/10 rounded-lg p-3 w-full">
              <Portrait character={meP.character} size={64} className="rounded" />
              <div><p className="font-bold">{myChar.name}, {myChar.title.toLowerCase()}</p><p className="text-sm"><b>{myChar.abilityName}:</b> {myChar.description}</p></div>
            </div>
            <button className="btn btn-red w-full" onClick={() => { sessionStorage.setItem('role-' + view.startedAt + me.id, '1'); setRoleOpen(false); audio.unlock(); }}>Entendi, partner</button>
          </div>
        </Modal>
      )}
      {view.status === 'ended' && endOpen && <EndScreen room={room} view={view} onClose={() => setEndOpen(false)} />}
      {view.status === 'ended' && !endOpen && (
        <button className="fixed bottom-4 right-4 z-30 btn btn-brass" onClick={() => setEndOpen(true)}>Ver resultado</button>
      )}
    </div>
  );
}

function PlayerInfo({ v, id, onClose }: { v: GameView; id: string; onClose: () => void }) {
  const p = v.players.find(x => x.id === id)!;
  const ch = CHARACTER_BY_ID[p.character];
  return (
    <Modal title={p.name} onClose={onClose}>
      <div className="text-ink space-y-3">
        <div className="flex gap-3">
          <Portrait character={p.character} size={96} className="rounded shrink-0" dead={!p.alive} />
          <div>
            <p className="font-display text-xl leading-tight">{ch.name}</p>
            <p className="text-ink/70 italic">{ch.title}</p>
            <p className="mt-1"><b>{ch.abilityName}:</b> {ch.description}</p>
            <div className="flex items-center gap-2 mt-1.5">
              <div className="bg-ink rounded px-1.5 py-1"><Hp hp={p.hp} max={p.maxHp} size="sm" /></div>
              {p.role ? <RoleBadge role={p.role} small /> : <span className="text-sm text-ink/60">Papel secreto</span>}
            </div>
          </div>
        </div>
        <p className="text-sm text-ink/75">{p.handCount} carta(s) na mão{p.distance !== null && ` — distância ${p.distance}${p.inRange ? ', ao alcance da sua arma' : ''}`}.</p>
        {p.inPlay.length > 0 ? (
          <div className="flex gap-2 flex-wrap">{p.inPlay.map(c => <GameCard key={c.id} card={c} size="md" />)}</div>
        ) : <p className="text-sm text-ink/60">Nenhuma carta em jogo (arma padrão: Colt, alcance 1).</p>}
        <p className="text-xs text-ink/55">{nameOf(v, v.turn.playerId) === p.name && v.status === 'playing' ? 'É a vez deste jogador.' : ''}</p>
      </div>
    </Modal>
  );
}

function ScrollIcon() {
  return <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7" /><path d="M6 4a2 2 0 0 0-2 2v2h4V6a2 2 0 0 0-2-2zM8 8v10a2 2 0 0 1-2 2M11 9h5M11 13h5" /></svg>;
}
function ChatIcon() {
  return <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M4 5h16v11H9l-5 4z" /></svg>;
}
function SpeakerIcon({ off }: { off?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      {off ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M17 8q3 4 0 8M19.5 5.5q5 6.5 0 13" />}
    </svg>
  );
}
