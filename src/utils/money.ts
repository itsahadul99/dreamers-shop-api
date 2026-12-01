/**
 * All monetary amounts in Dreamers Shop API are stored as integer cents
 * to prevent IEEE-754 floating point rounding errors.
 */

export function dollarsToCents(dollars: number): number {
  return Math.round(dollars * 100);
}

export function centsToDollars(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

export function applyPercentDiscount(
  subtotalCents: number,
  percent: number
): number {
  if (subtotalCents <= 0 || percent <= 0) return 0;
  return Math.round((subtotalCents * Math.min(100, percent)) / 100);
}

export function formatEditionStamp(serial: number, total: number): string {
  const padWidth = Math.max(3, String(total).length);
  return `#${String(serial).padStart(padWidth, "0")} / ${String(total).padStart(
    padWidth,
    "0"
  )}`;
}
