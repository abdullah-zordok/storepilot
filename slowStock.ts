import { shift, type Line } from "./domain.ts";
import type { Book } from "./supply.ts";
import { balance, costSource } from "./stockBalance.ts";

export const windows = [7, 14, 30, 60, 90] as const;
export type WindowDays = (typeof windows)[number];
export type Status = "slow" | "active" | "short";
type RecordForSku = {
  base: Line;
  cost?: Line;
  first: string;
  sale: string | null;
  units: number[];
};

// One pass over the store. Keep bounded buckets per SKU, not a copy of each order.
export function indexSales(
  all: Line[],
  store: string,
  currency: string,
  last: string,
) {
  const starts = windows.map((days) => shift(last, 1 - days));
  const dates = new Set<string>();
  const products = new Map<string, RecordForSku>();
  for (const l of all) {
    if (l.store !== store || l.currency !== currency || l.date > last)
      throw Error("mixed scope");
    if (l.date >= starts[starts.length - 1]) dates.add(l.date);
    let p = products.get(l.sku);
    if (!p) {
      p = { base: l, first: l.date, sale: null, units: windows.map(() => 0) };
      products.set(l.sku, p);
    }
    if (l.date < p.first) p.first = l.date;
    p.cost = costSource(p.cost, l);
    if (l.status !== "paid" || l.returnedQty >= l.qty) continue;
    if (!p.sale || l.date > p.sale) p.sale = l.date;
    for (let i = starts.length - 1; i >= 0 && l.date >= starts[i]; i--)
      p.units[i] += l.qty - l.returnedQty;
  }
  return { products, dates, starts, last, store, currency };
}
export function available(
  index: ReturnType<typeof indexSales>,
  book: Book,
  refs: Map<string, string>,
) {
  const items = [];
  for (const [sku, p] of index.products) {
    const ref = refs.get(JSON.stringify([index.store, sku]));
    if (!ref) throw Error("unknown product");
    const { added, adjusted, vendorNet } = balance(book, ref);
    const qty = p.base.onHand + added + adjusted + vendorNet;
    if (qty <= 0) continue;
    const cost = p.cost?.unitCost ?? null;
    const { name, variant } = p.base;
    items.push({
      ref,
      sku,
      name,
      variant,
      qty,
      cost,
      value: cost === null ? null : cost * qty,
      first: p.first,
      sale: p.sale,
      age: p.sale
        ? (Date.parse(index.last) - Date.parse(p.sale)) / 86400000
        : null,
      units: p.units,
      search: [sku, name, variant].join(" ").toLowerCase(),
    });
  }
  return items;
}
export function analyze(
  index: ReturnType<typeof indexSales>,
  items: ReturnType<typeof available>,
  days: WindowDays,
) {
  const i = windows.indexOf(days),
    start = index.starts[i];
  const missing = days - [...index.dates].filter((d) => d >= start).length;
  const counts = { slow: 0, active: 0, short: 0 };
  let units = 0,
    value = 0,
    unknown = 0;
  const rows = items.map((p) => {
    const sold = p.units[i];
    const reason = sold
      ? "sale"
      : missing
        ? "gap"
        : p.first > start
          ? "new"
          : "idle";
    const status: Status = sold
      ? "active"
      : reason === "idle"
        ? "slow"
        : "short";
    counts[status]++;
    if (status === "slow") {
      units += p.qty;
      if (p.value === null) unknown++;
      else value += p.value;
    }
    return { ...p, status, reason, sold };
  });
  return { rows, counts, start, missing, units, value, unknown };
}
export type StockRow = ReturnType<typeof analyze>["rows"][number];
export function reviewCsv(
  rows: StockRow[],
  store: string,
  currency: string,
  start: string,
  last: string,
) {
  return [
    [
      "store",
      "currency",
      "from",
      "through",
      "sku",
      "name",
      "variant",
      "status",
      "reason",
      "first_record",
      "last_net_sale",
      "days_since",
      "window_net_units",
      "available",
      "unit_cost",
      "stock_cost",
    ],
    ...rows.map((r) => [
      store,
      currency,
      start,
      last,
      r.sku,
      r.name ?? "",
      r.variant ?? "",
      r.status,
      r.reason,
      r.first,
      r.sale,
      r.age,
      r.sold,
      r.qty,
      r.cost === null ? null : r.cost / 100,
      r.value === null ? null : r.value / 100,
    ]),
  ];
}
