import type { Book, Order, VendorReturn } from "./supply.ts";
import type { Line } from "./domain.ts";
export const blank = (): Book => ({ version: 1, rev: 0, orders: [] });
export const received = (o: Order, ref: string) =>
  o.moves.reduce((n, m) => n + (m.ref === ref ? m.qty : 0), 0);
export const replaced = (r: VendorReturn) =>
  r.deliveries.reduce((sum, m) => sum + m.qty, 0);
export function balance(book: Book, ref: string, now = Date.now()) {
  let added = 0,
    incoming = 0;
  const arrivals: { day: number; qty: number }[] = [];
  for (const o of book.orders) {
    const line = o.items.find((i) => i.ref === ref);
    if (!line) continue;
    const count = received(o, ref);
    added += count;
    if (o.status === "open" && line.qty > count) {
      const qty = line.qty - count;
      incoming += qty;
      arrivals.push({
        day: Math.max(0, line.lead - Math.floor((now - o.issued) / 86400000)),
        qty,
      });
    }
  }
  const adjusted = (book.adjustments ?? []).reduce(
    (n, a) => (a.ref === ref ? n + a.actual - a.expected : n),
    0,
  );
  let vendorNet = 0,
    pending = 0;
  for (const r of book.returns ?? [])
    if (r.ref === ref) {
      const outstanding = r.qty - replaced(r);
      vendorNet -= outstanding;
      if (r.replace) pending += outstanding;
    }
  return {
    added,
    adjusted,
    vendorNet,
    pending,
    incoming: incoming + pending,
    arrivals,
  };
}

// Same tie-break as the purchase ledger: most recent paid line, then lowest order and line ID.
export function costSource(current: Line | undefined, line: Line) {
  if (line.status !== "paid") return current;
  if (
    !current ||
    line.date > current.date ||
    (line.date === current.date &&
      (line.orderId.localeCompare(current.orderId) ||
        line.lineId.localeCompare(current.lineId)) < 0)
  )
    return line;
  return current;
}
