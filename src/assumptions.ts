/**
 * Every number the simulator assumes, in one place. The user can change all of them on the page; the defaults are the
 * base assumptions of the full simulator (avishayil/10027-33, data version 2026-11-28.16), except the land price (the
 * plan's appraiser instead of a 6,900 scenario), the purchase price and year (owner's estimate: ₪150,000 for 167 m², bought in 2015) and the levy (owner's estimate: ₪200,000 for 167 m²,
 * less than the tables give, because a levy for the 2020 plan was already paid).
 */

export const PARCEL = {
  areaSqm: 21_258,
  /** Value of the whole parcel before the plan (official allocation table, 106(ב), 23/11/2026). */
  incomingValue: 25_521_300,
} as const;

/** The three lots the parcel's owners were given (same official table). `sharePer167` is per 167 m² of original land. */
export const LOTS = {
  '149': { units: 102, residentialSqm: 11_209, value: 30_360_000, sharePer167: 0.02353 },
  '150': { units: 96, residentialSqm: 10_541, value: 30_360_000, sharePer167: 0.02353 },
  '153': { units: 100, residentialSqm: 11_045, value: 30_210_000, sharePer167: 0.02365 },
} as const;
/** The levy takes half of the rise in value. Only for the levy the official tables would give. */
export const LEVY_RATE = 0.5;
export type LotId = keyof typeof LOTS;
export const LOT_IDS = Object.keys(LOTS) as LotId[];

/** Payments for construction: share of the price, and how far into the building period (0 permit, 1 delivery). */
export const CONSTRUCTION_SCHEDULE = [
  { at: 'signing', share: 0.1 },
  { at: 0, share: 0.15 },
  { at: 4 / 24, share: 0.2 },
  { at: 10 / 24, share: 0.2 },
  { at: 16 / 24, share: 0.2 },
  { at: 1, share: 0.15 },
] as const;

/** Numbers as the user writes them: percent as 35, time in years from signing. */
export const DEFAULTS = {
  apartmentSqm: 100,
  apartmentPrice: 25_000,
  combinationShare: 35,
  /** The plan's appraiser: 714,370 for 167 m² in lot 149 (allocation table). Not an offer. */
  landPrice: 4_280,
  saleCosts: 2,
  /**
   * What a contractor is paid per m² of apartment, with the contractor's profit, before VAT. From the appraisers' survey
   * of June 2026 (Sharon, high-rise, turnkey: 6,600 per built m², 3,400 underground, balconies 40%) on lot 149's areas:
   * (14,269 × 6,600 + 4,770 × 3,400 + 1,530 × 2,640) / 11,209 = 10,209.
   */
  buildCost: 10_200,
  indexation: 3,
  servicesQuota: 25,
  /** 200,000 / 167 */
  levyPerSqm: 1_198,
  gainsRate: 25,
  vat: 18,
  /** 150,000 / 167 */
  purchasePrice: 898,
  purchaseYear: 2015,
  paymentYears: 2,
  permitYears: 3,
  deliveryYears: 5,
};
export type NumberKey = keyof typeof DEFAULTS;
export type Params = Record<NumberKey, number> & { lot: LotId };
export const DEFAULT_PARAMS: Params = { lot: '149', ...DEFAULTS };

export const LIMITS: Record<NumberKey, [min: number, max: number]> = {
  apartmentSqm: [30, 300],
  apartmentPrice: [1_000, 200_000],
  combinationShare: [1, 99],
  landPrice: [0, 200_000],
  saleCosts: [0, 50],
  buildCost: [1_000, 100_000],
  indexation: [0, 20],
  servicesQuota: [1, 100],
  levyPerSqm: [0, 20_000],
  gainsRate: [0, 60],
  vat: [0, 50],
  purchasePrice: [0, 200_000],
  // Inflation up to 1993 is taxed differently, so earlier purchases are not supported.
  purchaseYear: [1994, 2026],
  paymentYears: [0, 30],
  permitYears: [0, 30],
  deliveryYears: [0, 40],
};

/** Where the sliders go: the likely values, in round steps. Anything within LIMITS can be typed. */
export const SLIDERS: Record<NumberKey, readonly [min: number, max: number, step: number]> = {
  apartmentSqm: [50, 200, 5],
  apartmentPrice: [10_000, 45_000, 500],
  combinationShare: [20, 60, 1],
  landPrice: [2_000, 20_000, 100],
  saleCosts: [0, 10, 0.5],
  buildCost: [5_000, 20_000, 100],
  indexation: [0, 8, 0.5],
  servicesQuota: [5, 100, 5],
  levyPerSqm: [0, 2_500, 50],
  gainsRate: [0, 50, 1],
  vat: [0, 25, 1],
  purchasePrice: [0, 5_000, 50],
  purchaseYear: [1994, 2026, 1],
  paymentYears: [0, 10, 0.5],
  permitYears: [0.5, 10, 0.5],
  deliveryYears: [1, 15, 0.5],
};
