import { CHARACTER_BY_ID } from '@shared/characters';
import type { GameView, RoomInfo } from '@shared/protocol';
import { Portrait } from '../art/Portrait';
import { RoleBadge } from '../components/ui';
import { restartGame, toLobby, useStore } from '../net';

const TITLE = { law: 'A lei venceu!', outlaws: 'Os Fora da Lei tomaram a cidade!', renegade: 'O Renegado ficou sozinho no saloon!' } as const;

export function EndScreen({ room, view, onClose }: { room: RoomInfo; view: GameView; onClose: () => void }) {
  const me = useStore(s => s.session?.playerId);
  const isHost = room.hostId === me;
  const won = !!me && view.winners.includes(me);
  const mins = view.endedAt ? Math.max(1, Math.round((view.endedAt - view.startedAt) / 60000)) : 0;
  const rows = [...view.players].sort((a, b) => Number(view.winners.includes(b.id)) - Number(view.winners.includes(a.id)) || (b.stats?.kills ?? 0) - (a.stats?.kills ?? 0));
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 anim-fade" role="dialog" aria-modal aria-label="Resultado">
      <div className="paper paper-edge rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-5 sm:p-7 text-ink">
        <p className="text-center font-bold text-ink/70">{won ? 'Vitória!' : 'Derrota'}</p>
        <h2 className="font-display text-3xl sm:text-4xl text-center text-blood leading-tight mt-1">{view.winner ? TITLE[view.winner] : 'Fim de jogo'}</h2>
        <p className="text-center text-ink/70 mt-1">{view.turn.number} turnos em cerca de {mins} min.</p>
        <div className="mt-3 rounded-lg bg-ink/10 px-3 py-2 text-center">
          {view.explosions.length === 0
            ? <p className="text-ink/75">💣 A Dinamite não explodiu nesta partida.</p>
            : view.explosions.map((e, i) => {
              const who = view.players.find(p => p.id === e.playerId)?.name ?? '?';
              return <p key={i} className="font-bold text-blood">💥 A Dinamite explodiu em {who} no turno {e.turn}{e.died ? ' e o eliminou' : ' (−3 vidas)'}.</p>;
            })}
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-[15px]">
            <thead><tr className="text-ink/65 text-sm border-b-2 border-ink/20">
              <th className="py-1.5 font-bold">Jogador</th><th className="font-bold">Papel</th>
              <th className="font-bold text-center" title="Eliminações">Elim.</th><th className="font-bold text-center" title="Dano causado">Dano</th><th className="font-bold text-center" title="Cartas jogadas">Cartas</th>
            </tr></thead>
            <tbody>
              {rows.map(p => (
                <tr key={p.id} className={`border-b border-ink/10 ${view.winners.includes(p.id) ? 'bg-brass/20' : ''}`}>
                  <td className="py-2">
                    <div className="flex items-center gap-2">
                      <Portrait character={p.character} size={40} className="rounded shrink-0" dead={!p.alive} />
                      <div className="min-w-0">
                        <p className="font-bold truncate">{p.name}{view.winners.includes(p.id) && ' 🏆'}</p>
                        <p className="text-xs text-ink/65 truncate">{CHARACTER_BY_ID[p.character].name}{p.alive ? ', sobreviveu' : ', eliminado'}</p>
                      </div>
                    </div>
                  </td>
                  <td>{p.role && <RoleBadge role={p.role} small />}</td>
                  <td className="text-center tabular-nums font-bold">{p.stats?.kills ?? 0}</td>
                  <td className="text-center tabular-nums">{p.stats?.damageDealt ?? 0}</td>
                  <td className="text-center tabular-nums">{p.stats?.cardsPlayed ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row gap-2">
          {isHost ? <>
            <button className="btn btn-red flex-1" onClick={() => restartGame()}>Jogar novamente</button>
            <button className="btn btn-dark flex-1" onClick={() => toLobby()}>Voltar ao lobby</button>
          </> : <p className="flex-1 text-center text-ink/70 self-center">Aguardando o anfitrião escolher a próxima rodada.</p>}
          <button className="btn btn-ghost !text-ink !shadow-[inset_0_0_0_1px_#2b1d12]" onClick={onClose}>Ver a mesa</button>
        </div>
      </div>
    </div>
  );
}
