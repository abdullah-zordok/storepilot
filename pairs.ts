import type { Line } from "./domain";
type Basket = { id: string; date: string; units: Map<string, number> };
export function baskets(rows: Line[], store: string, currency: string) {
  const orders = new Map<string, Basket>();
  for (const r of rows) {
    if (
      r.store !== store ||
      r.currency !== currency ||
      r.status !== "paid" ||
      r.qty <= r.returnedQty
    )
      continue;
    let b = orders.get(r.orderId);
    if (!b) {
      b = { id: r.orderId, date: r.date, units: new Map() };
      orders.set(r.orderId, b);
    }
    b.units.set(r.sku, (b.units.get(r.sku) ?? 0) + r.qty - r.returnedQty);
  }
  const counts = new Map<string, number>();
  let work = 0;
  for (const b of orders.values()) {
    work += (b.units.size * (b.units.size - 1)) / 2;
    for (const k of b.units.keys()) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return { orders, counts, large: work > 100000 };
}
export function rank(data: ReturnType<typeof baskets>, focus: string) {
  const pairs = new Map<
    string,
    { a: string; b: string; n: number; base: number }
  >();
  if (data.large && !focus) return [];
  function add(a: string, b: string) {
    const key = JSON.stringify([a, b]);
    const entry = pairs.get(key);
    if (entry) entry.n++;
    else pairs.set(key, { a, b, n: 1, base: data.counts.get(a)! });
  }
  for (const { units } of data.orders.values()) {
    if (focus) {
      if (units.has(focus))
        for (const b of units.keys()) if (b !== focus) add(focus, b);
    } else {
      const keys = [...units.keys()].sort();
      for (let i = 0; i < keys.length; i++)
        for (let j = i + 1; j < keys.length; j++) add(keys[i], keys[j]);
    }
  }
  return [...pairs.values()].sort(
    (x, y) => y.n - x.n || x.a.localeCompare(y.a) || x.b.localeCompare(y.b),
  );
}
export function matches(
  data: ReturnType<typeof baskets>,
  a: string,
  b: string,
) {
  return [...data.orders.values()]
    .filter((o) => o.units.has(a) && o.units.has(b))
    .sort((x, y) => y.date.localeCompare(x.date) || x.id.localeCompare(y.id));
}
