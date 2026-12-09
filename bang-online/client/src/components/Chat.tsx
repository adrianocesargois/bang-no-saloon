import { useEffect, useRef, useState } from 'react';
import { sendChat, useStore } from '../net';
import type { LogView } from '@shared/protocol';

export function ChatBox({ className = '', autoFocus }: { className?: string; autoFocus?: boolean }) {
  const chat = useStore(s => s.chat);
  const me = useStore(s => s.session?.playerId);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [chat.length]);
  return (
    <div className={`flex flex-col min-h-0 ${className}`}>
      <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 text-[15px]" aria-live="polite">
        {chat.length === 0 && <p className="text-paper/50 italic">Nenhuma mensagem ainda. Diga olá para a mesa.</p>}
        {chat.map(m => m.playerId === 'system'
          ? <p key={m.id} className="text-paper/55 italic text-sm">{m.text}</p>
          : <p key={m.id} className="break-words"><b className={m.playerId === me ? 'text-brass-2' : 'text-paper'}>{m.name}:</b> <span className="text-paper/90">{m.text}</span></p>)}
        <div ref={end} />
      </div>
      <form className="flex gap-2 mt-2" onSubmit={e => { e.preventDefault(); if (text.trim()) { sendChat(text); setText(''); } }}>
        <input className="field !py-2 !text-base flex-1 min-w-0" value={text} maxLength={280} placeholder="Escreva uma mensagem" autoFocus={autoFocus}
          onChange={e => setText(e.target.value)} aria-label="Mensagem" />
        <button className="btn btn-brass !px-3 !py-2 text-sm" disabled={!text.trim()}>Enviar</button>
      </form>
    </div>
  );
}

export function LogList({ log, className = '' }: { log: LogView[]; className?: string }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [log.length]);
  return (
    <div className={`overflow-y-auto space-y-1 text-sm text-paper/85 ${className}`}>
      {log.map(e => (
        <p key={e.seq} className={e.fx?.type === 'turn' ? 'text-brass-2 font-bold pt-1.5 border-t border-paper/10' : e.fx?.type === 'death' || e.fx?.type === 'win' ? 'text-red-300 font-bold' : ''}>{e.text}</p>
      ))}
      <div ref={end} />
    </div>
  );
}
