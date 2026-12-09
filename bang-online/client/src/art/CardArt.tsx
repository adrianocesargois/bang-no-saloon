// Ilustrações originais das cartas, em traço de nanquim sobre papel.
import type { CardKind } from '@shared/cards';

const ink = '#2b1d12';
const red = '#9e2a1e';
const brass = '#c8963e';
const steel = '#6f6a62';
const wood = '#7a4a28';

function Revolver({ x = 0, y = 0, s = 1, flip = false }: { x?: number; y?: number; s?: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`} stroke={ink} strokeWidth={1.6 / s} strokeLinejoin="round">
      <path d="M-30 -8 L10 -8 L12 -12 L16 -12 L16 -8 L22 -8 L22 0 L4 0 L2 6 L-6 6 L-6 2 Q-10 6 -12 18 L-24 18 Q-24 6 -18 0 L-30 0 Z" fill={steel} />
      <rect x="-14" y="-10" width="14" height="12" rx="3" fill="#8a847a" />
      <path d="M-24 18 Q-24 6 -18 0 L-10 0 Q-14 8 -12 18 Z" fill={wood} />
      <circle cx="-7" cy="-4" r="1.6" fill={ink} />
    </g>
  );
}

function Rifle({ y = 40, len = 1 }: { y?: number; len?: number }) {
  return (
    <g stroke={ink} strokeWidth="1.5" strokeLinejoin="round" transform={`translate(50 ${y}) rotate(-12)`}>
      <path d={`M${-40} -3 L${-12} -5 L${-10} -9 L${-2} -9 L0 -5 L${30 * len} -5 L${30 * len} -1 L0 -1 L-6 2 L-14 2 L-40 8 Q-44 4 -40 -3 Z`} fill={wood} />
      <rect x="-2" y="-8" width={32 * len} height="3.4" fill={steel} />
      <path d="M-8 2 Q-8 8 -4 8" fill="none" />
    </g>
  );
}

const Flash = ({ x, y, r = 10 }: { x: number; y: number; r?: number }) => (
  <path d={`M${x} ${y - r} L${x + r * .3} ${y - r * .3} L${x + r} ${y} L${x + r * .3} ${y + r * .3} L${x} ${y + r} L${x - r * .2} ${y + r * .3} L${x - r * .6} ${y} L${x - r * .2} ${y - r * .3} Z`} fill={brass} stroke={red} strokeWidth="1.2" />
);

export function CardArt({ kind, className = '' }: { kind: CardKind; className?: string }) {
  let body: React.ReactNode;
  switch (kind) {
    case 'bang':
      body = <><Revolver x={46} y={40} s={1.15} /><Flash x={78} y={30} r={13} /><g stroke={ink} strokeWidth="1.2"><path d="M86 18 l6 -6 M90 30 l8 0 M86 42 l6 6" /></g></>;
      break;
    case 'missed':
      body = <g stroke={ink} strokeWidth="1.5">
        <path d="M18 52 Q24 30 50 28 Q76 30 82 52 Q66 58 50 57 Q34 58 18 52 Z" fill="#6b4a2a" />
        <path d="M30 40 Q32 18 50 18 Q68 18 70 40 Q50 46 30 40 Z" fill="#7a5532" />
        <circle cx="58" cy="28" r="3.2" fill="#ead9b6" />
        <path d="M5 26 Q30 24 54 28" fill="none" strokeDasharray="3 3" />
        <path d="M62 28 Q78 30 96 34" fill="none" strokeDasharray="3 3" />
        <path d="M92 30 l5 4 l-6 2" fill="none" />
      </g>;
      break;
    case 'beer':
      body = <g stroke={ink} strokeWidth="1.6">
        <path d="M30 22 L66 22 L64 70 Q48 74 32 70 Z" fill={brass} />
        <path d="M66 32 Q80 32 80 46 Q80 60 65 60" fill="none" strokeWidth="5" />
        <path d="M27 22 Q30 10 40 14 Q46 6 55 12 Q66 8 69 20 Q64 26 48 24 Q34 27 27 22 Z" fill="#f6ecd6" />
        <path d="M40 34 L40 62 M48 34 L48 64 M56 34 L56 62" opacity=".45" />
      </g>;
      break;
    case 'saloon':
      body = <g stroke={ink} strokeWidth="1.5">
        <rect x="16" y="10" width="68" height="62" fill="#3a2314" />
        <path d="M20 28 L48 24 L48 62 L20 64 Z" fill={wood} /><path d="M80 28 L52 24 L52 62 L80 64 Z" fill={wood} />
        <path d="M24 34 L44 32 M24 42 L44 40 M24 50 L44 48 M56 32 L76 34 M56 40 L76 42 M56 48 L76 50" />
        <rect x="26" y="4" width="48" height="10" fill="#ead9b6" />
        <text x="50" y="12" textAnchor="middle" fontFamily="Rye, serif" fontSize="8" fill={ink} stroke="none">SALOON</text>
      </g>;
      break;
    case 'gatling':
      body = <g stroke={ink} strokeWidth="1.5">
        <circle cx="30" cy="62" r="13" fill="none" strokeWidth="2.5" /><path d="M30 49 L30 75 M17 62 L43 62 M21 53 L39 71 M39 53 L21 71" />
        <rect x="28" y="30" width="50" height="16" rx="3" fill={steel} />
        <path d="M78 32 L94 32 M78 36 L94 36 M78 40 L94 40 M78 44 L94 44" strokeWidth="2" />
        <rect x="44" y="20" width="10" height="10" fill={brass} />
        <path d="M30 46 L22 56" strokeWidth="2" />
      </g>;
      break;
    case 'indians':
      body = <g stroke={ink} strokeWidth="1.4">
        {[-30, -15, 0, 15, 30].map((a, i) => <g key={i} transform={`rotate(${a} 50 70)`}>
          <path d="M50 70 L50 16" strokeWidth="2" />
          <path d="M50 16 Q42 26 46 38 L50 34 L54 38 Q58 26 50 16 Z" fill={i % 2 ? red : '#ead9b6'} />
        </g>)}
        <circle cx="50" cy="70" r="6" fill={brass} />
      </g>;
      break;
    case 'duel':
      body = <><Revolver x={32} y={36} s={.85} /><Revolver x={68} y={36} s={.85} flip /><path d="M50 52 L50 74 M40 74 L60 74" stroke={ink} strokeWidth="1.5" /><circle cx="50" cy="16" r="7" fill={brass} stroke={ink} strokeWidth="1.4" /></>;
      break;
    case 'panic':
      body = <g stroke={ink} strokeWidth="1.5">
        <rect x="50" y="34" width="30" height="40" rx="3" fill="#ead9b6" transform="rotate(10 65 54)" />
        <path d="M14 30 Q26 24 40 30 L58 36 Q62 40 58 42 L44 40 L60 46 Q64 50 60 52 L42 48 L56 56 Q58 60 54 60 L38 54 Q30 58 20 52 Z" fill="#d9a679" />
        <path d="M66 12 l4 8 M78 10 l-2 9 M86 18 l-7 6" stroke={red} strokeWidth="2" />
      </g>;
      break;
    case 'catbalou':
      body = <g stroke={ink} strokeWidth="1.5" fill="none">
        <ellipse cx="50" cy="34" rx="26" ry="16" strokeWidth="2.5" />
        <path d="M30 44 Q40 60 36 76" strokeWidth="2.5" />
        <rect x="56" y="44" width="22" height="30" rx="2" fill="#ead9b6" transform="rotate(-16 67 59)" />
        <path d="M60 50 L74 66 M74 50 L60 66" stroke={red} strokeWidth="2.5" />
      </g>;
      break;
    case 'stagecoach':
      body = <g stroke={ink} strokeWidth="1.5">
        <path d="M18 26 L74 26 L80 54 L14 54 Z" fill={red} />
        <rect x="26" y="30" width="14" height="12" fill="#ead9b6" /><rect x="50" y="30" width="14" height="12" fill="#ead9b6" />
        <path d="M18 20 L74 20 L74 26 L18 26 Z" fill={wood} />
        <circle cx="26" cy="60" r="10" fill="none" strokeWidth="2.5" /><circle cx="68" cy="60" r="10" fill="none" strokeWidth="2.5" />
        <path d="M26 50 L26 70 M16 60 L36 60 M68 50 L68 70 M58 60 L78 60" />
        <path d="M80 44 L96 40" strokeWidth="2" />
      </g>;
      break;
    case 'wellsfargo':
      body = <g stroke={ink} strokeWidth="1.6">
        <rect x="20" y="22" width="60" height="46" rx="3" fill="#4a5a3a" />
        <path d="M20 34 L80 34" /><rect x="44" y="40" width="12" height="14" fill={brass} />
        <circle cx="50" cy="45" r="2" fill={ink} />
        <path d="M30 22 L30 68 M70 22 L70 68" opacity=".5" />
        <text x="50" y="31" textAnchor="middle" fontFamily="Rye, serif" fontSize="7" fill="#ead9b6" stroke="none">$ $ $</text>
      </g>;
      break;
    case 'generalstore':
      body = <g stroke={ink} strokeWidth="1.5">
        <path d="M12 30 L50 10 L88 30 Z" fill={red} />
        <rect x="18" y="30" width="64" height="42" fill={wood} />
        <path d="M18 36 L82 36" />
        {[0, 1, 2, 3].map(i => <path key={i} d={`M${18 + i * 16} 30 Q${26 + i * 16} 40 ${34 + i * 16} 30`} fill={i % 2 ? '#ead9b6' : red} />)}
        <rect x="42" y="48" width="16" height="24" fill="#3a2314" />
        <rect x="24" y="46" width="12" height="10" fill="#ead9b6" /><rect x="64" y="46" width="12" height="10" fill="#ead9b6" />
      </g>;
      break;
    case 'jail':
      body = <g stroke={ink} strokeWidth="1.5">
        <rect x="16" y="12" width="68" height="60" fill="#4b3a2c" />
        {[26, 38, 50, 62, 74].map(x => <rect key={x} x={x - 2.5} y="12" width="5" height="60" fill={steel} />)}
        <rect x="16" y="22" width="68" height="5" fill={steel} /><rect x="16" y="58" width="68" height="5" fill={steel} />
        <circle cx="80" cy="44" r="5" fill={brass} />
      </g>;
      break;
    case 'dynamite':
      body = <g stroke={ink} strokeWidth="1.5">
        {[0, 1, 2].map(i => <rect key={i} x={28 + i * 14} y="26" width="13" height="44" rx="2" fill={red} />)}
        <rect x="26" y="40" width="46" height="6" fill="#ead9b6" />
        <path d="M49 26 Q50 12 62 12 Q70 12 74 6" fill="none" strokeWidth="2" />
        <Flash x={76} y={6} r={6} />
      </g>;
      break;
    case 'barrel':
      body = <g stroke={ink} strokeWidth="1.5">
        <path d="M30 10 Q22 40 30 72 L70 72 Q78 40 70 10 Z" fill={wood} />
        <ellipse cx="50" cy="10" rx="20" ry="4" fill="#5b3a22" />
        <path d="M27 24 Q50 30 73 24 M25 56 Q50 62 75 56" stroke={steel} strokeWidth="4" fill="none" />
        <path d="M40 12 Q36 40 40 72 M60 12 Q64 40 60 72" opacity=".4" fill="none" />
      </g>;
      break;
    case 'scope':
      body = <g stroke={ink} strokeWidth="1.6">
        <path d="M8 46 L60 30 L64 42 L12 58 Z" fill={brass} />
        <path d="M60 28 L80 22 L86 42 L64 48 Z" fill={steel} />
        <circle cx="84" cy="32" r="4" fill="#9fb6c8" />
        <path d="M28 40 L30 46 M44 35 L46 41" />
      </g>;
      break;
    case 'mustang':
      body = <g stroke={ink} strokeWidth="1.5">
        <path d="M30 74 Q26 52 36 40 Q34 26 44 16 L48 8 L52 16 Q66 16 74 30 Q80 36 76 42 Q70 46 64 40 Q58 46 58 56 L62 74 Z" fill="#7a4a28" />
        <path d="M44 16 Q34 24 32 40 Q28 54 30 64" fill="none" stroke="#2b1d12" strokeWidth="4" />
        <circle cx="60" cy="26" r="1.8" fill={ink} />
        <path d="M70 34 L73 36" />
      </g>;
      break;
    case 'volcanic':
      body = <><Revolver x={46} y={40} s={1.2} /><g fill={brass} stroke={ink}>{[0, 1, 2, 3].map(i => <rect key={i} x={20 + i * 10} y="66" width="5" height="10" rx="2" />)}</g></>;
      break;
    case 'schofield':
      body = <Revolver x={50} y={38} s={1.3} />;
      break;
    case 'remington':
      body = <><Revolver x={50} y={38} s={1.3} /><path d="M20 66 L80 66" stroke={brass} strokeWidth="3" /></>;
      break;
    case 'carabine':
      body = <Rifle len={1.1} />;
      break;
    case 'winchester':
      body = <><Rifle len={1.4} /><path d="M58 56 Q62 64 56 66" stroke={ink} fill="none" strokeWidth="1.5" /></>;
      break;
  }
  return <svg viewBox="0 0 100 80" className={className} aria-hidden>{body}</svg>;
}
