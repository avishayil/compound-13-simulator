import { describe, expect, it } from 'vitest';
import { A } from '../src/assumptions';
import { AREA_FOR_ONE_APARTMENT, cashDeal, combinationDeal, landOf, MAX_AREA, moneySplit, parseArea, servicesDeal, stagesOf, type Deal, type FlowKind } from '../src/calc';

const paid = (d: Deal, kind: FlowKind, month?: number) =>
  d.flows.filter((f) => f.kind === kind && (month === undefined || f.month === month)).reduce((s, f) => s + f.amount, 0);
/** Within ₪1 of the full simulator, whose ledger amounts below are rounded to whole shekels. */
const near = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);

/**
 * Amounts produced by the full simulator (avishayil/10027-33 at 85d833e, analyzeProfile with its default terms, lot
 * 149, unknown purchase price): routes S01 (cash), S02 (combination) and S03-N (N apartments in construction services,
 * the rest sold to the developer).
 */
const REFERENCE = [
  {
    area: 83.5,
    cash: { sale: 576150, costs: 11523, levy: 128470, gains: 109039 },
    combination: { levy: 128470, vat: 107382, gains: 128265 },
    services: { n: 1, sale: 139255, costs: 2785, levySale: 31051, gains: 26355, levyPermit: 97419, installments: [152515, 249986, 336615, 341627, 346713, 265210] },
  },
  {
    area: 167,
    cash: { sale: 1152300, costs: 23046, levy: 256939, gains: 218079 },
    combination: { levy: 256939, vat: 214763, gains: 256530 },
    services: { n: 2, sale: 278511, costs: 5570, levySale: 62102, gains: 52710, levyPermit: 194837, installments: [305030, 499972, 673230, 683254, 693427, 530420] },
  },
  {
    area: 334,
    cash: { sale: 2304600, costs: 46092, levy: 513879, gains: 436157 },
    combination: { levy: 513879, vat: 429526, gains: 513059 },
    services: { n: 5, sale: 120127, costs: 2403, levySale: 26786, gains: 22735, levyPermit: 487093, installments: [762575, 1249929, 1683074, 1708134, 1733567, 1326050] },
  },
];

describe.each(REFERENCE)('$area m² matches the full simulator', ({ area, cash, combination, services }) => {
  it('cash', () => {
    const d = cashDeal(area);
    near(d.received, cash.sale);
    near(paid(d, 'sale_costs'), cash.costs);
    near(paid(d, 'levy'), cash.levy);
    near(paid(d, 'capital_gains'), cash.gains);
    near(d.bottomLine, cash.sale - cash.costs - cash.levy - cash.gains);
  });

  it('combination', () => {
    const d = combinationDeal(area);
    near(paid(d, 'levy', 36), combination.levy);
    near(paid(d, 'services_vat', 36), combination.vat);
    near(paid(d, 'capital_gains', 0), combination.gains);
  });

  it('construction services', () => {
    const d = servicesDeal(area)!;
    expect(d.apartments).toBe(services.n);
    near(d.received, services.sale);
    near(paid(d, 'sale_costs'), services.costs);
    near(paid(d, 'levy', 24), services.levySale);
    near(paid(d, 'levy', 36), services.levyPermit);
    near(paid(d, 'capital_gains'), services.gains);
    A.construction.schedule.forEach((s, i) => near(paid(d, 'construction', s.month), services.installments[i]));
  });
});

describe('the deals', () => {
  it('capital-gains tax is due at signing in every deal (the full simulator has it later)', () => {
    for (const d of [cashDeal(167), combinationDeal(167), servicesDeal(167)!]) {
      const months = d.flows.filter((f) => f.kind === 'capital_gains').map((f) => f.month);
      expect(months).toEqual([0]);
    }
    // Only on the part sold: 0.64 of 2.64 in construction services, against all of it in a cash deal.
    const part = servicesDeal(167)!.rightsSold / landOf(167).rights;
    expect(paid(servicesDeal(167)!, 'capital_gains')).toBeCloseTo(paid(cashDeal(167), 'capital_gains') * part, 4);
  });

  const areas = [1, 40, 63, 64, 83.5, 167, 334, 500, 1234.5, MAX_AREA];

  it('every stage adds up to the totals', () => {
    for (const a of areas)
      for (const d of [cashDeal(a), combinationDeal(a), servicesDeal(a)]) {
        if (!d) continue;
        const flows = stagesOf(d).flatMap((s) => s.flows);
        expect(flows).toHaveLength(d.flows.length);
        const m = moneySplit(d);
        expect(m.left + m.construction + m.taxesAndCosts).toBeCloseTo(m.total, 4);
        expect(Math.min(m.left, m.construction, m.taxesAndCosts)).toBeGreaterThanOrEqual(0);
        expect(d.bottomLine).toBeCloseTo(d.apartmentsValue + d.received - d.paid, 4);
      }
  });

  it('construction services use all the rights and are not capped at one apartment', () => {
    for (const a of areas) {
      const d = servicesDeal(a);
      if (d) expect(d.apartments + d.rightsSold).toBeCloseTo(landOf(a).rights, 6);
    }
    expect(servicesDeal(167)!.apartments).toBe(2);
    expect(servicesDeal(334)!.apartments).toBe(5);
  });

  it('construction services need enough land for one whole apartment', () => {
    expect(servicesDeal(AREA_FOR_ONE_APARTMENT - 0.01)).toBeNull();
    expect(servicesDeal(AREA_FOR_ONE_APARTMENT)!.apartments).toBe(1);
  });

  it('completing a combination costs the missing part at market price — with no purchase tax', () => {
    const d = combinationDeal(167);
    expect(d.apartments).toBeCloseTo(0.9231, 4);
    expect(d.completion!.apartments).toBe(1);
    near(d.completion!.cost, 192208);
    // A whole number of apartments needs no completion.
    const exact = (AREA_FOR_ONE_APARTMENT * 2) / A.combinationShare;
    expect(combinationDeal(exact).completion).toBeNull();
  });
});

describe('reading the area', () => {
  it('accepts plain numbers and thousands separators', () => {
    expect(parseArea(' 167 ').area).toBe(167);
    expect(parseArea('83.5').area).toBe(83.5);
    expect(parseArea('1,234.5').area).toBe(1234.5);
  });
  it('explains everything else', () => {
    // "83,5" must not silently become 835.
    for (const t of ['', '0', '-5', 'abc', '83,5', '1e3', '7098']) {
      const r = parseArea(t);
      expect(r.area).toBeNull();
      expect(r.error).toBeTruthy();
    }
    expect(parseArea('7097').area).toBe(7097);
  });
});
