import { type ReactNode, useId } from 'react';
import './island-art.css';

/**
 * A scene for each island of the kids' path: the place the adventure map shows, drawn in Leo's style — flat
 * cartoon shapes with soft gradients, one warm ink outline, light and shade. A few things move gently (waves,
 * flags, smoke, the lighthouse glow) with transform and opacity only.
 */
const INK = '#4A2C12';
const S = {
  stroke: INK,
  strokeWidth: 2.5,
  strokeLinejoin: 'round' as const,
  strokeLinecap: 'round' as const,
};
const THIN = { ...S, strokeWidth: 1.8 };

type U = (name: string) => string;

/** Gradients shared by the scenes, prefixed with the instance id. */
function Defs({ id }: { id: string }) {
  const lin = (name: string, stops: [number, string][], vertical = true) => (
    <linearGradient id={`${id}-${name}`} x1="0" y1="0" x2={vertical ? '0' : '1'} y2={vertical ? '1' : '0'}>
      {stops.map(([o, c]) => (
        <stop key={o} offset={o} stopColor={c} />
      ))}
    </linearGradient>
  );
  const rad = (name: string, stops: [number, string, number?][]) => (
    <radialGradient id={`${id}-${name}`}>
      {stops.map(([o, c, a]) => (
        <stop key={o} offset={o} stopColor={c} stopOpacity={a ?? 1} />
      ))}
    </radialGradient>
  );
  return (
    <defs>
      {lin('day', [
        [0, '#6EC6F5'],
        [1, '#D9F3FF'],
      ])}
      {lin('gold', [
        [0, '#FF9F5A'],
        [0.6, '#FFD08A'],
        [1, '#FFE9BE'],
      ])}
      {lin('dusk', [
        [0, '#4F8F86'],
        [1, '#CBE6C2'],
      ])}
      {lin('night', [
        [0, '#1C2457'],
        [1, '#5C5BA6'],
      ])}
      {lin('fire', [
        [0, '#FF7A4D'],
        [1, '#FFD69A'],
      ])}
      {lin('eve', [
        [0, '#2E2466'],
        [0.65, '#8E4F94'],
        [1, '#E58A7F'],
      ])}
      {lin('sea', [
        [0, '#41BEE0'],
        [1, '#1B78AE'],
      ])}
      {lin('seaGold', [
        [0, '#3AA6CF'],
        [1, '#1D628F'],
      ])}
      {lin('sand', [
        [0, '#FBE6AE'],
        [1, '#E2B566'],
      ])}
      {lin('grass', [
        [0, '#9BD35A'],
        [1, '#5FA83A'],
      ])}
      {lin('grassDark', [
        [0, '#6DB64A'],
        [1, '#3E8A3A'],
      ])}
      {lin('rock', [
        [0, '#A89482'],
        [1, '#76624F'],
      ])}
      {lin('mount', [
        [0, '#4A4C72'],
        [1, '#23243A'],
      ])}
      {lin('volcano', [
        [0, '#8A573A'],
        [1, '#4A2B1C'],
      ])}
      {lin('lava', [
        [0, '#FFE066'],
        [1, '#FF5A1F'],
      ])}
      {lin('wall', [
        [0, '#F6E5C2'],
        [1, '#DBBF8C'],
      ])}
      {lin('stone', [
        [0, '#D2CCC0'],
        [1, '#A39C8F'],
      ])}
      {lin('roof', [
        [0, '#F0784E'],
        [1, '#BF4526'],
      ])}
      {lin(
        'trunk',
        [
          [0, '#B07A47'],
          [1, '#7D4F2A'],
        ],
        false,
      )}
      {lin('dome', [
        [0, '#FFE08A'],
        [1, '#E0A42E'],
      ])}
      {lin('cave', [
        [0, '#120B07'],
        [1, '#3A2619'],
      ])}
      {rad('sun', [
        [0, '#FFF6C8'],
        [0.45, '#FFE27A', 0.9],
        [1, '#FFD45C', 0],
      ])}
      {rad('glow', [
        [0, '#FFE9A6', 0.95],
        [1, '#FFB347', 0],
      ])}
      {rad('lavaGlow', [
        [0, '#FFD34D', 0.9],
        [1, '#FF5A1F', 0],
      ])}
    </defs>
  );
}

const Cloud = ({ x, y, s = 1, o = 1 }: { x: number; y: number; s?: number; o?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} opacity={o}>
    <g className="ia-cloud">
      <path
        d="M0 14 C -2 4, 10 -2, 18 4 C 22 -6, 40 -6, 44 4 C 54 0, 62 8, 58 16 Z"
        fill="#fff"
        stroke="#fff"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M4 15 H56" stroke="#DCEFFA" strokeWidth="3" strokeLinecap="round" />
    </g>
  </g>
);

const Waves = ({
  y,
  from = 0,
  to = 480,
  c = '#fff',
  o = 0.55,
}: {
  y: number;
  from?: number;
  to?: number;
  c?: string;
  o?: number;
}) => {
  const d: string[] = [];
  for (let x = from + 10; x < to - 20; x += 56) d.push(`M${x} ${y} q7 -5 14 0 t14 0`);
  return (
    <path
      className="ia-waves"
      d={d.join(' ')}
      fill="none"
      stroke={c}
      strokeWidth="2.4"
      strokeLinecap="round"
      opacity={o}
    />
  );
};

const Tuft = ({ x, y, c = '#4E9A35' }: { x: number; y: number; c?: string }) => (
  <path
    d={`M${x - 8} ${y} q2 -10 5 -12 q0 6 3 8 q1 -10 5 -13 q1 8 2 11 q3 -6 7 -8 q-3 8 -2 14 Z`}
    fill={c}
    stroke={INK}
    strokeWidth="1.6"
    strokeLinejoin="round"
  />
);

const Pine = ({ x, y, s = 1, c = '#2F6B4A' }: { x: number; y: number; s?: number; c?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x="-3" y="-8" width="6" height="10" fill="#6B4426" stroke={INK} strokeWidth="1.8" />
    <path d="M0 -58 L16 -30 H9 L20 -12 H-20 L-9 -30 H-16 Z" fill={c} {...THIN} />
    <path d="M0 -58 L-9 -30 H-4 L-13 -14" fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth="3" />
  </g>
);

// ---- 1. Board island: a sandy island in a turquoise sea, a palm, a chessboard flag and a giant pawn ----
function BoardIsland({ u }: { u: U }) {
  const cells: ReactNode[] = [];
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 5; c++)
      if ((r + c) % 2)
        cells.push(
          <rect key={`${r}-${c}`} x={308 + c * 9} y={30 + r * 7} width="9" height="7" fill="#7A4A26" />,
        );
  return (
    <>
      <rect width="480" height="160" fill={u('day')} />
      <circle cx="410" cy="34" r="40" fill={u('sun')} />
      <circle cx="410" cy="34" r="15" fill="#FFE27A" stroke="#F4B83A" strokeWidth="2" />
      <Cloud x={52} y={22} s={1.1} />
      <Cloud x={226} y={14} s={0.8} o={0.9} />
      <path d="M0 98 Q60 92 120 98 T240 96 T360 98 T480 96 V160 H0 Z" fill={u('sea')} />
      <ellipse cx="236" cy="128" rx="170" ry="22" fill="#1B78AE" opacity=".35" />
      <Waves y={108} from={0} to={80} />
      <Waves y={146} from={0} to={480} o={0.4} />
      <Waves y={112} from={400} to={480} />
      <path
        d="M78 124 C 100 100, 170 92, 236 92 C 310 92, 380 102, 398 124 C 360 136, 120 138, 78 124 Z"
        fill={u('sand')}
        {...S}
      />
      <path
        d="M110 122 C 160 128, 320 130, 370 120"
        fill="none"
        stroke="#C99A4E"
        strokeWidth="2"
        opacity=".6"
      />
      {/* palm */}
      <path
        d="M150 116 C 146 90, 138 70, 126 52"
        fill="none"
        stroke={INK}
        strokeWidth="11"
        strokeLinecap="round"
      />
      <path
        d="M150 116 C 146 90, 138 70, 126 52"
        fill="none"
        stroke={u('trunk')}
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M146 100 l6 -2 M143 88 l6 -3 M139 76 l6 -3 M134 65 l5 -3"
        stroke={INK}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <g className="ia-sway" style={{ transformOrigin: '126px 52px' }}>
        <path d="M126 52 C 110 34, 86 36, 74 50 C 92 44, 108 48, 126 52 Z" fill="#4FAF4A" {...THIN} />
        <path d="M126 52 C 122 30, 104 18, 88 22 C 104 30, 114 38, 126 52 Z" fill="#62C152" {...THIN} />
        <path d="M126 52 C 136 30, 158 24, 172 32 C 154 34, 140 42, 126 52 Z" fill="#62C152" {...THIN} />
        <path d="M126 52 C 146 44, 170 50, 178 66 C 160 56, 144 54, 126 52 Z" fill="#4FAF4A" {...THIN} />
        <path d="M126 52 C 116 60, 104 74, 104 88 C 112 74, 120 64, 126 52 Z" fill="#3E9A3C" {...THIN} />
      </g>
      <circle cx="122" cy="58" r="5" fill="#8A5A30" {...THIN} />
      <circle cx="131" cy="59" r="5" fill="#7A4A26" {...THIN} />
      {/* chessboard flag */}
      <path d="M306 112 V22" stroke={INK} strokeWidth="5" strokeLinecap="round" />
      <path d="M306 112 V22" stroke="#C8A57A" strokeWidth="2" strokeLinecap="round" />
      <circle cx="306" cy="20" r="4" fill="#FFD45C" {...THIN} />
      <g className="ia-flag" style={{ transformOrigin: '308px 44px' }}>
        <rect x="308" y="30" width="45" height="28" fill="#FFF4DC" />
        {cells}
        <rect x="308" y="30" width="45" height="28" fill="none" {...S} />
      </g>
      {/* giant pawn */}
      <ellipse cx="236" cy="113" rx="26" ry="5" fill="#000" opacity=".15" />
      <path
        d="M216 112 C 216 104, 222 100, 226 98 C 222 90, 224 82, 228 78 H244 C 248 82, 250 90, 246 98 C 250 100, 256 104, 256 112 Z"
        fill="#FFFDF6"
        {...S}
      />
      <rect x="224" y="72" width="24" height="7" rx="3" fill="#FFFDF6" {...S} />
      <circle cx="236" cy="60" r="13" fill="#FFFDF6" {...S} />
      <path d="M229 55 a8 8 0 0 1 8 -6" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M244 84 C 246 92, 244 98, 240 100"
        fill="none"
        stroke="#E7DCC4"
        strokeWidth="4"
        strokeLinecap="round"
      />
      {/* beach life */}
      <g transform="translate(356 112)">
        <ellipse cx="0" cy="0" rx="9" ry="6" fill="#F25C54" {...THIN} />
        <path
          d="M-9 -2 l-6 -6 M9 -2 l6 -6 M-6 4 l-5 4 M6 4 l5 4"
          stroke={INK}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="-3" cy="-3" r="1.4" fill={INK} />
        <circle cx="3" cy="-3" r="1.4" fill={INK} />
      </g>
      <path d="M190 120 l3 -7 3 7 7 1 -5 5 2 7 -7 -3 -6 3 1 -7 -5 -5 Z" fill="#FF9F5A" {...THIN} />
      <path
        className="ia-bird"
        d="M372 54 q6 -6 12 0 q6 -6 12 0"
        fill="none"
        stroke={INK}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        className="ia-bird"
        d="M190 38 q4 -4 8 0 q4 -4 8 0"
        fill="none"
        stroke={INK}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </>
  );
}

// ---- 2. Italian bay: golden hour, pastel houses on a cliff, a striped sailboat and a lighthouse ----
function ItalianBay({ u }: { u: U }) {
  const houses: [number, number, number, string][] = [
    [26, 62, 30, '#F7C6A3'],
    [54, 54, 26, '#F3E3B5'],
    [78, 66, 28, '#E8A0A0'],
    [104, 58, 24, '#A8D5E2'],
    [40, 84, 28, '#F3E3B5'],
    [66, 88, 30, '#F7D27E'],
  ];
  return (
    <>
      <rect width="480" height="160" fill={u('gold')} />
      <circle cx="352" cy="92" r="50" fill={u('sun')} />
      <circle cx="352" cy="94" r="20" fill="#FFF1B8" />
      <path
        d="M150 98 Q210 70 270 92 Q320 76 380 94 Q430 82 480 92 V104 H150 Z"
        fill="#C98B7A"
        opacity=".55"
      />
      <Cloud x={200} y={22} s={0.9} o={0.85} />
      <Cloud x={404} y={30} s={0.7} o={0.8} />
      <rect y="100" width="480" height="60" fill={u('seaGold')} />
      <path
        d="M326 106 H378 M334 114 H370 M340 122 H364 M346 130 H358"
        stroke="#FFE7A6"
        strokeWidth="3"
        strokeLinecap="round"
        opacity=".8"
      />
      <Waves y={118} from={150} to={320} />
      <Waves y={140} from={120} to={480} o={0.4} />
      {/* cliff with houses */}
      <path d="M0 40 C 30 36, 100 34, 140 50 C 160 70, 168 100, 176 160 H0 Z" fill={u('wall')} {...S} />
      <path d="M0 116 C 50 110, 120 118, 176 132 L178 160 H0 Z" fill={u('rock')} {...S} />
      {houses.map(([x, y, w, c]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width={w} height="24" fill={c} {...THIN} />
          <path
            d={`M${x - 3} ${y} L${x + w / 2} ${y - 11} L${x + w + 3} ${y} Z`}
            fill={u('roof')}
            {...THIN}
          />
          <rect x={x + 5} y={y + 7} width="7" height="9" rx="1.5" fill="#2F5D7C" {...THIN} />
          <rect x={x + w - 12} y={y + 7} width="7" height="9" rx="1.5" fill="#2F5D7C" {...THIN} />
          <path d={`M${x + 3} ${y + 7} v9 M${x + w - 3} ${y + 7} v9`} stroke="#3E8A5A" strokeWidth="2.4" />
        </g>
      ))}
      <path d="M128 34 C 122 50, 124 76, 128 80 C 132 76, 134 50, 128 34 Z" fill="#2F6B3A" {...THIN} />
      <path d="M144 48 C 139 60, 140 80, 144 84 C 148 80, 149 60, 144 48 Z" fill="#2F6B3A" {...THIN} />
      {/* sailboat */}
      <g className="ia-bob" style={{ transformOrigin: '262px 128px' }}>
        <path d="M230 120 H296 L286 134 H240 Z" fill="#fff" {...S} />
        <path d="M232 124 H294" stroke="#E2483C" strokeWidth="4" />
        <path d="M230 120 H296 L286 134 H240 Z" fill="none" {...S} />
        <path d="M262 120 V52" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
        <path d="M264 56 L300 114 H264 Z" fill="#fff" {...S} />
        <path d="M264 74 L276 74 M264 92 L288 92 M264 108 L298 108" stroke="#E2483C" strokeWidth="5" />
        <path d="M264 56 L300 114 H264 Z" fill="none" {...S} />
        <path d="M260 60 L236 112 H260 Z" fill="#FFF4DC" {...S} />
        <path d="M262 52 l10 3 -10 4 Z" fill="#3E9A5A" {...THIN} />
      </g>
      {/* lighthouse */}
      <path d="M404 160 C 408 140, 430 132, 460 134 C 474 136, 480 144, 480 160 Z" fill={u('rock')} {...S} />
      <circle className="ia-beam" cx="440" cy="62" r="26" fill={u('glow')} />
      <path d="M428 138 L432 72 H448 L452 138 Z" fill="#FFFDF6" {...S} />
      <path d="M430 116 H450 L451 128 H429 Z M431 92 H449 L450 104 H430 Z" fill="#E2483C" />
      <path d="M428 138 L432 72 H448 L452 138 Z" fill="none" {...S} />
      <rect x="430" y="58" width="20" height="14" rx="2" fill="#FFE27A" {...S} />
      <path d="M426 58 L440 44 L454 58 Z" fill="#E2483C" {...S} />
      <rect x="424" y="70" width="32" height="5" rx="2" fill="#4A2C12" />
    </>
  );
}

// ---- 3. Cave of traps: a rocky hill in the jungle dusk, a dark cave with glowing eyes and a chest ----
function TrapCave({ u }: { u: U }) {
  return (
    <>
      <rect width="480" height="160" fill={u('dusk')} />
      <path d="M0 104 Q80 80 160 98 Q240 84 320 100 Q400 86 480 98 V160 H0 Z" fill="#7FB07A" opacity=".55" />
      <Pine x={40} y={118} s={0.8} c="#3F7A55" />
      <Pine x={430} y={112} s={0.9} c="#3F7A55" />
      <Pine x={458} y={120} s={0.7} c="#356B4A" />
      <path d="M92 160 C 100 90, 150 34, 236 30 C 320 28, 372 84, 392 160 Z" fill={u('rock')} {...S} />
      <path
        d="M150 60 l14 10 -4 14 M300 50 l-10 14 6 10 M352 104 l-14 6"
        fill="none"
        stroke={INK}
        strokeWidth="1.8"
        opacity=".5"
      />
      <path
        d="M126 96 C 150 92, 166 104, 178 100 M290 88 C 310 84, 330 96, 350 92"
        fill="none"
        stroke="#C4B3A2"
        strokeWidth="3"
        strokeLinecap="round"
        opacity=".6"
      />
      {/* cave mouth */}
      <path d="M176 160 C 176 108, 204 74, 240 74 C 278 74, 306 108, 306 160 Z" fill={u('cave')} {...S} />
      <path
        d="M196 92 L204 108 L210 90 L218 112 L226 84 L234 104 L242 80 L250 106 L258 84 L266 110 L274 90 L282 104 L288 94"
        fill={u('rock')}
      />
      <g className="ia-blink">
        <ellipse cx="226" cy="124" rx="5" ry="6" fill="#FFE066" />
        <ellipse cx="246" cy="124" rx="5" ry="6" fill="#FFE066" />
        <circle cx="227" cy="125" r="2" fill="#120B07" />
        <circle cx="247" cy="125" r="2" fill="#120B07" />
      </g>
      <g transform="translate(266 140)">
        <rect x="-14" y="-4" width="28" height="16" rx="2" fill="#B5762E" {...THIN} />
        <path d="M-14 -4 C -14 -14, 14 -14, 14 -4 Z" fill="#D49A3E" {...THIN} />
        <rect x="-3" y="-6" width="6" height="8" fill="#FFD45C" {...THIN} />
        <path className="ia-twinkle" d="M18 -16 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z" fill="#FFF3B0" />
      </g>
      {/* torch */}
      <path d="M160 160 L166 104" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <path d="M160 160 L166 104" stroke="#8A5A30" strokeWidth="3" strokeLinecap="round" />
      <circle className="ia-beam" cx="166" cy="94" r="22" fill={u('glow')} />
      <path
        className="ia-flame"
        d="M166 80 C 174 90, 174 100, 166 104 C 158 100, 158 90, 166 80 Z"
        fill="#FF8A2B"
        {...THIN}
        style={{ transformOrigin: '166px 104px' }}
      />
      <path d="M166 90 C 170 96, 169 100, 166 102 C 163 100, 162 96, 166 90 Z" fill="#FFE066" />
      {/* web and spider */}
      <path
        d="M312 70 L344 70 M312 70 L340 92 M312 70 L320 100 M318 78 Q328 76 336 72 M316 86 Q328 84 340 84 M316 94 Q324 92 330 88"
        fill="none"
        stroke="#fff"
        strokeWidth="1.3"
        opacity=".8"
      />
      <path d="M332 82 V96" stroke="#fff" strokeWidth="1" />
      <circle cx="332" cy="99" r="4" fill="#2A1C14" />
      {/* mushrooms, sign */}
      <g transform="translate(112 146)">
        <rect x="-3" y="-8" width="6" height="12" rx="2" fill="#FFF4DC" {...THIN} />
        <path d="M-12 -8 C -12 -20, 12 -20, 12 -8 Z" fill="#E2483C" {...THIN} />
        <circle cx="-4" cy="-13" r="2" fill="#fff" />
        <circle cx="5" cy="-12" r="1.6" fill="#fff" />
      </g>
      <g transform="translate(348 148)">
        <rect x="-3" y="-6" width="5" height="10" rx="2" fill="#FFF4DC" {...THIN} />
        <path d="M-9 -6 C -9 -15, 8 -15, 8 -6 Z" fill="#E2483C" {...THIN} />
        <circle cx="-2" cy="-10" r="1.6" fill="#fff" />
      </g>
      <g transform="translate(400 126)">
        <path d="M0 34 V0" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        <path d="M0 34 V0" stroke="#A8743E" strokeWidth="2.5" />
        <path d="M-20 -14 L20 -14 L24 -2 L-16 -2 Z" fill="#D9A066" {...THIN} />
        <text x="2" y="-4" textAnchor="middle" fontSize="12" fontWeight="900" fill="#B23A1E">
          !
        </text>
      </g>
      <Tuft x={96} y={160} c="#4E9A35" />
      <Tuft x={322} y={160} c="#4E9A35" />
      <Tuft x={376} y={160} c="#5FA83A" />
    </>
  );
}

// ---- 4. Black mountain: a night sky with stars and a moon, snowy peaks, a black flag, pines ----
function BlackMountain({ u }: { u: U }) {
  const stars: [number, number, number][] = [
    [30, 20, 1.6],
    [80, 40, 1.2],
    [130, 16, 1.8],
    [170, 50, 1.1],
    [330, 18, 1.4],
    [380, 52, 1.2],
    [420, 26, 1.7],
    [460, 60, 1.1],
    [60, 70, 1],
    [292, 40, 1.2],
  ];
  return (
    <>
      <rect width="480" height="160" fill={u('night')} />
      {stars.map(([x, y, r]) => (
        <circle key={`${x}-${y}`} className="ia-star" cx={x} cy={y} r={r} fill="#fff" />
      ))}
      <circle cx="410" cy="34" r="30" fill={u('sun')} opacity=".45" />
      <circle cx="410" cy="34" r="15" fill="#FFF3C4" {...THIN} />
      <circle cx="404" cy="30" r="3.5" fill="#EADBA6" />
      <circle cx="415" cy="39" r="2.5" fill="#EADBA6" />
      <circle cx="414" cy="27" r="1.8" fill="#EADBA6" />
      <path
        d="M0 120 L60 70 L110 104 L170 60 L210 96 L260 70 L320 110 L380 66 L440 100 L480 84 V160 H0 Z"
        fill="#3B3F6E"
      />
      <path d="M80 160 L240 24 L300 80 L330 60 L420 160 Z" fill={u('mount')} {...S} />
      <path d="M240 24 L268 50 L258 48 L250 58 L240 48 L230 60 L222 50 L212 52 Z" fill="#F4F6FF" {...THIN} />
      <path d="M330 60 L350 82 L340 80 L334 88 L326 78 L314 82 Z" fill="#F4F6FF" {...THIN} />
      <path d="M240 24 V4" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M240 24 V4" stroke="#C8A57A" strokeWidth="1" />
      <g className="ia-flag" style={{ transformOrigin: '241px 11px' }}>
        <path d="M241 4 H268 L262 11 L268 18 H241 Z" fill="#1A1A24" {...THIN} />
        <path d="M249 15 H259 L258 11 L261 7 L257 9 L254 5 L251 9 L247 7 L250 11 Z" fill="#FFD45C" />
      </g>
      <g className="ia-cloud" opacity=".75">
        <path
          d="M150 104 C 160 94, 186 96, 192 104 C 210 100, 226 108, 220 116 H146 C 138 112, 142 104, 150 104 Z"
          fill="#9C9CD6"
        />
      </g>
      <g className="ia-cloud" opacity=".6">
        <path
          d="M320 92 C 330 84, 350 86, 356 92 C 370 90, 380 98, 374 104 H316 C 310 100, 312 92, 320 92 Z"
          fill="#9C9CD6"
        />
      </g>
      <path d="M0 160 V136 Q60 124 120 134 Q200 120 280 136 Q360 124 480 134 V160 Z" fill="#1E3A34" />
      <Pine x={34} y={150} s={0.95} c="#24563F" />
      <Pine x={64} y={156} s={0.75} c="#2F6B4A" />
      <Pine x={120} y={152} s={0.6} c="#24563F" />
      <Pine x={384} y={154} s={0.8} c="#24563F" />
      <Pine x={420} y={150} s={1} c="#2F6B4A" />
      <Pine x={456} y={156} s={0.7} c="#24563F" />
    </>
  );
}

// ---- 5. The f7 volcano: a fiery sky, a volcano with lava and smoke, a sign, jungle leaves ----
function F7Volcano({ u }: { u: U }) {
  return (
    <>
      <rect width="480" height="160" fill={u('fire')} />
      <path d="M0 110 Q90 94 180 106 Q300 92 480 106 V160 H0 Z" fill="#C56A4A" opacity=".5" />
      <g transform="translate(0 12)">
        <g className="ia-smoke">
          <circle cx="236" cy="28" r="14" fill="#B8AFA8" {...THIN} />
          <circle cx="254" cy="18" r="18" fill="#CFC8C2" {...THIN} />
          <circle cx="278" cy="14" r="13" fill="#E2DDD8" {...THIN} />
          <circle cx="296" cy="20" r="9" fill="#EEE9E4" {...THIN} />
        </g>
      </g>
      <circle cx="244" cy="50" r="44" fill={u('lavaGlow')} />
      <path d="M110 160 L210 50 C 220 44, 270 44, 280 50 L380 160 Z" fill={u('volcano')} {...S} />
      <path
        d="M210 50 C 222 60, 236 54, 244 60 C 254 52, 266 60, 280 50 C 270 44, 222 44, 210 50 Z"
        fill="#FF6A2B"
        {...THIN}
      />
      <path
        d="M232 56 C 226 80, 238 94, 228 120 C 222 136, 230 150, 226 160 H244 C 248 140, 240 126, 248 108 C 254 92, 246 76, 252 58 Z"
        fill={u('lava')}
        {...THIN}
      />
      <path
        d="M268 54 C 276 72, 272 84, 286 100 C 294 110, 292 124, 300 136 L310 136 C 300 118, 304 104, 294 90 C 284 76, 286 66, 278 52 Z"
        fill={u('lava')}
        {...THIN}
      />
      <path
        d="M236 70 C 234 86, 240 96, 236 112"
        fill="none"
        stroke="#FFF3A6"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle className="ia-spark" cx="226" cy="40" r="3" fill="#FFB347" />
      <circle className="ia-spark ia-d2" cx="262" cy="36" r="2.4" fill="#FFE066" />
      <circle className="ia-spark ia-d3" cx="246" cy="30" r="2" fill="#FF7A4D" />
      <path d="M150 130 l18 -6 8 8 -10 8 Z M330 128 l14 2 4 10 -14 2 Z" fill="#6B4A34" {...THIN} />
      {/* sign */}
      <g transform="translate(372 110)">
        <path d="M-12 50 V6 M12 50 V6" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        <path d="M-12 50 V6 M12 50 V6" stroke="#A8743E" strokeWidth="2.5" />
        <rect x="-28" y="-14" width="56" height="26" rx="4" fill="#E9C38A" {...S} />
        <text x="0" y="6" textAnchor="middle" fontSize="18" fontWeight="900" fill="#B23A1E">
          f7
        </text>
      </g>
      {/* jungle leaves */}
      <path d="M0 160 C 10 120, 40 104, 76 108 C 60 126, 40 146, 30 160 Z" fill="#3FAE5A" {...S} />
      <path d="M8 156 C 26 136, 44 122, 70 112" fill="none" stroke="#2C7F40" strokeWidth="2" />
      <path d="M44 160 C 56 132, 88 120, 110 126 C 96 140, 80 152, 74 160 Z" fill="#56C36A" {...S} />
      <path d="M480 160 C 474 124, 446 106, 412 110 C 430 128, 446 146, 452 160 Z" fill="#3FAE5A" {...S} />
      <path d="M474 156 C 460 136, 444 124, 418 114" fill="none" stroke="#2C7F40" strokeWidth="2" />
    </>
  );
}

// ---- 6. Spanish castle: a sunny sky, green hills, a road to a castle with red cones and flags, orange trees ----
function SpanishCastle({ u }: { u: U }) {
  const tower = (x: number, y: number, h: number) => (
    <g>
      <rect x={x} y={y} width="30" height={h} fill={u('wall')} {...S} />
      <path d={`M${x - 4} ${y} L${x + 15} ${y - 30} L${x + 34} ${y} Z`} fill={u('roof')} {...S} />
      <path d={`M${x + 15} ${y - 30} V${y - 44}`} stroke={INK} strokeWidth="2" />
      <g className="ia-flag" style={{ transformOrigin: `${x + 16}px ${y - 40}px` }}>
        <path d={`M${x + 16} ${y - 44} H${x + 32} V${y - 34} H${x + 16} Z`} fill="#FFD45C" {...THIN} />
        <path
          d={`M${x + 16} ${y - 41} H${x + 32} M${x + 16} ${y - 37} H${x + 32}`}
          stroke="#E2483C"
          strokeWidth="1.8"
        />
      </g>
      <rect x={x + 11} y={y + 12} width="8" height="12" rx="4" fill="#4A2C12" />
    </g>
  );
  return (
    <>
      <rect width="480" height="160" fill={u('day')} />
      <circle cx="70" cy="34" r="40" fill={u('sun')} />
      <circle cx="70" cy="34" r="15" fill="#FFE27A" stroke="#F4B83A" strokeWidth="2" />
      <Cloud x={340} y={20} s={1} />
      <Cloud x={150} y={30} s={0.7} o={0.85} />
      <path d="M0 110 Q100 80 200 100 Q300 84 480 104 V160 H0 Z" fill="#A9D46A" />
      <path d="M0 160 V126 Q120 106 240 118 Q360 106 480 124 V160 Z" fill={u('grass')} {...S} />
      <path
        d="M240 160 C 236 146, 250 136, 240 124"
        fill="none"
        stroke="#F3D9A4"
        strokeWidth="16"
        strokeLinecap="round"
      />
      <path
        d="M240 160 C 236 146, 250 136, 240 124"
        fill="none"
        stroke="#E8C482"
        strokeWidth="2"
        strokeDasharray="4 8"
      />
      {/* castle */}
      <rect x="186" y="74" width="108" height="50" fill={u('wall')} {...S} />
      <path
        d="M186 74 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8"
        fill={u('wall')}
        {...S}
      />
      <path d="M226 124 V104 C 226 92, 254 92, 254 104 V124 Z" fill="#5C3A1E" {...S} />
      <path
        d="M232 98 V124 M240 95 V124 M248 98 V124 M228 108 H252 M227 116 H253"
        stroke="#B08A5A"
        strokeWidth="1.6"
      />
      {tower(160, 64, 60)}
      {tower(290, 64, 60)}
      {tower(225, 50, 24)}
      <path
        d="M196 90 h10 M272 90 h10 M200 110 h8 M276 108 h8"
        stroke="#CFAE76"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* orange trees */}
      {[
        [94, 124],
        [372, 126],
        [414, 132],
      ].map(([x, y]) => (
        <g key={x}>
          <rect x={(x as number) - 3} y={(y as number) - 12} width="6" height="14" fill="#7D4F2A" {...THIN} />
          <circle cx={x} cy={(y as number) - 22} r="16" fill="#3E9A3C" {...THIN} />
          <circle cx={(x as number) - 6} cy={(y as number) - 26} r="3" fill="#FF9F2E" />
          <circle cx={(x as number) + 6} cy={(y as number) - 20} r="3" fill="#FF9F2E" />
          <circle cx={(x as number) + 2} cy={(y as number) - 30} r="2.6" fill="#FF9F2E" />
          <circle cx={(x as number) - 8} cy={(y as number) - 16} r="2.6" fill="#FF9F2E" />
        </g>
      ))}
      <Tuft x={150} y={156} />
      <Tuft x={330} y={154} />
    </>
  );
}

// ---- 7. Caro-Kann fortress: grey walls and round towers on a hill, blue banners, a river with a bridge ----
function Fortress({ u }: { u: U }) {
  const round = (x: number, h: number) => (
    <g>
      <rect x={x} y={124 - h} width="34" height={h} fill={u('stone')} {...S} />
      <path
        d={`M${x - 3} ${124 - h} h40 v-9 h-7 v5 h-6 v-5 h-7 v5 h-6 v-5 h-7 v5 h-7 Z`}
        fill={u('stone')}
        {...S}
      />
      <path
        d={`M${x + 4} ${132 - h} h26 M${x + 4} ${144 - h} h26 M${x + 12} ${124 - h} v8 M${x + 22} ${132 - h} v12`}
        stroke="#8C8578"
        strokeWidth="1.6"
      />
      <rect x={x + 13} y={140 - h} width="8" height="12" rx="4" fill="#3A2A1E" />
    </g>
  );
  return (
    <>
      <rect width="480" height="160" fill={u('day')} />
      <Cloud x={40} y={22} s={0.9} />
      <Cloud x={380} y={16} s={1.1} />
      <path d="M0 96 L50 60 L90 84 L140 50 L190 86 L480 86 V160 H0 Z" fill="#9FB2C8" opacity=".7" />
      <path d="M0 112 Q120 84 240 92 Q360 84 480 108 V160 H0 Z" fill={u('grass')} {...S} />
      {/* walls */}
      <rect x="150" y="84" width="180" height="40" fill={u('stone')} {...S} />
      <path
        d="M150 84 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8 h12 v-8 h12 v8"
        fill={u('stone')}
        {...S}
      />
      <path
        d="M154 96 H326 M154 110 H326 M170 84 V96 M200 84 V96 M232 84 V96 M290 84 V96 M186 96 V110 M218 96 V110 M274 96 V110 M306 96 V110"
        stroke="#8C8578"
        strokeWidth="1.6"
      />
      <rect x="214" y="40" width="52" height="46" fill={u('stone')} {...S} />
      <path
        d="M210 40 h60 v-9 h-8 v5 h-8 v-5 h-8 v5 h-8 v-5 h-8 v5 h-8 v-5 h-12 Z"
        fill={u('stone')}
        {...S}
      />
      <rect x="235" y="54" width="10" height="14" rx="5" fill="#3A2A1E" />
      <path d="M240 31 V10" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
      <g className="ia-flag" style={{ transformOrigin: '241px 16px' }}>
        <path d="M241 10 H262 L257 16 L262 22 H241 Z" fill="#3D7BD9" {...THIN} />
        <circle cx="249" cy="16" r="3" fill="#fff" />
      </g>
      {round(118, 64)}
      {round(328, 64)}
      <path d="M222 124 V104 C 222 92, 258 92, 258 104 V124 Z" fill="#3A2A1E" {...S} />
      {[192, 274].map((x) => (
        <g key={x} transform={`translate(${x} 96)`}>
          <path d="M0 0 H16 V7 C 16 15, 8 19, 8 19 C 8 19, 0 15, 0 7 Z" fill="#3D7BD9" {...THIN} />
          <path d="M8 3 V15 M3 8 H13" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      ))}
      {/* river and bridge */}
      <path
        d="M0 150 C 80 134, 160 140, 240 136 C 320 132, 400 142, 480 134 V160 H0 Z"
        fill={u('sea')}
        {...S}
      />
      <Waves y={150} from={0} to={480} o={0.5} />
      <path
        d="M212 140 C 224 128, 256 128, 268 140"
        fill="none"
        stroke={INK}
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        d="M212 140 C 224 128, 256 128, 268 140"
        fill="none"
        stroke="#B08A5A"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d="M222 124 V134 M258 124 V134" stroke={INK} strokeWidth="2" />
      <Tuft x={70} y={130} />
      <Tuft x={420} y={128} />
    </>
  );
}

// ---- 8. Morphy's school: a twilight sky, an opera house with a golden dome, lit windows, lamps, red carpet ----
function OperaHouse({ u }: { u: U }) {
  const stars: [number, number][] = [
    [30, 18],
    [70, 40],
    [120, 14],
    [380, 20],
    [420, 44],
    [460, 16],
    [340, 50],
  ];
  const lamp = (x: number) => (
    <g>
      <circle className="ia-beam" cx={x} cy="92" r="18" fill={u('glow')} />
      <path d={`M${x} 150 V96`} stroke={INK} strokeWidth="4" strokeLinecap="round" />
      <path d={`M${x} 150 V96`} stroke="#3A3A4A" strokeWidth="2" />
      <path d={`M${x - 7} 96 H${x + 7} L${x + 4} 84 H${x - 4} Z`} fill="#FFE27A" {...THIN} />
      <path d={`M${x - 6} 84 L${x} 78 L${x + 6} 84`} fill="#3A3A4A" {...THIN} />
    </g>
  );
  return (
    <>
      <rect width="480" height="160" fill={u('eve')} />
      {stars.map(([x, y]) => (
        <circle key={`${x}-${y}`} className="ia-star" cx={x} cy={y} r="1.5" fill="#fff" />
      ))}
      <path
        d="M0 120 H40 V96 H70 V110 H96 V90 H120 V120 H360 V100 H388 V84 H410 V106 H440 V94 H480 V160 H0 Z"
        fill="#3B2A5E"
        opacity=".75"
      />
      {/* dome */}
      <rect x="206" y="30" width="68" height="14" fill="#F4E3C1" {...S} />
      <path d="M204 32 C 204 -2, 276 -2, 276 32 Z" fill={u('dome')} {...S} />
      <path
        d="M222 32 C 224 16, 234 9, 240 8 M258 32 C 256 16, 246 9, 240 8 M240 8 V32"
        fill="none"
        stroke="#C58A1E"
        strokeWidth="2"
      />
      <path
        d="M214 22 C 218 14, 224 10, 230 8"
        fill="none"
        stroke="#FFF3C4"
        strokeWidth="3"
        strokeLinecap="round"
        opacity=".7"
      />
      {/* facade */}
      <rect x="140" y="54" width="200" height="14" fill="#F4E3C1" {...S} />
      <path d="M150 54 L240 30 L330 54 Z" fill="#F7EBD0" {...S} />
      <circle cx="240" cy="44" r="6" fill="#FFE27A" {...THIN} />
      <rect x="146" y="68" width="188" height="64" fill={u('wall')} {...S} />
      {[162, 192, 222, 252, 282, 312].map((x) => (
        <g key={x}>
          <path d={`M${x} 128 V84 C ${x} 76, ${x + 16} 76, ${x + 16} 84 V128 Z`} fill="#FFD46B" {...THIN} />
          <path d={`M${x + 8} 78 V128 M${x} 100 H${x + 16}`} stroke="#E0A42E" strokeWidth="1.6" />
        </g>
      ))}
      {[154, 184, 214, 244, 274, 304, 334].map((x) => (
        <rect key={x} x={x - 4} y="70" width="8" height="62" fill="#FFF8E8" {...THIN} />
      ))}
      <rect x="132" y="132" width="216" height="8" fill="#E9D7B0" {...S} />
      <rect x="124" y="140" width="232" height="8" fill="#DCC59A" {...S} />
      <path d="M222 148 L218 160 H262 L258 148 Z" fill="#D7263D" {...THIN} />
      <path d="M226 132 H254 V148 H226 Z" fill="#D7263D" />
      {lamp(100)}
      {lamp(380)}
      {/* poster with a knight */}
      <g transform="translate(430 120)">
        <rect x="-18" y="-26" width="36" height="44" rx="3" fill="#FFF4DC" {...S} />
        <path
          d="M-6 10 H8 L6 4 C 10 -2, 8 -10, 2 -14 L-2 -18 L-4 -12 C -10 -8, -12 0, -6 0 L-2 -2 L-6 10 Z"
          fill="#2E2E3A"
        />
        <path d="M-14 -24 H14" stroke="#D7263D" strokeWidth="3" />
      </g>
      <path d="M0 160 V150 H480 V160 Z" fill="#2A2040" />
    </>
  );
}

const SCENES = [
  BoardIsland,
  ItalianBay,
  TrapCave,
  BlackMountain,
  F7Volcano,
  SpanishCastle,
  Fortress,
  OperaHouse,
];

/** The picture of island `k` (0-based), drawn across the top of its card. */
export function IslandArt({ k }: { k: number }) {
  const id = `ia${useId().replace(/:/g, '')}`;
  const u: U = (name) => `url(#${id}-${name})`;
  const Scene = SCENES[k % SCENES.length] as (p: { u: U }) => React.JSX.Element;
  return (
    <svg className="isl-art" viewBox="0 0 480 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <Defs id={id} />
      <Scene u={u} />
    </svg>
  );
}
