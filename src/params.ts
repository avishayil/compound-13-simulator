/** Reads the assumptions the user typed. A mistake is explained, and the default is used until it is corrected. */
import { DEFAULTS, LIMITS, type LotId, type NumberKey, type Params } from './assumptions';

/** A plain number, or one with thousands separators; null for anything else ("83,5" must not become 835). */
export function parseNumber(text: string): number | null {
  const t = text.trim();
  return /^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(t) ? Number(t.replace(/,/g, '')) : null;
}

export const NUMBER_KEYS = Object.keys(DEFAULTS) as NumberKey[];
const TIMES: NumberKey[] = ['approvalYears', 'paymentYears', 'permitYears', 'deliveryYears'];

/** Years are written without a thousands separator. */
export const showNumber = (key: NumberKey, x: number) => (key === 'purchaseYear' ? String(x) : x.toLocaleString('he-IL', { maximumFractionDigits: 2 }));

/** What the user typed; a missing key was not touched. */
export type Typed = Partial<Record<NumberKey, string>>;
export type ParamErrors = Partial<Record<NumberKey, string>>;

export function readParams(typed: Typed, lot: LotId): { params: Params; errors: ParamErrors; changed: boolean } {
  const params: Params = { lot, ...DEFAULTS };
  const errors: ParamErrors = {};
  for (const key of NUMBER_KEYS) {
    const text = typed[key];
    if (text === undefined) continue;
    const [min, max] = LIMITS[key];
    const n = parseNumber(text);
    if (n === null || n < min || n > max || (key === 'purchaseYear' && !Number.isInteger(n))) {
      errors[key] = `כתבו מספר בין ${showNumber(key, min)} ל-${showNumber(key, max)}. בינתיים חישבנו לפי ${showNumber(key, DEFAULTS[key])}.`;
    } else params[key] = n;
  }
  // The plan comes before the permit, and the permit before the apartments.
  const order: [NumberKey, boolean, string][] = [
    ['permitYears', params.permitYears < params.approvalYears, 'אישור הבנייה מגיע אחרי אישור התכנית.'],
    ['deliveryYears', params.deliveryYears <= params.permitYears, 'מקבלים את הדירות אחרי אישור הבנייה.'],
  ];
  const wrong = order.filter(([, bad]) => bad);
  if (wrong.length > 0) {
    for (const [key, , why] of wrong) errors[key] ??= `${why} בינתיים חישבנו לפי לוח הזמנים הרגיל.`;
    for (const key of TIMES) params[key] = DEFAULTS[key];
  }
  const changed = lot !== '149' || NUMBER_KEYS.some((k) => params[k] !== DEFAULTS[k]);
  return { params, errors, changed };
}

/**
 * What moving a slider changes. The plan, the permit and the apartments stay in order: moving one past another pushes
 * it along instead of showing a mistake.
 */
export function slide(p: Params, key: NumberKey, value: number): Typed {
  const next = { ...p, [key]: value };
  if (key === 'approvalYears' || key === 'permitYears') {
    if (key === 'permitYears') next.approvalYears = Math.min(next.approvalYears, value);
    next.permitYears = Math.max(next.permitYears, next.approvalYears);
    if (next.deliveryYears <= next.permitYears) next.deliveryYears = next.permitYears + 0.5;
  }
  if (key === 'deliveryYears') {
    if (next.permitYears >= value) next.permitYears = value - 0.5;
    next.approvalYears = Math.min(next.approvalYears, next.permitYears);
  }
  const changes: Typed = {};
  for (const k of NUMBER_KEYS) if (k === key || next[k] !== p[k]) changes[k] = showNumber(k, next[k]);
  return changes;
}
