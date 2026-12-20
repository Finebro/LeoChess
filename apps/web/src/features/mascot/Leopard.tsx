import { useEffect, useId, useRef, useState } from 'react';
import { t } from '../../i18n';
import { freshBeat, MOMENT_MS, type Moment, type Mood, useMascot } from './mascot';
import './leopard.css';

/** How long the «окей» gesture lasts; the CSS animations use the same duration. */
export const OK_MS = MOMENT_MS.ok;

/** Leo waves hello once per visit, the first time he appears. */
let greeted = false;

/** Moments from the shared mood that this Leo has not played yet, starting from when he appeared. */
export function useFreshBeat(onBeat: (kind: Moment, n: number) => void): void {
  const beat = useMascot((s) => s.beat);
  const [since] = useState(() => Date.now());
  const seen = useRef(0);
  const cb = useRef(onBeat);
  cb.current = onBeat;
  useEffect(() => {
    const b = freshBeat(beat, since);
    if (!b || b.n === seen.current) return;
    seen.current = b.n;
    cb.current(b.kind, b.n);
  }, [beat, since]);
}

/**
 * Leo the leopard, the kids' coach: a cartoon drawn in SVG and moved by CSS (only transform and opacity).
 * At rest he breathes, blinks, twitches an ear and swings his tail. He waves hello when he first appears,
 * shows «окей» for a success (or a child's tap), jumps for joy after a win, droops after a mistake and
 * thinks, eyes up and a cloud with «?», while the computer picks a move. Motion stops for people who ask for less.
 * `mini` is a small decorative Leo (no tap, no hello) for beside the game.
 */
export function Leopard({
  size = 160,
  className = '',
  mini = false,
}: {
  size?: number;
  className?: string;
  mini?: boolean;
}) {
  const raw = useId().replace(/:/g, '');
  const id = `leo${raw}`;
  const u = { fur: `url(#${id}-fur)`, cream: `url(#${id}-cream)`, iris: `url(#${id}-iris)` };
  const thinking = useMascot((s) => s.thinking);
  const [cur, setCur] = useState<{ kind: Moment; key: string } | null>(null);
  useEffect(() => {
    if (mini || greeted) return;
    greeted = true;
    setCur({ kind: 'hi', key: 'hi' });
  }, [mini]);
  // Only moments that happen while Leo is on screen: coming back to a screen does not replay old ones.
  useFreshBeat((kind, n) => setCur({ kind, key: `b${n}` }));
  useEffect(() => {
    if (!cur) return;
    const timer = window.setTimeout(() => setCur(null), MOMENT_MS[cur.kind]);
    return () => window.clearTimeout(timer);
  }, [cur]);
  const mood: Mood = cur?.kind ?? (thinking ? 'think' : 'idle');
  const art = (
    <svg
      key={cur?.key ?? mood}
      className={`leo ${mood}`}
      data-testid="leopard"
      data-mood={mood}
      viewBox="0 0 260 300"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${id}-fur`} cx="45%" cy="35%" r="75%">
          <stop offset="0" stopColor="#FFD27A" />
          <stop offset=".6" stopColor="#F3B04A" />
          <stop offset="1" stopColor="#DB8C2C" />
        </radialGradient>
        <radialGradient id={`${id}-cream`} cx="50%" cy="40%" r="65%">
          <stop offset="0" stopColor="#FFF8E8" />
          <stop offset="1" stopColor="#F6E2BC" />
        </radialGradient>
        <radialGradient id={`${id}-iris`} cx="45%" cy="40%" r="60%">
          <stop offset="0" stopColor="#D6F07A" />
          <stop offset=".7" stopColor="#8DBB2F" />
          <stop offset="1" stopColor="#5E8A1C" />
        </radialGradient>
      </defs>
      <ellipse className="leo-shadow" cx="130" cy="284" rx="78" ry="9" fill="#000" opacity=".12" />
      <g className="leo-all">
        <g className="leo-tail">
          <path
            d="M178 262 C 222 262, 238 222, 222 190 C 214 174, 230 160, 240 168"
            fill="none"
            stroke="#4A2C12"
            strokeWidth="22"
            strokeLinecap="round"
          />
          <path
            d="M178 262 C 222 262, 238 222, 222 190 C 214 174, 230 160, 240 168"
            fill="none"
            stroke={u.fur}
            strokeWidth="16"
            strokeLinecap="round"
          />
          <path
            d="M178 262 C 222 262, 238 222, 222 190 C 214 174, 230 160, 240 168"
            fill="none"
            stroke="#4A2C12"
            strokeWidth="6"
            strokeDasharray="3 15"
            strokeLinecap="round"
          />
          <circle cx="239" cy="168" r="9" fill="#4A2C12" />
        </g>
        <g className="leo-body">
          <path
            d="M98 150 C 66 172, 58 228, 74 264 L 186 264 C 202 228, 194 172, 162 150 Z"
            fill={u.fur}
            stroke="#4A2C12"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <ellipse cx="130" cy="218" rx="30" ry="44" fill={u.cream} />
          <circle cx="86" cy="200" r="4.3" fill="#D9892A" />
          <path
            d="M92.5 202.6 A7 7 0 0 1 83.8 206.7"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M80.5 204.3 A7 7 0 0 1 81.3 194.8"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M85.0 193.1 A7 7 0 0 1 92.8 198.5"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="176" cy="204" r="4.3" fill="#D9892A" />
          <path
            d="M178.2 210.7 A7 7 0 0 1 169.5 206.6"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M169.2 202.5 A7 7 0 0 1 177.0 197.1"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M180.7 198.8 A7 7 0 0 1 181.5 208.3"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="92" cy="236" r="3.7" fill="#D9892A" />
          <path
            d="M96.5 240.0 A6 6 0 0 1 88.3 240.7"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M86.3 237.9 A6 6 0 0 1 89.8 230.4"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M93.2 230.1 A6 6 0 0 1 97.9 236.8"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="170" cy="240" r="3.7" fill="#D9892A" />
          <path
            d="M169.8 246.0 A6 6 0 0 1 164.0 240.2"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M164.9 236.8 A6 6 0 0 1 172.8 234.7"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M175.3 237.2 A6 6 0 0 1 173.2 245.1"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="104" cy="176" r="2.6" fill="#4A2C12" />
          <circle cx="158" cy="178" r="2.6" fill="#4A2C12" />
          <circle cx="80" cy="222" r="2.2" fill="#4A2C12" />
          <circle cx="182" cy="224" r="2.2" fill="#4A2C12" />
          <ellipse
            cx="84"
            cy="254"
            rx="28"
            ry="20"
            fill={u.fur}
            stroke="#4A2C12"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <ellipse
            cx="176"
            cy="254"
            rx="28"
            ry="20"
            fill={u.fur}
            stroke="#4A2C12"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle cx="78" cy="250" r="3.1" fill="#D9892A" />
          <path
            d="M82.9 251.0 A5 5 0 0 1 77.3 255.0"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M74.7 253.7 A5 5 0 0 1 74.1 246.9"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M76.5 245.2 A5 5 0 0 1 82.6 248.1"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="184" cy="250" r="3.1" fill="#D9892A" />
          <path
            d="M186.7 254.2 A5 5 0 0 1 180.0 253.0"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M179.0 250.3 A5 5 0 0 1 183.4 245.0"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M186.3 245.5 A5 5 0 0 1 188.6 252.0"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <g className="leo-paw-rest">
            <path
              d="M100 178 C 98 210, 100 240, 104 262"
              fill="none"
              stroke="#4A2C12"
              strokeWidth="27"
              strokeLinecap="round"
            />
            <path
              d="M100 178 C 98 210, 100 240, 104 262"
              fill="none"
              stroke="#F3B04A"
              strokeWidth="21"
              strokeLinecap="round"
            />
            <ellipse
              cx="106"
              cy="268"
              rx="18"
              ry="11"
              fill={u.cream}
              stroke="#4A2C12"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path
              d="M100 263 v8 M106 263 v9 M112 263 v8"
              stroke="#4A2C12"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
          <g className="leo-paw-rest2">
            <path
              d="M160 178 C 162 210, 160 240, 156 262"
              fill="none"
              stroke="#4A2C12"
              strokeWidth="27"
              strokeLinecap="round"
            />
            <path
              d="M160 178 C 162 210, 160 240, 156 262"
              fill="none"
              stroke="#F3B04A"
              strokeWidth="21"
              strokeLinecap="round"
            />
            <ellipse
              cx="154"
              cy="268"
              rx="18"
              ry="11"
              fill={u.cream}
              stroke="#4A2C12"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path
              d="M148 263 v8 M154 263 v9 M160 263 v8"
              stroke="#4A2C12"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
        </g>
        <g className="leo-arm">
          <path
            d="M160 182 C 184 170, 202 152, 214 126"
            fill="none"
            stroke="#4A2C12"
            strokeWidth="27"
            strokeLinecap="round"
          />
          <path
            d="M160 182 C 184 170, 202 152, 214 126"
            fill="none"
            stroke="#F3B04A"
            strokeWidth="21"
            strokeLinecap="round"
          />
          <circle cx="184" cy="160" r="2.4" fill="#4A2C12" />
          <g className="leo-ok" transform="translate(10 -2)">
            <ellipse
              cx="216"
              cy="74"
              rx="6.5"
              ry="13"
              transform="rotate(-6 216 74)"
              fill={u.fur}
              stroke="#4A2C12"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <ellipse
              cx="229"
              cy="80"
              rx="6.5"
              ry="12.5"
              transform="rotate(14 229 80)"
              fill={u.fur}
              stroke="#4A2C12"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <ellipse
              cx="238"
              cy="92"
              rx="6"
              ry="11"
              transform="rotate(36 238 92)"
              fill={u.fur}
              stroke="#4A2C12"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <g className="leo-ring">
              <circle cx="196" cy="88" r="11" fill="none" stroke="#4A2C12" strokeWidth="13" />
              <circle cx="196" cy="88" r="11" fill="none" stroke="#F3B04A" strokeWidth="7" />
            </g>
            <g className="leo-index">
              <ellipse
                cx="203"
                cy="78"
                rx="6.5"
                ry="12.5"
                transform="rotate(-26 203 78)"
                fill={u.fur}
                stroke="#4A2C12"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <circle cx="199" cy="70" r="2.7" fill="#E9A1A1" />
            </g>
            <path
              d="M199 108 C 196 92, 212 86, 224 90 C 238 94, 240 112, 230 122 C 220 132, 202 126, 199 108 Z"
              fill={u.fur}
              stroke="#4A2C12"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path
              d="M203 98 C 206 93, 210 92, 213 93"
              fill="none"
              stroke="#4A2C12"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <ellipse cx="219" cy="111" rx="9" ry="7.5" fill="#E9A1A1" />
            <circle cx="216" cy="66" r="2.8" fill="#E9A1A1" />
            <circle cx="231" cy="72" r="2.8" fill="#E9A1A1" />
            <circle cx="242" cy="85" r="2.6" fill="#E9A1A1" />
            <circle className="leo-ring" cx="186" cy="80" r="2.6" fill="#E9A1A1" />
          </g>
        </g>
        <g className="leo-head">
          <g className="leo-ear-l">
            <path
              d="M76 72 C 66 40, 92 30, 108 50 Z"
              fill={u.fur}
              stroke="#4A2C12"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path d="M82 64 C 78 46, 92 42, 100 52 Z" fill="#E9A1A1" />
          </g>
          <g className="leo-ear-r">
            <path
              d="M184 72 C 194 40, 168 30, 152 50 Z"
              fill={u.fur}
              stroke="#4A2C12"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path d="M178 64 C 182 46, 168 42, 160 52 Z" fill="#E9A1A1" />
          </g>
          <path
            d="M130 44 C 178 44, 196 78, 192 110 C 202 122, 194 140, 178 144 C 164 158, 96 158, 82 144 C 66 140, 58 122, 68 110 C 64 78, 82 44, 130 44 Z"
            fill={u.fur}
            stroke="#4A2C12"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle cx="130" cy="58" r="2.6" fill="#4A2C12" />
          <circle cx="121" cy="63" r="2.2" fill="#4A2C12" />
          <circle cx="139" cy="63" r="2.2" fill="#4A2C12" />
          <circle cx="130" cy="69" r="2" fill="#4A2C12" />
          <circle cx="92" cy="82" r="3.1" fill="#D9892A" />
          <path
            d="M96.2 84.6 A5 5 0 0 1 89.7 86.4"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M87.6 84.3 A5 5 0 0 1 89.4 77.8"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M92.2 77.0 A5 5 0 0 1 97.0 81.8"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="168" cy="82" r="3.1" fill="#D9892A" />
          <path
            d="M168.7 87.0 A5 5 0 0 1 163.1 83.0"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M163.4 80.1 A5 5 0 0 1 169.5 77.2"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M171.9 78.9 A5 5 0 0 1 171.3 85.7"
            stroke="#4A2C12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="80" cy="112" r="2.2" fill="#4A2C12" />
          <circle cx="180" cy="112" r="2.2" fill="#4A2C12" />
          <circle cx="86" cy="124" r="1.8" fill="#4A2C12" />
          <circle cx="174" cy="124" r="1.8" fill="#4A2C12" />
          <path
            d="M96 128 C 96 110, 116 106, 130 114 C 144 106, 164 110, 164 128 C 164 146, 146 152, 130 150 C 114 152, 96 146, 96 128 Z"
            fill={u.cream}
          />
          <g className="leo-eyes">
            <g className="leo-eye">
              <ellipse
                cx="106"
                cy="98"
                rx="14"
                ry="16"
                fill="#fff"
                stroke="#4A2C12"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <g className="leo-look">
                <circle cx="108" cy="100" r="9.5" fill={u.iris} />
                <circle cx="109" cy="101" r="5" fill="#1E1208" />
                <circle cx="111.5" cy="96.5" r="3" fill="#fff" />
                <circle cx="105" cy="104" r="1.4" fill="#fff" />
              </g>
            </g>
            <g className="leo-eye">
              <ellipse
                cx="154"
                cy="98"
                rx="14"
                ry="16"
                fill="#fff"
                stroke="#4A2C12"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <g className="leo-look">
                <circle cx="152" cy="100" r="9.5" fill={u.iris} />
                <circle cx="151" cy="101" r="5" fill="#1E1208" />
                <circle cx="153.5" cy="96.5" r="3" fill="#fff" />
                <circle cx="147" cy="104" r="1.4" fill="#fff" />
              </g>
            </g>
          </g>
          <path
            className="leo-wink"
            d="M141 100 Q154 88 167 100"
            fill="none"
            stroke="#4A2C12"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <path
            className="leo-brow"
            d="M94 76 Q106 70 116 76 M144 76 Q154 70 166 76"
            fill="none"
            stroke="#4A2C12"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M121 118 C 121 113, 139 113, 139 118 C 139 123, 133 127, 130 128 C 127 127, 121 123, 121 118 Z"
            fill="#C2605A"
            stroke="#4A2C12"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <ellipse cx="126" cy="117" rx="3" ry="1.6" fill="#fff" opacity=".7" />
          <path
            className="leo-smile"
            d="M130 128 V133 M116 132 Q123 141 130 133 Q137 141 144 132"
            fill="none"
            stroke="#4A2C12"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <g className="leo-grin">
            <path
              d="M115 133 Q130 156 145 133 Q130 139 115 133 Z"
              fill="#7A2A22"
              stroke="#4A2C12"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path d="M122 141 Q130 150 138 141 Q130 143 122 141 Z" fill="#E9787A" />
          </g>
          <path
            className="leo-brow-sad"
            d="M94 80 Q106 72 117 69 M143 69 Q154 72 166 80"
            fill="none"
            stroke="#4A2C12"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            className="leo-frown"
            d="M130 128 V133 M119 141 Q130 133 141 141"
            fill="none"
            stroke="#4A2C12"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            className="leo-tear"
            d="M92 112 C 88 120, 88 125, 92 126 C 96 125, 96 120, 92 112 Z"
            fill="#8FD3F4"
            stroke="#4A2C12"
            strokeWidth="1.6"
          />
          <circle cx="112" cy="134" r="1.6" fill="#4A2C12" />
          <circle cx="106" cy="130" r="1.6" fill="#4A2C12" />
          <circle cx="148" cy="134" r="1.6" fill="#4A2C12" />
          <circle cx="154" cy="130" r="1.6" fill="#4A2C12" />
          <path
            d="M100 132 L72 128 M100 137 L74 140 M160 132 L188 128 M160 137 L186 140"
            stroke="#4A2C12"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity=".7"
          />
          <ellipse className="leo-blush" cx="88" cy="124" rx="8" ry="5" fill="#F08A7E" opacity=".35" />
          <ellipse className="leo-blush" cx="172" cy="124" rx="8" ry="5" fill="#F08A7E" opacity=".35" />
        </g>
      </g>
      <g className="leo-spark">
        <path
          d="M34 92 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4 z"
          fill="#FFD84A"
          stroke="#4A2C12"
          strokeWidth="1.5"
        />
        <path
          d="M62 22 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5 z"
          fill="#FFD84A"
          stroke="#4A2C12"
          strokeWidth="1.2"
        />
      </g>
      <g className="leo-thought">
        <circle cx="70" cy="66" r="4" fill="#fff" stroke="#4A2C12" strokeWidth="2" />
        <circle cx="58" cy="52" r="6.5" fill="#fff" stroke="#4A2C12" strokeWidth="2" />
        <path
          d="M18 32 C 10 20, 22 6, 36 10 C 44 0, 62 2, 66 14 C 80 14, 82 32, 70 36 C 66 46, 46 48, 40 40 C 28 46, 12 42, 18 32 Z"
          fill="#fff"
          stroke="#4A2C12"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <text x="42" y="33" textAnchor="middle" fontSize="22" fontWeight="800" fill="#B5560F">
          ?
        </text>
      </g>
      <g className="leo-conf">
        <rect x="40" y="150" width="11" height="7" rx="2" fill="#F25C54" />
        <rect x="214" y="210" width="11" height="7" rx="2" fill="#4DA3FF" />
        <rect x="30" y="230" width="11" height="7" rx="2" fill="#6CCB5F" />
        <rect x="226" y="40" width="11" height="7" rx="2" fill="#B07CFF" />
        <rect x="120" y="14" width="11" height="7" rx="2" fill="#FFB020" />
        <rect x="196" y="150" width="11" height="7" rx="2" fill="#F25C54" />
      </g>
    </svg>
  );
  if (mini)
    return (
      <span className={`leo-btn leo-mini ${className}`} style={{ width: size }}>
        {art}
      </span>
    );
  return (
    <button
      type="button"
      className={`leo-btn ${className}`}
      style={{ width: size }}
      aria-label={t('mascot.leo')}
      onClick={() => setCur({ kind: 'ok', key: `t${Date.now()}` })}
    >
      {art}
    </button>
  );
}
