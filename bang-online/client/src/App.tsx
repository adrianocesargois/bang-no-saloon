import { useStore } from './net';
import { Home } from './screens/Home';
import { Lobby } from './screens/Lobby';
import { Game } from './game/Game';

export function App() {
  const room = useStore(s => s.room);
  const view = useStore(s => s.view);
  const session = useStore(s => s.session);
  const conn = useStore(s => s.conn);
  const resuming = useStore(s => s.resuming);
  const toast = useStore(s => s.toast);

  let screen: React.ReactNode;
  if (session && (resuming || !room)) {
    screen = (
      <div className="h-full wood-bg flex flex-col items-center justify-center gap-3 text-paper">
        <p className="font-display text-3xl text-brass-2">Voltando ao saloon…</p>
        <p className="text-paper/70">{conn === 'online' ? 'Recuperando sua cadeira na mesa.' : 'Conectando ao servidor.'}</p>
      </div>
    );
  } else if (!room) screen = <Home />;
  else if (room.status !== 'lobby' && view?.me) screen = <Game room={room} view={view} />;
  else screen = <Lobby room={room} />;

  return (
    <>
      {screen}
      {conn !== 'online' && room && (
        <div className="fixed top-2 left-1/2 -translate-x-1/2 z-[60] rounded-full bg-blood text-paper px-4 py-1.5 text-sm font-bold shadow-lg" role="status">
          Conexão perdida. Reconectando…
        </div>
      )}
      {toast && (
        <div key={toast.id} className={`fixed bottom-28 left-1/2 -translate-x-1/2 z-[70] max-w-[92vw] rounded-lg px-4 py-2.5 font-bold shadow-xl anim-fade
          ${toast.tone === 'error' ? 'bg-blood text-paper' : 'paper text-ink'}`} role="status">{toast.text}</div>
      )}
    </>
  );
}
