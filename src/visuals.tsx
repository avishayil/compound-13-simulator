/**
 * Pictures and charts, as plain SVG and HTML. Colours always mean the same thing: blue is yours, orange goes to the
 * developer, green goes to taxes and costs. Every number a picture shows is also written in text.
 */
import { House } from '@phosphor-icons/react';
import { useId } from 'react';
import type { DealId, MoneySplit } from './calc';
import { formatNumber, formatShort } from './format';

/** The land, the building, the home: decorative. */
export function HeroScene() {
  return (
    <svg className="hero-scene" viewBox="0 0 360 132" aria-hidden="true" focusable="false">
      <circle cx="322" cy="26" r="13" className="c-sun" />
      <path d="M0 118 H360 V132 H0 Z" className="c-ground" />
      <Plot x={262} y={118} scale={1.25} />
      <Arrow x={236} y={86} />
      <g transform="translate(132 26)">
        <rect width="58" height="92" rx="4" className="c-wall" />
        {[0, 1, 2, 3, 4, 5].map((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={8 + c * 15} y={10 + r * 13} width="11" height="8" rx="1.5" className={r < 2 ? 'c-empty' : 'c-mine'} />))}
        <path d="M68 -10 V92 M20 -10 H88 M36 -10 V4" className="c-crane" />
        <rect x="29" y="4" width="14" height="7" rx="1" className="c-dev" />
      </g>
      <Arrow x={106} y={86} />
      <path d="M18 76 L44 54 L70 76 Z" className="c-mine" />
      <rect x="25" y="76" width="38" height="42" rx="2" className="c-white" />
      <rect x="38" y="94" width="12" height="24" rx="2" className="c-dev" />
    </svg>
  );
}

function Plot({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M10 -14 H58 L68 0 H0 Z" className="c-land" />
      <path d="M31 -14 V-32 L44 -27 L31 -22" className="c-flag" />
    </g>
  );
}

/** Points left: the reading direction. */
function Arrow({ x, y }: { x: number; y: number }) {
  return <path d={`M${x} ${y} h-22 m7 -7 l-7 7 l7 7`} className="c-arrow" />;
}

function Coins({ x, y, stacks }: { x: number; y: number; stacks: number[] }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {stacks.map((n, s) => Array.from({ length: n }, (_, i) => <rect key={`${s}-${i}`} x={s * 21} y={-7 - i * 7} width="19" height="6" rx="3" className="c-coin" />))}
    </g>
  );
}

function MiniBuilding({ x, y, mine }: { x: number; y: number; mine: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect y="-66" width="50" height="66" rx="4" className="c-wall" />
      {Array.from({ length: 12 }, (_, i) => (
        <rect key={i} x={36 - (i % 3) * 14.5} y={-16 - Math.floor(i / 3) * 14.5} width="10" height="9" rx="1.5" className={i < mine ? 'c-mine' : 'c-dev'} />
      ))}
    </g>
  );
}

/** What you give (right) and what you get (left) in each deal: decorative, the card's text says the same. */
export function DealScene({ id }: { id: DealId }) {
  return (
    <svg className="deal-scene" viewBox="0 0 220 84" aria-hidden="true" focusable="false">
      <path d="M0 76 H220 V84 H0 Z" className="c-ground" />
      <Plot x={144} y={76} />
      {id === 'services' && <Coins x={118} y={76} stacks={[4]} />}
      <Arrow x={id === 'services' ? 110 : 128} y={48} />
      {id === 'combination' && <MiniBuilding x={24} y={76} mine={4} />}
      {id === 'cash' && <Coins x={22} y={76} stacks={[3, 6, 5]} />}
      {id === 'services' && <MiniBuilding x={14} y={76} mine={12} />}
    </svg>
  );
}

const PER_FLOOR = 6;

/** The lot's building, one cell per apartment, with some of them highlighted. Not the place of a real apartment. */
export function Tower({ cells, highlight, label, note }: { cells: number; highlight: number; label: string; note?: string }) {
  const hatch = `h${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const floors = Math.ceil(cells / PER_FLOOR);
  const [w, h, gap] = [15, 9, 3];
  const width = PER_FLOOR * (w + gap) + 13;
  const bottom = 12 + floors * (h + gap) + 6;
  // The highlight starts a few floors up, unless it needs the whole building.
  const start = Math.max(0, Math.min(PER_FLOOR * 5, Math.floor((cells - highlight) / PER_FLOOR) * PER_FLOOR));
  return (
    <figure className="tower">
      <svg viewBox={`0 0 ${width} ${bottom + 8}`} role="img" aria-label={label}>
        <defs>
          <pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M0 0 V4" className="c-hatch" />
          </pattern>
        </defs>
        <path d={`M${width * 0.3} 8 V1 H${width * 0.7} V8`} className="c-wall" />
        <rect x="2" y="6" width={width - 4} height={bottom - 6} rx="4" className="c-wall" />
        {Array.from({ length: cells }, (_, i) => {
          const x = width - 8 - ((i % PER_FLOOR) + 1) * (w + gap) + gap;
          const y = bottom - 6 - (Math.floor(i / PER_FLOOR) + 1) * (h + gap) + gap;
          const part = Math.max(0, Math.min(1, highlight - (i - start))) * (i >= start ? 1 : 0);
          return (
            <g key={i}>
              <rect x={x} y={y} width={w} height={h} rx="1.5" className="c-empty" />
              {part > 0.01 && <rect x={x + w * (1 - part)} y={y} width={w * part} height={h} rx="1.5" className="c-mine" />}
              {part > 0.01 && <rect x={x + w * (1 - part)} y={y} width={w * part} height={h} rx="1.5" fill={`url(#${hatch})`} />}
            </g>
          );
        })}
        <rect y={bottom} width={width} height="8" rx="2" className="c-ground" />
      </svg>
      <figcaption>
        <span>
          <i className="key key-mine" aria-hidden="true" /> {label}
        </span>
        {note && <small>{note}</small>}
      </figcaption>
    </figure>
  );
}

const MAX_HOUSES = 8;

/** One house per apartment, the last one filled up to the part that is left. */
export function Houses({ count, tone = 'mine', size = 40 }: { count: number; tone?: 'mine' | 'dev'; size?: number }) {
  const whole = Math.floor(count + 1e-9);
  const part = count - whole > 0.005 ? count - whole : 0;
  const shown = Math.min(whole, MAX_HOUSES);
  return (
    <span className={`houses houses-${tone}`} aria-hidden="true">
      {Array.from({ length: shown }, (_, i) => (
        <House key={i} size={size} weight="fill" />
      ))}
      {whole > MAX_HOUSES ? (
        <b>+{formatNumber(count - MAX_HOUSES)}</b>
      ) : (
        part > 0 && (
          <span className="house-part" style={{ width: size, height: size }}>
            <House size={size} weight="regular" />
            <span style={{ clipPath: `inset(${(1 - part) * 100}% 0 0 0)` }}>
              <House size={size} weight="fill" />
            </span>
          </span>
        )
      )}
    </span>
  );
}

export interface Share {
  tone: 'mine' | 'dev';
  title: string;
  count: number;
  text: string;
}

/** Who ends up with the apartments that can be built on the land. */
export function RightsSplit({ shares }: { shares: Share[] }) {
  return (
    <ul className="split">
      {shares.map((s) => (
        <li key={s.title} className={`split-${s.tone}`} style={{ flexGrow: Math.max(1, Math.min(2, s.count)) }}>
          <strong>{s.title}</strong>
          <Houses count={s.count} tone={s.tone} />
          <span>{s.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Everything you get, as one bar: what goes to building, what goes to taxes and costs, and what is left. */
export function MoneyBar({ split }: { split: MoneySplit }) {
  const parts = [
    { id: 'mine', label: 'נשאר לכם', amount: split.left },
    { id: 'dev', label: 'תשלום על הבנייה', amount: split.construction },
    { id: 'tax', label: 'מסים והוצאות', amount: split.taxesAndCosts },
  ].filter((p) => p.amount > 0);
  // With other assumptions the costs can be more than everything received.
  const over = split.construction + split.taxesAndCosts - split.total;
  const share = (x: number) => (x / Math.max(split.total, split.total + over)) * 100;
  return (
    <figure className="money" data-testid="money">
      <figcaption>
        {over > 500 ? (
          <>
            תקבלו <strong>{formatShort(split.total)}</strong> (דירות וכסף), אבל תשלמו <strong>{formatShort(split.total + over)}</strong>. חסרים <strong>{formatShort(over)}</strong>:
          </>
        ) : (
          <>
            מתוך <strong>{formatShort(split.total)}</strong> שתקבלו (דירות וכסף):
          </>
        )}
      </figcaption>
      <div className="money-bar" aria-hidden="true">
        {parts.map((p) => (
          <span key={p.id} className={`bar-${p.id}`} style={{ width: `${share(p.amount)}%` }} />
        ))}
      </div>
      <ul>
        {parts.map((p) => (
          <li key={p.id}>
            <i className={`key key-${p.id}`} aria-hidden="true" />
            <span>
              {p.label}
              <strong>{formatShort(p.amount)}</strong>
              <small>{Math.round(share(p.amount))}%</small>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
