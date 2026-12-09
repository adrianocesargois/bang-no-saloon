import { MIN_PLAYERS, countsFor, customRolesProblem, describeRoles, totalRoles, type RoleCounts } from '@shared/roles';
import { TIMEOUT_OPTIONS, type RoomInfo, type RoomSettings } from '@shared/protocol';
import { Portrait } from '../art/Portrait';
import { ChatBox } from '../components/Chat';
import { kick, leaveRoom, startGame, toast, updateSettings, useStore } from '../net';

export function Lobby({ room }: { room: RoomInfo }) {
  const me = useStore(s => s.session?.playerId);
  const isHost = room.hostId === me;
  const s = room.settings;
  const count = room.players.length;
  const link = `${location.origin}/?sala=${room.code}`;
  const tableSize = count >= MIN_PLAYERS ? count : s.maxPlayers;
  const custom = s.customRoles;
  const rolesProblem = custom && count >= MIN_PLAYERS ? customRolesProblem(custom, count) : null;
  const canStart = isHost && count >= MIN_PLAYERS && !rolesProblem;

  async function invite() {
    const text = `Bora um faroeste? Entre na minha sala do Bang! no Saloon: ${link} (código ${room.code})`;
    if (navigator.share) { try { await navigator.share({ title: 'Bang! no Saloon', text, url: link }); return; } catch { /* cancelado */ } }
    try { await navigator.clipboard.writeText(link); toast('Convite copiado. Mande para os amigos!'); }
    catch { toast(`Copie o link: ${link}`); }
  }
  const set = (p: Partial<RoomSettings>) => updateSettings(p);

  return (
    <main className="min-h-full wood-bg px-3 sm:px-6 py-5">
      <div className="max-w-5xl mx-auto">
        <header className="flex items-center justify-between gap-3 mb-5">
          <h1 className="font-display text-2xl sm:text-3xl text-brass-2">Bang! <span className="text-paper">no Saloon</span></h1>
          <button className="btn btn-ghost text-sm !py-1.5" onClick={() => leaveRoom()}>Sair da sala</button>
        </header>

        <div className="grid lg:grid-cols-[1.3fr_1fr] gap-5 items-start">
          <section className="paper paper-edge rounded-xl p-5" aria-label="Sala">
            <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b-2 border-dashed border-ink/25">
              <div>
                <p className="text-ink/70 font-bold">Código da sala</p>
                <p className="font-display text-5xl sm:text-6xl text-blood tracking-[.18em] leading-none mt-1 select-all">{room.code}</p>
              </div>
              <button className="btn btn-brass" onClick={invite}>Convidar amigos</button>
            </div>

            <div className="flex items-baseline justify-between mt-4 mb-2">
              <h2 className="font-display text-xl text-ink">Na mesa</h2>
              <span className="text-ink/70 font-bold tabular-nums">{count} de {s.maxPlayers} lugares</span>
            </div>
            <ul className="grid sm:grid-cols-2 gap-2">
              {room.players.map(p => (
                <li key={p.id} className="flex items-center gap-3 rounded-lg bg-ink/[.07] p-2 anim-deal">
                  <div className="relative">
                    <Portrait avatar={p.avatar} size={48} className="rounded" />
                    <span className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-paper ${p.connected ? 'bg-green-600' : 'bg-zinc-400'}`}
                      title={p.connected ? 'Conectado' : 'Desconectado'} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-ink truncate">{p.name}{p.id === me && <span className="text-ink/60 font-normal"> (você)</span>}</p>
                    <p className="text-sm text-ink/65">{p.isHost ? 'Anfitrião' : p.connected ? 'Pronto' : 'Reconectando…'}</p>
                  </div>
                  {isHost && p.id !== me && <button className="text-blood text-sm font-bold px-2 py-1 rounded hover:bg-blood/10" onClick={() => kick(p.id)}>Remover</button>}
                </li>
              ))}
              {Array.from({ length: Math.max(0, s.maxPlayers - count) }, (_, i) => (
                <li key={'e' + i} className="flex items-center gap-3 rounded-lg border-2 border-dashed border-ink/20 p-2 text-ink/45">
                  <div className="w-12 h-12 rounded bg-ink/10" /> Lugar vago
                </li>
              ))}
            </ul>

            <div className="mt-5">
              <button className="btn btn-red w-full text-xl" disabled={!canStart} onClick={() => startGame()}>
                {isHost ? 'Iniciar partida' : 'Aguardando o anfitrião iniciar'}
              </button>
              {isHost && count < MIN_PLAYERS && <p className="text-center text-ink/70 text-sm mt-2">Faltam {MIN_PLAYERS - count} jogador(es) para começar.</p>}
              {rolesProblem && <p className="text-center text-blood font-bold text-sm mt-2">Ajuste a divisão de papéis: {rolesProblem}</p>}
            </div>
          </section>

          <div className="space-y-5">
            <section className="paper paper-edge rounded-xl p-5" aria-label="Configurações">
              <h2 className="font-display text-xl text-ink mb-3">Configurações</h2>
              <fieldset disabled={!isHost} className="space-y-3 text-ink">
                <Row label="Lugares na mesa">
                  <select className="field !py-1.5 !w-auto" value={s.maxPlayers} onChange={e => set({ maxPlayers: Number(e.target.value) })}>
                    {[4, 5, 6, 7, 8].map(n => <option key={n} value={n} disabled={n < count}>{n} jogadores</option>)}
                  </select>
                </Row>
                <Row label="Tempo por ação">
                  <select className="field !py-1.5 !w-auto" value={s.actionTimeout} onChange={e => set({ actionTimeout: Number(e.target.value) })}>
                    {TIMEOUT_OPTIONS.map(t => <option key={t} value={t}>{t ? `${t} segundos` : 'Sem limite'}</option>)}
                  </select>
                </Row>
                <Row label="Velocidade das animações">
                  <select className="field !py-1.5 !w-auto" value={s.animSpeed} onChange={e => set({ animSpeed: e.target.value as RoomSettings['animSpeed'] })}>
                    <option value="slow">Lenta</option><option value="normal">Normal</option><option value="fast">Rápida</option>
                  </select>
                </Row>
                <Row label="Divisão dos papéis">
                  <select className="field !py-1.5 !w-auto" value={custom ? 'custom' : 'auto'}
                    onChange={e => set({ customRoles: e.target.value === 'custom' ? countsFor(tableSize) : null })}>
                    <option value="auto">Automática</option>
                    <option value="custom">Personalizada</option>
                  </select>
                </Row>
                {!custom && <p className="text-sm text-ink/75 -mt-1">Com {tableSize} jogadores: {describeRoles(tableSize, null)}</p>}
                {custom && (
                  <div className="rounded-lg bg-ink/[.07] p-3 -mt-1 space-y-2">
                    <p className="text-sm text-ink/75">O Xerife é sempre 1. Escolha o resto:</p>
                    {([['deputy', 'Vices'], ['renegade', 'Renegados'], ['outlaw', 'Fora da Lei']] as [keyof RoleCounts, string][]).map(([k, label]) => (
                      <div key={k} className="flex items-center justify-between gap-3">
                        <span className="font-bold">{label}</span>
                        <div className="flex items-center gap-2">
                          <button type="button" className="w-9 h-9 rounded-md bg-wood text-paper text-xl font-bold disabled:opacity-30" aria-label={`Menos ${label}`}
                            disabled={custom[k] <= (k === 'outlaw' ? 1 : 0)} onClick={() => set({ customRoles: { ...custom, [k]: custom[k] - 1 } })}>−</button>
                          <span className="w-6 text-center font-display text-xl tabular-nums" aria-live="polite">{custom[k]}</span>
                          <button type="button" className="w-9 h-9 rounded-md bg-wood text-paper text-xl font-bold disabled:opacity-30" aria-label={`Mais ${label}`}
                            disabled={totalRoles(custom) >= 8} onClick={() => set({ customRoles: { ...custom, [k]: custom[k] + 1 } })}>+</button>
                        </div>
                      </div>
                    ))}
                    <p className={`text-sm font-bold ${count >= MIN_PLAYERS && !rolesProblem ? 'text-sage' : 'text-ink/80'}`}>
                      Total: {totalRoles(custom)} papéis{count >= MIN_PLAYERS ? (rolesProblem ? ` (a sala tem ${count} jogadores)` : ` ✓ bate com os ${count} jogadores`) : ` (a sala ainda tem ${count} jogador${count > 1 ? 'es' : ''})`}
                    </p>
                    {isHost && count >= MIN_PLAYERS && rolesProblem && (
                      <button type="button" className="text-sm underline text-blood font-bold" onClick={() => set({ customRoles: countsFor(count) })}>Usar a divisão padrão para {count} jogadores</button>
                    )}
                  </div>
                )}
                <Row label="Quem será o Xerife">
                  <select className="field !py-1.5 !w-auto max-w-[11rem]" value={s.sheriffId ?? ''} onChange={e => set({ sheriffId: e.target.value || null })}>
                    <option value="">Sorteio</option>
                    {room.players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </Row>
                <Row label="Xerife revelado no início">
                  <input type="checkbox" className="w-6 h-6 accent-blood" checked={s.revealSheriff} onChange={e => set({ revealSheriff: e.target.checked })} />
                </Row>
                {!s.revealSheriff && (
                  <p className="text-sm text-ink/70 -mt-1">Xerife secreto: ele não ganha a vida extra, quem começa é sorteado e ele pode ser preso. O papel só aparece quando ele for eliminado.</p>
                )}
                <Row label="Música de saloon">
                  <input type="checkbox" className="w-6 h-6 accent-blood" checked={s.music} onChange={e => set({ music: e.target.checked })} />
                </Row>
              </fieldset>
              {!isHost && <p className="text-ink/60 text-sm mt-3">Só o anfitrião altera as configurações.</p>}
              <p className="text-ink/60 text-sm mt-3">Se o tempo acabar, o servidor faz a jogada mais segura por você (leva o tiro ou encerra o turno).</p>
              <p className="text-ink/60 text-sm mt-2">A cada partida, ninguém repete o papel da anterior e as equipes vão se misturando. Personagens já usados no dia também não voltam. Para valer, cada um precisa entrar sempre com o mesmo apelido.</p>
            </section>
            <section className="rounded-xl bg-black/35 p-4 h-72 flex flex-col" aria-label="Chat">
              <h2 className="font-display text-lg text-paper mb-2">Conversa</h2>
              <ChatBox className="flex-1" />
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex items-center justify-between gap-3"><span className="font-bold">{label}</span>{children}</label>;
}
