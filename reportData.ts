import { summary, group, reorder, type Line } from "./domain.ts";

export type Selection = "sales" | "stock" | "both";
export type Scope = {
  demo: boolean;
  currency: string;
  days: number;
  lines: Line[];
  all: Line[];
    start: string;
  // Columns the imported file does not have. Their defaults are never saved.
  absent?: string[];
};
export function savable({ absent = [] }: Pick<Scope, "absent">) {
  return {
    sales: !absent.includes("orderId") && !absent.includes("returnedQty"),
    stock: !absent.includes("onHand"),
  };
}
function totals(lines: Line[]) {
  const { units, returns, sales, cost, orders } = summary(lines);
  return { units, returns, sales, cost, orders };
}
// Only this projection crosses the network. Never spread a Line or a filter object.
export function captureReport(scope: Scope, selection: Selection) {
  const { all, lines, days, currency, demo, start } = scope;
  const allowed = savable(scope);
  if (
    (selection !== "stock" && !allowed.sales) ||
    (selection !== "sales" && !allowed.stock)
  )
    throw Error("422");
  const filters = { currency, days };
  const sales = selection !== "stock",
    stock = selection !== "sales";
  const catalog = group(all, "sku"),
    items = group(lines, "sku");
  if (!demo) {
    const payload = { source: "aggregate", filters } as const;
    let onHand = 0,
      suggested = 0,
      low = 0;
    if (stock)
      for (const [sku, [base]] of catalog) {
        const qty = reorder(summary(items.get(sku) ?? []).units, days, base);
        onHand += base.onHand;
        suggested += qty;
        if (qty) low++;
      }
    return {
      ...payload,
      ...(sales ? { sales: totals(lines) } : {}),
      ...(stock
        ? { inventory: { products: catalog.size, low, onHand, suggested } }
        : {}),
    };
  }
  // Demo only. Position links summary buckets, never a source key.
  const weeks = Array.from({ length: Math.ceil(days / 7) }, () => [] as Line[]);
  for (const l of lines)
    weeks[
      Math.floor((Date.parse(l.date) - Date.parse(start)) / 604800000)
    ].push(l);
  const products = Array.from(catalog.keys()).sort();
  return {
    source: "demo",
    filters,
    ...(sales
      ? {
          weeks: weeks.map((rows) => {
            const groups = group(rows, "sku");
            return {
              orders: summary(rows).orders,
              items: products.map((sku) => {
                const { units, returns, sales, cost } = totals(
                  groups.get(sku) ?? [],
                );
                return { units, returns, sales, cost };
              }),
            };
          }),
        }
      : {}),
    ...(stock
      ? {
          inventory: products.map((sku) => {
            const { onHand, leadDays, safety } = catalog.get(sku)![0];
            return {
              onHand,
              leadDays,
              safety,
              units: summary(items.get(sku) ?? []).units,
            };
          }),
        }
      : {}),
  };
}
