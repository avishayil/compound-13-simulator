/**
 * What the land gives in each deal. Pure functions: the only input is the area of original land in m².
 * Tested against the full simulator's results (tests/calc.test.ts).
 */
import { A } from './assumptions';

export type DealId = 'combination' | 'cash' | 'services';

export type FlowKind = 'sale' | 'sale_costs' | 'levy' | 'capital_gains' | 'services_vat' | 'construction';

/** One payment to or from the owner. */
export interface Flow {
  kind: FlowKind;
  month: number;
  amount: number;
  direction: 'in' | 'out';
}

export interface Deal {
  id: DealId;
  /** Apartments of 100 m² at delivery; a fraction is a part of an apartment. */
  apartments: number;
  apartmentsValue: number;
  flows: Flow[];
  received: number;
  paid: number;
  /** Apartments + money received − everything paid. */
  bottomLine: number;
}

export interface Combination extends Deal {
  /** Paying the developer, at market price, to round a part of an apartment up to a whole one; null when not needed. */
  completion: { apartments: number; cost: number } | null;
}

export interface Services extends Deal {
  /** Apartments if the developer's quota were shared equally between all the owners. */
  equalQuotaShare: number;
  /** Rights left after the whole apartments, sold to the developer. */
  rightsSold: number;
}

export interface Land {
  areaSqm: number;
  /** Rights in 100 m² apartments, before any deal. */
  rights: number;
  levy: number;
}

const EPS = 1e-9;

export const APARTMENT_VALUE = A.apartment.sizeSqm * A.apartment.pricePerSqm;

/** Price of building one apartment before VAT and indexation. */
const BUILD_PRICE = A.apartment.sizeSqm * A.construction.costPerSqm * (1 + A.construction.developerProfit);

/** The largest area that fits in the lot. */
export const MAX_AREA = 167 / A.lot.sharePer167;

/** The smallest area whose rights reach one whole apartment. */
export const AREA_FOR_ONE_APARTMENT = (167 * A.apartment.sizeSqm) / (A.lot.sharePer167 * A.lot.residentialSqm);

/** How many apartments of the building a developer is expected to release for construction services. */
export const QUOTA_APARTMENTS = Math.floor(A.lot.units * A.servicesQuota);

export function landOf(areaSqm: number): Land {
  const lotShare = (areaSqm / 167) * A.lot.sharePer167;
  const after = lotShare * A.lot.value;
  const before = (areaSqm * A.parcel.incomingValue) / A.parcel.areaSqm;
  return {
    areaSqm,
    rights: (lotShare * A.lot.residentialSqm) / A.apartment.sizeSqm,
    levy: A.tax.levy * Math.max(0, after - before),
  };
}

const total = (flows: Flow[], direction: Flow['direction']) => flows.filter((f) => f.direction === direction).reduce((s, f) => s + f.amount, 0);

function deal(id: DealId, apartments: number, flows: Flow[]): Deal {
  const apartmentsValue = apartments * APARTMENT_VALUE;
  const received = total(flows, 'in');
  const paid = total(flows, 'out');
  return { id, apartments, apartmentsValue, flows, received, paid, bottomLine: apartmentsValue + received - paid };
}

/** Selling part of the land to the developer: the price, less costs and levy, and the capital-gains tax on that part. */
function saleFlows(land: Land, part: number): Flow[] {
  if (part <= EPS) return [];
  const month = A.timeline.developerPayment;
  const price = land.areaSqm * part * A.developerPricePerSqm;
  const costs = price * A.saleCostRate;
  const levy = land.levy * part;
  return [
    { kind: 'sale', month, amount: price, direction: 'in' },
    { kind: 'sale_costs', month, amount: costs, direction: 'out' },
    { kind: 'levy', month, amount: levy, direction: 'out' },
    { kind: 'capital_gains', month: A.timeline.signing, amount: Math.max(0, price - costs - levy) * A.tax.capitalGains, direction: 'out' },
  ];
}

export function cashDeal(areaSqm: number): Deal {
  return deal('cash', 0, saleFlows(landOf(areaSqm), 1));
}

export function combinationDeal(areaSqm: number): Combination {
  const land = landOf(areaSqm);
  const share = A.combinationShare;
  const apartments = land.rights * share;
  // For tax purposes the owner is paid with the building of their apartments.
  const services = apartments * BUILD_PRICE;
  const flows: Flow[] = [
    { kind: 'capital_gains', month: A.timeline.signing, amount: Math.max(0, services - land.levy * (1 - share)) * A.tax.capitalGains, direction: 'out' },
    { kind: 'levy', month: A.timeline.permit, amount: land.levy, direction: 'out' },
    { kind: 'services_vat', month: A.timeline.permit, amount: services * A.tax.vat, direction: 'out' },
  ];
  const whole = Math.ceil(apartments - EPS);
  const missing = whole - apartments;
  return {
    ...deal('combination', apartments, flows),
    completion: missing > EPS ? { apartments: whole, cost: missing * APARTMENT_VALUE } : null,
  };
}

/** Null when the land is not enough for one whole apartment. */
export function servicesDeal(areaSqm: number): Services | null {
  const land = landOf(areaSqm);
  const apartments = Math.floor(land.rights + EPS);
  if (apartments < 1) return null;
  const rightsSold = Math.max(0, land.rights - apartments);
  const quote = apartments * BUILD_PRICE * (1 + A.tax.vat);
  const construction: Flow[] = A.construction.schedule.map(({ month, share }) => ({
    kind: 'construction',
    month,
    amount: quote * share * (1 + A.construction.annualIndexation) ** (month / 12),
    direction: 'out',
  }));
  const flows: Flow[] = [
    ...construction,
    ...saleFlows(land, rightsSold / land.rights),
    { kind: 'levy', month: A.timeline.permit, amount: (land.levy * apartments) / land.rights, direction: 'out' },
  ];
  return {
    ...deal('services', apartments, flows),
    equalQuotaShare: land.rights * A.servicesQuota,
    rightsSold,
  };
}

export interface MoneySplit {
  /** Apartments and money received. */
  total: number;
  construction: number;
  taxesAndCosts: number;
  left: number;
}

/** Where everything the owner receives goes. */
export function moneySplit(d: Deal): MoneySplit {
  const construction = total(d.flows.filter((f) => f.kind === 'construction'), 'out');
  return { total: d.apartmentsValue + d.received, construction, taxesAndCosts: d.paid - construction, left: d.bottomLine };
}

export interface Stage {
  id: 'signing' | 'approval' | 'developer_payment' | 'permit' | 'building' | 'delivery';
  /** Months from signing. */
  month: number;
  flows: Flow[];
}

/** The deal's payments by stage. Signing and plan approval are always there; delivery only when there are apartments. */
export function stagesOf(d: Deal): Stage[] {
  const t = A.timeline;
  const stages: Stage[] = [
    { id: 'signing', month: 0, flows: d.flows.filter((f) => f.month === 0) },
    { id: 'approval', month: t.approval, flows: d.flows.filter((f) => f.month === t.approval) },
    { id: 'developer_payment', month: t.developerPayment, flows: d.flows.filter((f) => f.month === t.developerPayment) },
    { id: 'permit', month: t.permit, flows: d.flows.filter((f) => f.month === t.permit) },
    { id: 'building', month: t.permit, flows: d.flows.filter((f) => f.month > t.permit && f.month < t.delivery) },
    { id: 'delivery', month: t.delivery, flows: d.flows.filter((f) => f.month === t.delivery) },
  ];
  return stages.filter((s) => s.id === 'signing' || s.id === 'approval' || s.flows.length > 0 || (s.id === 'delivery' && d.apartments > 0));
}

export type AreaInput = { area: number; error: null } | { area: null; error: string };

/** Reads what the user typed: a plain number, or one with thousands separators. */
export function parseArea(text: string): AreaInput {
  const t = text.trim();
  if (t === '') return { area: null, error: 'כתבו כמה מ״ר קרקע יש לכם.' };
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(t)) return { area: null, error: 'כתבו מספר בלבד, למשל 167 או 83.5.' };
  const n = Number(t.replace(/,/g, ''));
  if (n <= 0) return { area: null, error: 'השטח צריך להיות גדול מאפס.' };
  if (n > MAX_AREA) return { area: null, error: `השטח גדול מדי למגרש אחד. אפשר לחשב עד ${Math.floor(MAX_AREA).toLocaleString('he-IL')} מ״ר.` };
  return { area: n, error: null };
}
