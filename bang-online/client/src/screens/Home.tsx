import { useState } from 'react';
import { AVATAR_COUNT, Portrait } from '../art/Portrait';
import { audio } from '../audio';
import { createRoom, joinRoom, toast, useStore } from '../net';

export function Home() {
  const conn = useStore(s => s.conn);
  const params = new URLSearchParams(location.search);
  const invited = (params.get('sala') ?? '').toUpperCase().slice(0, 5);
  const [name, setName] = useState(localStorage.getItem('saloon.name') ?? '');
  const [avatar, setAvatar] = useState(Number(localStorage.getItem('saloon.avatar') ?? Math.floor(Math.random() * AVATAR_COUNT)));
  const [mode, setMode] = useState<'create' | 'join'>(invited ? 'join' : 'create');
  const [code, setCode] = useState(invited);
  const [maxPlayers, setMaxPlayers] = useState(6);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    audio.unlock();
    const n = name.trim();
    if (!n) return toast('Digite seu apelido para entrar no saloon.', 'error');
    localStorage.setItem('saloon.name', n);
    localStorage.setItem('saloon.avatar', String(avatar));
    setBusy(true);
    const r = mode === 'create' ? await createRoom(n, avatar, { maxPlayers }) : await joinRoom(code.trim().toUpperCase(), n, avatar);
    setBusy(false);
    if (!r.ok) toast(r.error, 'error');
    else history.replaceState(null, '', location.pathname);
  }

  return (
    <main className="min-h-full wood-bg flex flex-col items-center justify-center px-4 py-8">
      <header className="text-center mb-6">
        <h1 className="font-display text-paper leading-[.9] drop-shadow-[0_4px_0_rgba(0,0,0,.6)]">
          <span className="block text-[64px] sm:text-[96px] text-brass-2" style={{ WebkitTextStroke: '2px #2b1d12' }}>Bang!</span>
          <span className="block text-2xl sm:text-3xl mt-1">no Saloon</span>
        </h1>
        <p className="mt-3 text-paper/75 max-w-sm mx-auto">Xerife, Vices, Fora da Lei e um Renegado. Junte 4 a 8 amigos, cada um no seu aparelho.</p>
      </header>

      <form onSubmit={submit} className="paper paper-edge rounded-xl w-full max-w-md p-5 sm:p-6">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-ink/15 mb-5" role="tablist">
          {(['create', 'join'] as const).map(m => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
              className={`font-display py-2 rounded-md text-sm transition ${mode === m ? 'bg-wood text-paper shadow' : 'text-ink/70'}`}>
              {m === 'create' ? 'Criar sala' : 'Entrar em sala'}
            </button>
          ))}
        </div>

        <label className="block text-ink font-bold mb-1" htmlFor="nick">Seu apelido</label>
        <input id="nick" className="field mb-4" value={name} maxLength={18} autoComplete="nickname" placeholder="Ex.: João Pistoleiro" onChange={e => setName(e.target.value)} />

        <span className="block text-ink font-bold mb-1">Seu retrato</span>
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 mb-4 -mx-1 px-1" role="radiogroup" aria-label="Escolha um retrato">
          {Array.from({ length: AVATAR_COUNT }, (_, i) => (
            <button type="button" key={i} role="radio" aria-checked={avatar === i} onClick={() => setAvatar(i)}
              className={`shrink-0 rounded-md overflow-hidden transition ${avatar === i ? 'ring-4 ring-blood scale-105' : 'opacity-70'}`}>
              <Portrait avatar={i} size={52} />
            </button>
          ))}
        </div>

        {mode === 'create' ? (
          <>
            <span className="block text-ink font-bold mb-1">Lugares na mesa</span>
            <div className="grid grid-cols-5 gap-1.5 mb-1">
              {[4, 5, 6, 7, 8].map(n => (
                <button type="button" key={n} onClick={() => setMaxPlayers(n)} aria-pressed={maxPlayers === n}
                  className={`font-display py-2 rounded-md text-lg ${maxPlayers === n ? 'bg-blood text-paper' : 'bg-ink/10 text-ink'}`}>{n}</button>
              ))}
            </div>
            <p className="text-ink/70 text-sm mb-5">{roleHint(maxPlayers)}</p>
          </>
        ) : (
          <>
            <label className="block text-ink font-bold mb-1" htmlFor="code">Código da sala</label>
            <input id="code" className="field mb-5 font-display tracking-[.3em] text-center text-2xl uppercase" value={code} maxLength={5}
              placeholder="ABCDE" autoCapitalize="characters" autoComplete="off" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
          </>
        )}

        <button className="btn btn-red w-full text-lg" disabled={busy || conn !== 'online' || (mode === 'join' && code.length < 5)}>
          {conn !== 'online' ? 'Conectando ao servidor…' : busy ? 'Um instante…' : mode === 'create' ? 'Abrir o saloon' : 'Entrar na sala'}
        </button>
      </form>
      <p className="mt-6 text-paper/50 text-xs text-center max-w-sm">Recriação não oficial feita por fãs, inspirada no jogo de cartas BANG! de Emiliano Sciarra. Personagens e ilustrações originais. Versão 1.11</p>
    </main>
  );
}

function roleHint(n: number) {
  return {
    4: '1 Xerife, 1 Renegado, 2 Fora da Lei.',
    5: '1 Xerife, 1 Vice, 1 Renegado, 2 Fora da Lei.',
    6: '1 Xerife, 1 Vice, 1 Renegado, 3 Fora da Lei.',
    7: '1 Xerife, 2 Vices, 1 Renegado, 3 Fora da Lei.',
    8: '1 Xerife, 3 Vices, 1 Renegado, 3 Fora da Lei.',
  }[n];
}
