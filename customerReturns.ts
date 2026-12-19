import { shift, type Line } from "./domain.ts";
const empty = () => ({ units: 0, returned: 0, value: 0 as number | null });
type Totals = ReturnType<typeof empty>;
function add(sum: Totals, l: Line) {
  sum.units += l.qty;
  sum.returned += l.returnedQty;
  if (!l.returnedQty || sum.value === null) return;
  const amount = l.unitPrice * l.returnedQty;
  sum.value =
    Number.isSafeInteger(l.unitPrice) &&
    l.unitPrice >= 0 &&
    Number.isSafeInteger(sum.value + amount)
      ? sum.value + amount
      : null;
}
function metrics(t: Totals) {
  return {
    ...t,
    rate: t.units ? (t.returned * 100) / t.units : null,
    value: t.units ? t.value : null,
  };
}
export function customerReturns(
  all: Line[],
  store: string,
  currency: string,
  start: string,
  end: string,
) {
  const days = 1 + (Date.parse(end) - Date.parse(start)) / 86400000;
  if (!Number.isInteger(days) || days < 1 || days > 366) throw Error("window");
  const previous = shift(start, -days),
    through = shift(start, -1);
  const totals = [empty(), empty()],
    dates = [new Set<string>(), new Set<string>()];
  const products = new Map<
    string,
    { name?: string; variant?: string; periods: Totals[] }
  >();
  for (const l of all) {
    if (l.store !== store || l.currency !== currency)
      throw Error("mixed scope");
    if (l.date < previous || l.date > end) continue;
    const slot = l.date >= start ? 0 : 1;
    dates[slot].add(l.date);
    if (l.status !== "paid") continue;
    if (
      !Number.isSafeInteger(l.qty) ||
      l.qty <= 0 ||
      !Number.isSafeInteger(l.returnedQty) ||
      l.returnedQty < 0 ||
      l.returnedQty > l.qty
    )
      throw Error("invalid units");
    let row = products.get(l.sku);
    if (!row) {
      row = { name: l.name, variant: l.variant, periods: [empty(), empty()] };
      products.set(l.sku, row);
    }
    add(row.periods[slot], l);
    add(totals[slot], l);
  }
  const covered = dates.map((d) => d.size);
  const complete = covered.every((n) => n === days);
  function compare(periods: Totals[]) {
    const [current, prior] = periods.map(metrics);
    const delta =
      complete && current.rate !== null && prior.rate !== null
        ? current.rate - prior.rate
        : null;
    return { current, prior, delta };
  }
  const rows = Array.from(products, ([sku, { name, variant, periods }]) => ({
    sku,
    name,
    variant,
    ...compare(periods),
  }));
  return {
    store,
    currency,
    start,
    end,
    previous,
    through,
    days,
    covered,
    complete,
    rows,
    ...compare(totals),
  };
}
export type Analysis = ReturnType<typeof customerReturns>;
export type ReturnRow = Analysis["rows"][number];
export function returnsCsv(a: Analysis, rows: ReturnRow[]) {
  const values = (m: ReturnRow["current"]) => [
    m.returned,
    m.units,
    m.rate,
    m.value === null ? null : m.value / 100,
  ];
  return [
    [
      "store",
      "currency",
      "sku",
      "product",
      "variant",
      "order_from",
      "order_to",
      "days_recorded",
      "returned",
      "paid_units",
      "return_pct",
      "gross_return_value",
      "prior_from",
      "prior_to",
      "prior_days_recorded",
      "prior_returned",
      "prior_paid_units",
      "prior_return_pct",
      "prior_gross_return_value",
      "change_pp",
    ],
    ...rows.map((r) => [
      a.store,
      a.currency,
      r.sku,
      r.name ?? "",
      r.variant ?? "",
      a.start,
      a.end,
      a.covered[0],
      ...values(r.current),
      a.previous,
      a.through,
      a.covered[1],
      ...values(r.prior),
      r.delta,
    ]),
  ];
}
