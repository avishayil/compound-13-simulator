const money = new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', maximumFractionDigits: 0 });
const upTo2 = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 2 });

/** A number with up to two decimals: 0.92, 2.64, 167. */
export const formatNumber = (x: number) => upTo2.format(x);

/** What the user or the assumptions say is shown as it is. */
export const formatMoneyExact = (x: number) => `₪${x.toLocaleString('he-IL')}`;

/** Estimates are rounded to the nearest ₪1,000, so they do not look exact. */
export const formatMoney = (x: number) => money.format(Math.round(x / 1000) * 1000);
