// Retratos originais desenhados em SVG, estilo gravura sépia.
type Hat = 'cowboy' | 'bowler' | 'sombrero' | 'top' | 'none' | 'flat';
type Hair = 'short' | 'long' | 'bun' | 'none' | 'braid';
type Facial = 'none' | 'mustache' | 'beard' | 'goatee' | 'handlebar' | 'stubble';
interface Look {
  skin: string; hat: Hat; hatColor: string; hair: Hair; hairColor: string; facial: Facial;
  coat: string; scarf?: string; patch?: boolean; bg: string; fem?: boolean; scar?: boolean; glasses?: boolean; feather?: boolean;
}

const LOOKS: Record<string, Look> = {
  barnaby: { skin: '#d9a679', hat: 'cowboy', hatColor: '#5b3a22', hair: 'short', hairColor: '#3b2414', facial: 'beard', coat: '#6d4a2b', scarf: '#9e2a1e', bg: '#b88a52' },
  ace: { skin: '#e2b48c', hat: 'flat', hatColor: '#222', hair: 'short', hairColor: '#111', facial: 'mustache', coat: '#2c2c34', scarf: '#c8963e', bg: '#7d6a8a' },
  belle: { skin: '#eec39d', hat: 'cowboy', hatColor: '#7a2f22', hair: 'long', hairColor: '#8a3b1a', facial: 'none', coat: '#5a6b44', bg: '#c69a5e', fem: true },
  forastero: { skin: '#b97f56', hat: 'sombrero', hatColor: '#c9a263', hair: 'short', hairColor: '#1d140c', facial: 'mustache', coat: '#7b3d24', scarf: '#2f5d6b', bg: '#d0a15e' },
  jed: { skin: '#e7bb93', hat: 'bowler', hatColor: '#3a2b20', hair: 'short', hairColor: '#7a5532', facial: 'stubble', coat: '#4b3b2c', bg: '#a6865c' },
  gaston: { skin: '#f0caa6', hat: 'top', hatColor: '#1e1a1a', hair: 'short', hairColor: '#2a2a2a', facial: 'handlebar', coat: '#3b2c4a', scarf: '#ead9b6', bg: '#8a7a96' },
  kip: { skin: '#d79f72', hat: 'flat', hatColor: '#7a5a34', hair: 'short', hairColor: '#b5874a', facial: 'beard', coat: '#5b4830', bg: '#9a8458' },
  lou: { skin: '#e9b98f', hat: 'cowboy', hatColor: '#d8c39a', hair: 'short', hairColor: '#c99a4b', facial: 'none', coat: '#7a5232', scarf: '#3e6688', bg: '#c2a26a' },
  silas: { skin: '#cf9a70', hat: 'cowboy', hatColor: '#2a1d14', hair: 'long', hairColor: '#2a1d14', facial: 'stubble', coat: '#3e3226', scarf: '#5a1c16', bg: '#8f6c46', scar: true },
  diego: { skin: '#b07450', hat: 'sombrero', hatColor: '#6b4a2a', hair: 'short', hairColor: '#120c08', facial: 'goatee', coat: '#4a5a3a', bg: '#bf8f55' },
  hattie: { skin: '#f1c9a3', hat: 'cowboy', hatColor: '#4a6b55', hair: 'braid', hairColor: '#d6a24c', facial: 'none', coat: '#6b3f2a', bg: '#9fb08a', fem: true, feather: true },
  mercer: { skin: '#e8c2a0', hat: 'bowler', hatColor: '#4a3a2c', hair: 'short', hairColor: '#cfc6b8', facial: 'mustache', coat: '#2f3a44', bg: '#9aa3a0', glasses: true },
  cutter: { skin: '#caa184', hat: 'cowboy', hatColor: '#151110', hair: 'none', hairColor: '#111', facial: 'goatee', coat: '#1d1a18', scarf: '#9e2a1e', bg: '#6e5446', patch: true },
  dolly: { skin: '#f3cfb0', hat: 'none', hatColor: '#000', hair: 'bun', hairColor: '#5c2a1a', facial: 'none', coat: '#8a2a3a', scarf: '#ead9b6', bg: '#c58c7c', fem: true, feather: true },
  buzzard: { skin: '#c99a76', hat: 'flat', hatColor: '#3d2d22', hair: 'long', hairColor: '#8a8478', facial: 'beard', coat: '#3b3024', bg: '#7a6650' },
  rawlins: { skin: '#f0c49b', hat: 'cowboy', hatColor: '#8a5a33', hair: 'short', hairColor: '#e0b060', facial: 'none', coat: '#3e6688', scarf: '#c8963e', bg: '#c9a46c' },
};
const ORDER = Object.keys(LOOKS);

export const AVATAR_COUNT = 16;

/** Retrato de personagem (por id) ou avatar (por número). */
export function Portrait({ character, avatar, size = 64, className = '', dead = false }: { character?: string; avatar?: number; size?: number; className?: string; dead?: boolean }) {
  const key = character ?? ORDER[(avatar ?? 0) % ORDER.length];
  const L = LOOKS[key] ?? LOOKS.barnaby;
  // avatares usam paleta de fundo diferente para não confundir com personagens
  const bg = character ? L.bg : ['#7a4a2a', '#4f5f3a', '#5a4a6a', '#3e5a6b', '#7a3a32', '#6b5a32'][(avatar ?? 0) % 6];
  const ink = '#2b1d12';
  const uid = `p${key}${avatar ?? ''}`;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} style={dead ? { filter: 'grayscale(1) brightness(.7)' } : undefined} aria-hidden>
      <defs>
        <radialGradient id={uid} cx="50%" cy="35%" r="70%">
          <stop offset="0" stopColor="#f3e3c3" />
          <stop offset="1" stopColor={bg} />
        </radialGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${uid})`} />
      {/* raios de sol no fundo, como cartaz antigo */}
      <g opacity=".12" stroke={ink} strokeWidth="1">
        {Array.from({ length: 12 }, (_, i) => <line key={i} x1="50" y1="40" x2={50 + 80 * Math.cos(i * Math.PI / 6)} y2={40 + 80 * Math.sin(i * Math.PI / 6)} />)}
      </g>
      {(L.hair === 'long' || L.hair === 'braid') && <path d="M30 42 Q28 75 36 86 L64 86 Q72 75 70 42 Z" fill={L.hairColor} stroke={ink} strokeWidth="1.2" />}
      {/* ombros e casaco */}
      <path d="M8 100 Q12 74 50 71 Q88 74 92 100 Z" fill={L.coat} stroke={ink} strokeWidth="1.4" />
      <path d="M38 73 L50 92 L62 73" fill="none" stroke={ink} strokeWidth="1.2" opacity=".6" />
      <rect x="44" y="62" width="12" height="12" fill={L.skin} stroke={ink} strokeWidth="1.2" />
      {L.scarf && <path d="M37 72 Q50 82 63 72 L58 86 Q50 80 42 86 Z" fill={L.scarf} stroke={ink} strokeWidth="1.2" />}
      {L.hair === 'braid' && <path d="M66 55 Q74 70 68 88" stroke={L.hairColor} strokeWidth="6" fill="none" strokeLinecap="round" />}
      {/* rosto */}
      <ellipse cx="32.5" cy="50" rx="3" ry="5" fill={L.skin} stroke={ink} strokeWidth="1.1" />
      <ellipse cx="67.5" cy="50" rx="3" ry="5" fill={L.skin} stroke={ink} strokeWidth="1.1" />
      <path d="M33 44 Q33 30 50 30 Q67 30 67 44 L66 56 Q62 70 50 71 Q38 70 34 56 Z" fill={L.skin} stroke={ink} strokeWidth="1.4" />
      {/* sombra lateral para volume */}
      <path d="M60 36 Q67 44 65 56 Q62 66 54 70 Q62 58 60 36" fill={ink} opacity=".12" />
      {L.hair === 'short' && <path d="M33 44 Q32 31 50 30 Q68 31 67 44 Q62 36 50 36 Q38 36 33 44" fill={L.hairColor} stroke={ink} strokeWidth="1" />}
      {L.hair === 'bun' && <><circle cx="50" cy="24" r="8" fill={L.hairColor} stroke={ink} strokeWidth="1.2" /><path d="M33 46 Q31 29 50 29 Q69 29 67 46 Q63 35 50 35 Q37 35 33 46" fill={L.hairColor} stroke={ink} strokeWidth="1.1" /></>}
      {(L.hair === 'long' || L.hair === 'braid') && <path d="M33 47 Q31 30 50 30 Q69 30 67 47 Q60 36 50 37 Q40 36 33 47" fill={L.hairColor} stroke={ink} strokeWidth="1.1" />}
      {/* olhos e sobrancelhas */}
      <path d="M39 44 Q43 42 46 44" stroke={ink} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M54 44 Q57 42 61 44" stroke={ink} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <ellipse cx="43" cy="48" rx="1.6" ry={L.fem ? 1.8 : 1.3} fill={ink} />
      {L.patch
        ? <><path d="M30 42 L70 38" stroke={ink} strokeWidth="1" /><ellipse cx="57" cy="47.5" rx="5" ry="4" fill={ink} /></>
        : <ellipse cx="57" cy="48" rx="1.6" ry={L.fem ? 1.8 : 1.3} fill={ink} />}
      {L.fem && <><path d="M40 46.5 l-1.5 -1.2 M60 46.5 l1.5 -1.2" stroke={ink} strokeWidth="1" /></>}
      {L.glasses && <g fill="none" stroke={ink} strokeWidth="1.1"><circle cx="43" cy="48" r="4.2" /><circle cx="57" cy="48" r="4.2" /><path d="M47.2 48 L52.8 48" /></g>}
      {/* nariz e boca */}
      <path d="M50 49 Q48 56 50 58 Q52 58 53 57" stroke={ink} strokeWidth="1.2" fill="none" strokeLinecap="round" />
      {L.fem ? <path d="M45 63 Q50 66 55 63 Q50 64.5 45 63" fill="#9e3a2e" stroke="#7a2a20" strokeWidth=".8" />
        : <path d="M45 63.5 Q50 65 55 63.5" stroke={ink} strokeWidth="1.2" fill="none" strokeLinecap="round" />}
      {L.scar && <path d="M58 52 L63 60 M59 55 L61 54 M60.5 57.5 L62.5 56.5" stroke="#8a3a2a" strokeWidth="1" />}
      {L.facial === 'stubble' && <path d="M36 58 Q40 70 50 71 Q60 70 64 58" fill={ink} opacity=".15" />}
      {L.facial === 'beard' && <path d="M34 54 Q36 74 50 78 Q64 74 66 54 Q62 64 56 62 Q50 60 44 62 Q38 64 34 54" fill={L.hairColor} stroke={ink} strokeWidth="1.1" />}
      {L.facial === 'goatee' && <path d="M46 65 Q50 75 54 65 Q50 67 46 65" fill={L.hairColor} stroke={ink} strokeWidth="1" />}
      {(L.facial === 'mustache' || L.facial === 'beard' || L.facial === 'goatee') && <path d="M42 61 Q46 57.5 50 59.5 Q54 57.5 58 61 Q54 60.5 50 61.5 Q46 60.5 42 61" fill={L.hairColor} stroke={ink} strokeWidth="1" />}
      {L.facial === 'handlebar' && <path d="M38 58 Q40 62 44 60 Q47 57.5 50 59.5 Q53 57.5 56 60 Q60 62 62 58 Q61 63 56 62.5 Q53 61 50 61.5 Q47 61 44 62.5 Q39 63 38 58" fill={L.hairColor} stroke={ink} strokeWidth="1" />}
      {/* chapéus */}
      {L.hat === 'cowboy' && <g stroke={ink} strokeWidth="1.4">
        <path d="M14 36 Q30 42 50 41 Q70 42 86 36 Q80 31 66 32 L64 18 Q57 13 50 17 Q43 13 36 18 L34 32 Q20 31 14 36 Z" fill={L.hatColor} />
        <path d="M34.5 30 Q50 33 65.5 30 L65.8 33 Q50 36 34.2 33 Z" fill={ink} opacity=".55" />
        {L.feather && <path d="M64 30 Q76 18 72 8 Q68 18 63 28" fill="#ead9b6" stroke={ink} strokeWidth="1" />}
      </g>}
      {L.hat === 'sombrero' && <g stroke={ink} strokeWidth="1.4">
        <ellipse cx="50" cy="35" rx="44" ry="8" fill={L.hatColor} />
        <path d="M36 35 Q36 12 50 10 Q64 12 64 35 Z" fill={L.hatColor} />
        <path d="M36.5 30 L63.5 30" stroke="#9e2a1e" strokeWidth="3" />
        <path d="M10 35 Q50 46 90 35" fill="none" opacity=".5" />
      </g>}
      {L.hat === 'bowler' && <g stroke={ink} strokeWidth="1.4">
        <path d="M26 36 Q50 42 74 36 Q72 33 66 33 Q66 16 50 16 Q34 16 34 33 Q28 33 26 36 Z" fill={L.hatColor} />
        <path d="M34 31 Q50 34 66 31" stroke="#6b4a2a" strokeWidth="2.5" fill="none" />
      </g>}
      {L.hat === 'top' && <g stroke={ink} strokeWidth="1.4">
        <path d="M24 36 Q50 41 76 36 Q74 33 65 33 L63 8 L37 8 L35 33 Q26 33 24 36 Z" fill={L.hatColor} />
        <rect x="36" y="27" width="28" height="4" fill="#8a2a3a" />
      </g>}
      {L.hat === 'flat' && <g stroke={ink} strokeWidth="1.4">
        <path d="M20 35 Q50 40 80 35 Q76 31 66 31 L65 20 Q50 16 35 20 L34 31 Q24 31 20 35 Z" fill={L.hatColor} />
        <path d="M34.5 28 Q50 30.5 65.5 28" stroke={ink} strokeWidth="2" opacity=".5" fill="none" />
      </g>}
      {L.hat === 'none' && L.feather && <path d="M58 26 Q70 12 66 4 Q62 14 56 24" fill="#c8963e" stroke={ink} strokeWidth="1" />}
      <rect x="1" y="1" width="98" height="98" fill="none" stroke={ink} strokeWidth="2" />
    </svg>
  );
}
