/**
 * What the land gives in each deal. Pure functions of the area of original land in m² and the assumptions.
 * Tested against the full simulator's results (tests/calc.test.ts).
 */
import { CONSTRUCTION_SCHEDULE, DEFAULT_PARAMS, LEVY_RATE, LOTS, PARCEL, type LotId, type Params } from './assumptions';
import { cpiFactor } from './cpi';
import { parseNumber } from './params';

export type DealId = 'combination' | 'cash' | 'services';

export type FlowKind = 'sale' | 'sale_costs' | 'levy' | 'capital_gains' | 'services_vat' | 'construction';

export type StageId = 'signing' | 'approval' | 'developer_payment' | 'permit' | 'building' | 'delivery';

/** One payment to or from the owner. */
export interface Flow {
  kind: FlowKind;
  stage: StageId;
  /** Months from signing. */
  month: number;
  amount: number;
  direction: 'in' | 'out';
}

/** How the capital-gains tax was worked out: only for the part of the land sold to the developer. */
export interface Gains {
  consideration: number;
  costs: number;
  levy: number;
  /** The purchase price of the part sold, in today's prices. */
  purchase: number;
  gain: number;
  tax: number;
}

export interface Deal {
  id: DealId;
  gains: Gains | null;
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
  /** Rights in apartments, before any deal. */
  rights: number;
  levy: number;
  /** What the land cost, in today's prices. */
  purchase: number;
}

const EPS = 1e-9;
const months = (years: number) => Math.round(years * 12);

export const apartmentValue = (p: Params) => p.apartmentSqm * p.apartmentPrice;

/** Price of building one apartment before VAT and indexation. */
const buildPrice = (p: Params) => p.apartmentSqm * p.buildCost * (1 + p.developerProfit / 100);

/** The largest area that fits in the lot. */
export const maxArea = (lot: LotId) => 167 / LOTS[lot].sharePer167;

/** The smallest area whose rights reach one whole apartment. */
export const areaForOneApartment = (p: Params) => (167 * p.apartmentSqm) / (LOTS[p.lot].sharePer167 * LOTS[p.lot].residentialSqm);

/** How many apartments of the building a developer is expected to release for construction services. */
export const quotaApartments = (p: Params) => Math.floor((LOTS[p.lot].units * p.servicesQuota) / 100);

/** The levy per m² of land that the plan's official tables would give, if nothing was paid before. */
export const tableLevyPerSqm = (lot: LotId) => LEVY_RATE * ((LOTS[lot].sharePer167 / 167) * LOTS[lot].value - PARCEL.incomingValue / PARCEL.areaSqm);

export function landOf(areaSqm: number, p: Params = DEFAULT_PARAMS): Land {
  const lot = LOTS[p.lot];
  const lotShare = (areaSqm / 167) * lot.sharePer167;
  return {
    rights: (lotShare * lot.residentialSqm) / p.apartmentSqm,
    levy: areaSqm * p.levyPerSqm,
    purchase: areaSqm * p.purchasePrice * cpiFactor(p.purchaseYear),
  };
}

const total = (flows: Flow[], direction: Flow['direction']) => flows.filter((f) => f.direction === direction).reduce((s, f) => s + f.amount, 0);

function deal(id: DealId, p: Params, apartments: number, allFlows: Flow[], gains: Gains | null): Deal {
  const flows = allFlows.filter((f) => f.amount > 0.5);
  const apartmentsValue = apartments * apartmentValue(p);
  const received = total(flows, 'in');
  const paid = total(flows, 'out');
  return { id, gains, apartments, apartmentsValue, flows, received, paid, bottomLine: apartmentsValue + received - paid };
}

/**
 * Selling part of the land: the levy and the capital-gains tax on that part are due when the deal is signed. Inflation
 * since the purchase is not taxed.
 */
function onSale(land: Land, p: Params, part: number, consideration: number, costs: number): { gains: Gains; flows: Flow[] } {
  const levy = land.levy * part;
  const purchase = land.purchase * part;
  const gain = Math.max(0, consideration - costs - levy - purchase);
  const tax = (gain * p.gainsRate) / 100;
  return {
    gains: { consideration, costs, levy, purchase, gain, tax },
    flows: [
      { kind: 'levy', stage: 'signing', month: 0, amount: levy, direction: 'out' },
      { kind: 'capital_gains', stage: 'signing', month: 0, amount: tax, direction: 'out' },
    ],
  };
}

/** Selling part of the land for money. */
function cashSale(land: Land, areaSqm: number, p: Params, part: number): { gains: Gains | null; flows: Flow[] } {
  if (part <= EPS) return { gains: null, flows: [] };
  const price = areaSqm * part * p.landPrice;
  const costs = (price * p.saleCosts) / 100;
  const { gains, flows } = onSale(land, p, part, price, costs);
  const at = { stage: 'developer_payment', month: months(p.paymentYears) } as const;
  return {
    gains,
    flows: [...flows, { kind: 'sale', ...at, amount: price, direction: 'in' }, { kind: 'sale_costs', ...at, amount: costs, direction: 'out' }],
  };
}

export function cashDeal(areaSqm: number, p: Params = DEFAULT_PARAMS): Deal {
  const { gains, flows } = cashSale(landOf(areaSqm, p), areaSqm, p, 1);
  return deal('cash', p, 0, flows, gains);
}

export function combinationDeal(areaSqm: number, p: Params = DEFAULT_PARAMS): Combination {
  const land = landOf(areaSqm, p);
  const share = p.combinationShare / 100;
  const apartments = land.rights * share;
  // For tax purposes the owner is paid with the building of their apartments.
  const services = apartments * buildPrice(p);
  const { gains, flows } = onSale(land, p, 1 - share, services, 0);
  const permit = { stage: 'permit', month: months(p.permitYears), direction: 'out' } as const;
  const whole = Math.ceil(apartments - EPS);
  const missing = whole - apartments;
  return {
    ...deal('combination', p, apartments, [...flows, { kind: 'levy', ...permit, amount: land.levy * share }, { kind: 'services_vat', ...permit, amount: (services * p.vat) / 100 }], gains),
    completion: missing > EPS ? { apartments: whole, cost: missing * apartmentValue(p) } : null,
  };
}

/** Null when the land is not enough for one whole apartment. */
export function servicesDeal(areaSqm: number, p: Params = DEFAULT_PARAMS): Services | null {
  const land = landOf(areaSqm, p);
  const apartments = Math.floor(land.rights + EPS);
  if (apartments < 1) return null;
  const rightsSold = Math.max(0, land.rights - apartments);
  const quote = apartments * buildPrice(p) * (1 + p.vat / 100);
  const permit = months(p.permitYears);
  const building = months(p.deliveryYears) - permit;
  const construction = CONSTRUCTION_SCHEDULE.map(({ at, share }): Flow => {
    const month = at === 'signing' ? 0 : permit + Math.round(building * at);
    const stage = at === 'signing' ? 'signing' : at === 0 ? 'permit' : at === 1 ? 'delivery' : 'building';
    return { kind: 'construction', stage, month, amount: quote * share * (1 + p.indexation / 100) ** (month / 12), direction: 'out' };
  });
  const { gains, flows } = cashSale(land, areaSqm, p, rightsSold / land.rights);
  return {
    ...deal('services', p, apartments, [...construction, ...flows, { kind: 'levy', stage: 'permit', month: permit, amount: (land.levy * apartments) / land.rights, direction: 'out' }], gains),
    equalQuotaShare: (land.rights * p.servicesQuota) / 100,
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
  id: StageId;
  /** Months from signing. */
  month: number;
  flows: Flow[];
}

/** The deal's payments by stage. Signing and plan approval are always there; delivery only when there are apartments. */
export function stagesOf(d: Deal, p: Params = DEFAULT_PARAMS): Stage[] {
  const month: [StageId, number][] = [
    ['signing', 0],
    ['approval', months(p.approvalYears)],
    ['developer_payment', months(p.paymentYears)],
    ['permit', months(p.permitYears)],
    ['building', months(p.permitYears)],
    ['delivery', months(p.deliveryYears)],
  ];
  return month
    .map(([id, m]) => ({ id, month: m, flows: d.flows.filter((f) => f.stage === id) }))
    .filter((s) => s.id === 'signing' || s.id === 'approval' || s.flows.length > 0 || (s.id === 'delivery' && d.apartments > 0))
    .sort((a, b) => a.month - b.month);
}

export type AreaInput = { area: number; error: null } | { area: null; error: string };

/** Reads the area the user typed. */
export function parseArea(text: string, lot: LotId = DEFAULT_PARAMS.lot): AreaInput {
  if (text.trim() === '') return { area: null, error: 'כתבו כמה מ״ר קרקע יש לכם.' };
  const n = parseNumber(text);
  if (n === null) return { area: null, error: 'כתבו מספר בלבד, למשל 167 או 83.5.' };
  if (n <= 0) return { area: null, error: 'השטח צריך להיות גדול מאפס.' };
  if (n > maxArea(lot)) return { area: null, error: `השטח גדול מדי למגרש אחד. אפשר לחשב עד ${Math.floor(maxArea(lot)).toLocaleString('he-IL')} מ״ר.` };
  return { area: n, error: null };
}
