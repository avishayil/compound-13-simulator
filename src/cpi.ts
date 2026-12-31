/**
 * Israel's consumer price index: December-to-December changes, and 2026 up to September. Central Bureau of Statistics
 * series, copied from the full simulator (avishayil/10027-33, src/data/cpi.ts). Used to index the purchase price.
 */
const CHANGES: Record<number, number> = {
  1994: 0.145, 1995: 0.081, 1996: 0.106, 1997: 0.07, 1998: 0.086, 1999: 0.013, 2000: 0, 2001: 0.014, 2002: 0.065,
  2003: -0.019, 2004: 0.012, 2005: 0.024, 2006: -0.001, 2007: 0.034, 2008: 0.038, 2009: 0.039, 2010: 0.027, 2011: 0.022,
  2012: 0.016, 2013: 0.018, 2014: -0.002, 2015: -0.01, 2016: -0.002, 2017: 0.003, 2018: 0.008, 2019: -0.004,
  2020: -0.007, 2021: 0.028, 2022: 0.053, 2023: 0.03, 2024: 0.032, 2025: 0.026, 2026: 105.3 / 103.6 - 1,
};
const LAST_YEAR = 2026;

/** From a purchase in the middle of `year` to today (the month is not asked). */
export function cpiFactor(year: number): number {
  let factor = Math.sqrt(1 + CHANGES[year]);
  for (let y = year + 1; y <= LAST_YEAR; y += 1) factor *= 1 + CHANGES[y];
  return factor;
}
