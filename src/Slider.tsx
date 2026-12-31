import type { CSSProperties } from 'react';

interface Props {
  label: string;
  value: number;
  /** The value as the user reads it; the slider itself moves in round steps. */
  text: string;
  range: readonly [min: number, max: number, step: number];
  /** Our own value, marked on the track. */
  mark?: number;
  onChange: (value: number) => void;
}

/** A value outside the slider's range (typed in the box) shows at its end. */
export function Slider({ label, value, text, range: [min, max, step], mark, onChange }: Props) {
  const at = (x: number) => (Math.min(max, Math.max(min, x)) - min) / (max - min);
  return (
    <span className="slider" style={{ '--at': at(value), '--mark': mark === undefined ? 0 : at(mark) } as CSSProperties}>
      <input type="range" min={min} max={max} step={step} value={Math.min(max, Math.max(min, value))} aria-label={label} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} />
      {mark !== undefined && <i aria-hidden="true" />}
    </span>
  );
}
