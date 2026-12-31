import { describe, expect, it } from 'vitest';
import { DEFAULT_PARAMS, LOT_IDS, type Params } from '../src/assumptions';
import { areaForOneApartment, cashDeal, combinationDeal, landOf, maxArea, moneySplit, parseArea, servicesDeal, stagesOf, tableLevyPerSqm, type Deal, type FlowKind } from '../src/calc';
import { readParams, slide } from '../src/params';

const AREA_FOR_ONE_APARTMENT = areaForOneApartment(DEFAULT_PARAMS);
/** The full simulator's terms: its land price scenario, the levy of the tables, and an unknown purchase price. */
const FULL: Params = { ...DEFAULT_PARAMS, levyPerSqm: tableLevyPerSqm('149'), purchasePrice: 0, landPrice: 6_900 };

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
    const d = cashDeal(area, FULL);
    near(d.received, cash.sale);
    near(paid(d, 'sale_costs'), cash.costs);
    near(paid(d, 'levy'), cash.levy);
    near(paid(d, 'capital_gains'), cash.gains);
    near(d.bottomLine, cash.sale - cash.costs - cash.levy - cash.gains);
  });

  it('combination', () => {
    const d = combinationDeal(area, FULL);
    near(paid(d, 'levy'), combination.levy);
    near(paid(d, 'services_vat', 36), combination.vat);
    near(paid(d, 'capital_gains', 0), combination.gains);
  });

  it('construction services', () => {
    const d = servicesDeal(area, FULL)!;
    expect(d.apartments).toBe(services.n);
    near(d.received, services.sale);
    near(paid(d, 'sale_costs'), services.costs);
    near(paid(d, 'levy', 0), services.levySale);
    near(paid(d, 'levy', 36), services.levyPermit);
    near(paid(d, 'capital_gains'), services.gains);
    [0, 36, 40, 46, 52, 60].forEach((month, i) => near(paid(d, 'construction', month), services.installments[i]));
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

  const areas = [1, 40, 63, 64, 83.5, 167, 334, 500, 1234.5, maxArea('149')];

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
    const exact = (AREA_FOR_ONE_APARTMENT * 2) / (DEFAULT_PARAMS.combinationShare / 100);
    expect(combinationDeal(exact).completion).toBeNull();
  });
});

describe('taxes', () => {
  it('the levy is split: on the part sold at signing, on the rest at the permit', () => {
    const d = combinationDeal(167);
    near(paid(d, 'levy'), 200066);
    near(paid(d, 'levy', 0), 200066 * 0.65);
    near(paid(d, 'levy', 36), 200066 * 0.35);
    near(paid(cashDeal(167), 'levy', 0), 200066);
  });

  it('the purchase price, indexed and only for the part sold, lowers the capital-gains tax', () => {
    // Expected values: capitalGainsReserve of the full simulator with a basis of 898 × 167 bought in 2015.
    near(paid(combinationDeal(167), 'capital_gains'), 236737);
    near(paid(cashDeal(167), 'capital_gains'), 80431);
    near(paid(servicesDeal(167)!, 'capital_gains'), 19440);
    // No gain, no tax.
    expect(paid(cashDeal(167, { ...DEFAULT_PARAMS, purchasePrice: 10_000 }), 'capital_gains')).toBe(0);
  });

  it('the levy of the official tables', () => {
    near(tableLevyPerSqm('149') * 167, 256939);
  });
});

describe('changing the assumptions', () => {
  it('uses what was typed', () => {
    const { params, errors, changed } = readParams({ combinationShare: '40', apartmentPrice: '30,000' }, '153');
    expect(errors).toEqual({});
    expect(changed).toBe(true);
    expect(params).toEqual({ ...DEFAULT_PARAMS, lot: '153', combinationShare: 40, apartmentPrice: 30_000 });
    expect(combinationDeal(167).apartments / combinationDeal(167, { ...params, lot: '149' }).apartments).toBeCloseTo(35 / 40, 9);
    expect(readParams({ combinationShare: '35' }, '149').changed).toBe(false);
  });

  it('explains mistakes and keeps the default until they are corrected', () => {
    for (const t of ['', 'abc', '0', '100', '3,5', '-4']) {
      const { params, errors } = readParams({ combinationShare: t }, '149');
      expect(errors.combinationShare).toBeTruthy();
      expect(params).toEqual(DEFAULT_PARAMS);
    }
    expect(readParams({ purchaseYear: '2015.5' }, '149').errors.purchaseYear).toBeTruthy();
    const late = readParams({ permitYears: '7' }, '149');
    expect(late.errors.deliveryYears).toBeTruthy();
    expect(late.params).toEqual(DEFAULT_PARAMS);
  });

  it('sliders keep the times in order instead of making a mistake', () => {
    for (const [key, max] of [['approvalYears', 5], ['permitYears', 10], ['deliveryYears', 15]] as const)
      for (let v = key === 'approvalYears' ? 0 : key === 'permitYears' ? 0.5 : 1; v <= max; v += 0.5) {
        const { params, errors } = readParams(slide(DEFAULT_PARAMS, key, v), '149');
        expect(errors).toEqual({});
        expect(params[key]).toBe(v);
      }
    expect(slide(DEFAULT_PARAMS, 'landPrice', 7000)).toEqual({ landPrice: '7,000' });
  });

  it('stays consistent for other lots, times and prices', () => {
    const variants: Partial<Params>[] = [
      ...LOT_IDS.map((lot) => ({ lot })),
      { paymentYears: 0, approvalYears: 0 },
      { paymentYears: 6, permitYears: 1, deliveryYears: 1.1 },
      { buildCost: 60_000, vat: 0, gainsRate: 0, saleCosts: 0 },
      { landPrice: 0 },
      { apartmentSqm: 70, combinationShare: 60 },
    ];
    for (const v of variants) {
      const p = { ...DEFAULT_PARAMS, ...v };
      for (const d of [cashDeal(167, p), combinationDeal(167, p), servicesDeal(167, p)!]) {
        const stages = stagesOf(d, p);
        expect(stages.flatMap((s) => s.flows)).toHaveLength(d.flows.length);
        expect(stages.map((s) => s.month)).toEqual(stages.map((s) => s.month).sort((a, b) => a - b));
        expect(d.bottomLine).toBeCloseTo(d.apartmentsValue + d.received - d.paid, 4);
        for (const s of stages) for (const f of s.flows) if (s.id !== 'building') expect(f.month).toBe(s.month);
      }
    }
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
