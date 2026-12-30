/**
 * Every number the simulator assumes, in one place. Fixed for now: the page shows them but does not let the user
 * change them. The values are the base assumptions of the full simulator (avishayil/10027-33, data version
 * 2026-11-28.16), except purchase tax, which is not part of this version (owner decision).
 */
export const A = {
  parcel: {
    areaSqm: 21_258,
    /** Value of the whole parcel before the plan (official allocation table, 106(ב), 23/11/2026). */
    incomingValue: 25_521_300,
  },
  /** Lot 149 — the lot assumed for everyone in this version. */
  lot: {
    id: '149',
    units: 102,
    residentialSqm: 11_209,
    value: 30_360_000,
    /** Share of the lot for every 167 m² of original land. */
    sharePer167: 0.02353,
  },
  apartment: { sizeSqm: 100, pricePerSqm: 25_000 },
  /** A scenario, not an offer. */
  developerPricePerSqm: 6_900,
  saleCostRate: 0.02,
  combinationShare: 0.35,
  construction: {
    costPerSqm: 11_000,
    developerProfit: 0.175,
    annualIndexation: 0.03,
    reserve: 0.1,
    /** Payment milestones: month from signing and share of the price. */
    schedule: [
      { month: 0, share: 0.1 },
      { month: 36, share: 0.15 },
      { month: 40, share: 0.2 },
      { month: 46, share: 0.2 },
      { month: 52, share: 0.2 },
      { month: 60, share: 0.15 },
    ],
  },
  /** Part of the building a developer is expected to release for construction services. */
  servicesQuota: 0.25,
  tax: { levy: 0.5, capitalGains: 0.25, vat: 0.18 },
  /**
   * Months from signing. In a combination the capital-gains tax is due at signing — the general rule (a deferral to
   * plan approval exists under conditions, and is not assumed). A payment to complete an apartment is made once, at
   * delivery.
   */
  timeline: { signing: 0, combinationGainsTax: 0, approval: 6, developerPayment: 24, permit: 36, delivery: 60 },
} as const;
