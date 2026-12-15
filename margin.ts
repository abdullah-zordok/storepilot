import { summary, type Line } from "./domain.ts";

export function decimal(text: string) {
  return text
    .trim()
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776))
    .replace(/٫/g, ".");
}
function hundredths(text: string) {
  const clean = decimal(text);
  if (!/^(?:\d{1,11}(?:\.\d{1,2})?|\.\d{1,2})$/.test(clean)) return null;
  const [whole, part = ""] = clean.split(".");
  return Number(whole) * 100 + Number(part.padEnd(2, "0"));
}
export function basisPoints(text: string) {
  const value = hundredths(text.trim().replace(/[%٪]$/, ""));
  return value !== null && value <= 10000 ? value : null;
}
export function unitMoney(text: string, units: number, cost = false) {
  const value = hundredths(text);
  return value !== null &&
    (!cost || value <= 99999999) &&
    Number.isSafeInteger(units * value)
    ? value
    : null;
}
type Total = ReturnType<typeof summary>;
export function meets(x: Total, target: number) {
  return (
    x.sales > 0 &&
    x.profit !== null &&
    BigInt(x.profit) * 10000n >= BigInt(target) * BigInt(x.sales)
  );
}
const ceil = (a: bigint, b: bigint) => (a + b - 1n) / b;
export function minimumPrice(
  lines: Line[],
  target: number | null,
  cost?: number,
):
  | { price: number; result: Total; lower: Total; shortfall: number }
  | { error: "empty" | "invalid" | "missing" | "impossible" | "limit" } {
  const totals = summary(lines, { cost });
  if (!totals.units) return { error: "empty" } as const;
  if (
    target === null ||
    !Number.isInteger(target) ||
    target < 0 ||
    target > 10000
  )
    return { error: "invalid" } as const;
  if (totals.cost === null) return { error: "missing" } as const;
  if (totals.cost > 0 && target === 10000)
    return { error: "impossible" } as const;
  // Net sales must be positive even when every retained unit costs zero.
  const revenue =
    totals.cost === 0
      ? 1n
      : ceil(BigInt(totals.cost) * 10000n, BigInt(10000 - target));
  const units = BigInt(totals.units);
  const cents = ceil(revenue + BigInt(totals.discount), units);
  if (cents * units > BigInt(Number.MAX_SAFE_INTEGER))
    return { error: "limit" } as const;
  const price = Number(cents);
  const result = summary(lines, { price, cost });
  const lower = summary(lines, { price: price - 1, cost });
  if (!meets(result, target) || meets(lower, target))
    throw Error("unverified minimum");
  return {
    price,
    result,
    lower,
    shortfall: Number(revenue) - lower.sales,
  } as const;
}
