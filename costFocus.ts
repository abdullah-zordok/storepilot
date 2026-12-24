import { summary, type Line } from "./domain.ts";

export type Focus = {
  sku: string;
  units: number;
  sales: number;
  margin: number | null;
  // Average cost of a retained unit now, and the reduced cost to negotiate.
  cost: number;
  target: number;
  after: number | null;
  gain: number;
};
// Same units, same price, same discounts: only the unit cost moves. The reduced
// cost is rounded to whole halalas first and the gain is computed from it, so
// typing that cost in the product simulator gives exactly the same profit.
export function costFocus(products: Map<string, Line[]>, percent: number) {
  if (!Number.isInteger(percent) || percent < 1 || percent > 99)
    throw Error("percent");
  const rows: Focus[] = [];
  let unknown = 0,
    idle = 0;
  for (const [sku, lines] of products) {
    const now = summary(lines);
    if (now.units <= 0) {
      idle++;
      continue;
    }
    if (now.cost === null || now.profit === null) {
      unknown++;
      continue;
    }
    // Never above the current average, even for a cost of a few halalas.
    const target = Math.min(
      Math.floor(now.cost / now.units),
      Math.round((now.cost * (100 - percent)) / (100 * now.units)),
    );
    const next = summary(lines, { cost: target });
    rows.push({
      sku,
      units: now.units,
      sales: now.sales,
      margin: now.margin,
      cost: Math.round(now.cost / now.units),
      target,
      after: next.margin,
      gain: next.profit! - now.profit,
    });
  }
  rows.sort(
    (a, b) =>
      b.gain - a.gain || b.units - a.units || (a.sku < b.sku ? -1 : 1),
  );
  return { rows, unknown, idle };
}
