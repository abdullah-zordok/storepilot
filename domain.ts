import Papa from "papaparse";
export const fields =
  "store currency timezone orderId lineId date sku qty unitPrice unitCost netDiscount returnedQty status customerKey onHand leadDays safety".split(
    " ",
  );
export type Line = {
  supplier?: string;
  name?: string;
  category?: string;
  variant?: string;
  store: string;
  currency: string;
  timezone: string;
  orderId: string;
  lineId: string;
  date: string;
  sku: string;
  qty: number;
  unitPrice: number;
  unitCost: number | null;
  netDiscount: number;
  returnedQty: number;
  status: string;
  customerKey: string;
  onHand: number;
  leadDays: number;
  safety: number;
  row: number;
};
export const shift = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
export function amount(s: string) {
  return /^\d{1,6}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : null;
}
export const risky = (s: string) =>
  /^[\s\u200b-\u200f]*[=+@\-＝＋－＠]|[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(
    s,
  );
export function csv(rows: (string | number | null)[][]) {
  if (rows.some((row) => row.some((v) => typeof v === "string" && risky(v))))
    throw Error("unsafe");
  return "\ufeff" + Papa.unparse(rows);
}
export function parse(raw: string, map: number[] = [], longest = 64) {
  const result = Papa.parse<string[]>(raw.replace(/^\uFEFF/, ""), {
    delimiter: ",",
    skipEmptyLines: true,
  });
  const headers = result.data.shift() || [];
  if (!map.length) map = fields.map((f) => headers.indexOf(f));
  const errors: (readonly [number, string])[] = result.errors.map(
    (e) => [1 + (e.row ?? 0), "quotes"] as const,
  );
  const lines: Line[] = [];
  const fail = (n: number, key: string) => {
    errors.push([n, key]);
  };
  const seen = new Set(),
    stores = new Map(),
    stock = new Map(),
    orders = new Map();
  if (
    map.includes(-1) ||
    new Set(map).size !== fields.length ||
    new Set(headers).size !== headers.length
  )
    fail(1, "columns");
  else
    result.data.forEach((r, i) => {
      const row = i + 2;
      const [
        store,
        currency,
        timezone,
        orderId,
        lineId,
        date,
        sku,
        q,
        p,
        c,
        d,
        b,
        status,
        customerKey,
        h,
        l,
        a,
      ] = map.map((j) => r[j]?.trim() || "");
      if (
        r.length !== headers.length ||
        [store, orderId, lineId, sku, customerKey].some(
          (s) => !s || s.length > longest || risky(s),
        )
      )
        return fail(row, "text");
      if (
        !/^(SAR|AED|USD|EUR|EGP|QAR|GBP)$/.test(currency) ||
        !["paid", "cancelled"].includes(status)
      )
        return fail(row, "format");
      if (
        !/^20\d\d-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        shift(date, 0) !== date
      )
        return fail(row, "dateError");
      if (!stores.has(store)) {
        try {
          new Intl.DateTimeFormat("en", { timeZone: timezone });
        } catch {
          return fail(row, "zone");
        }
        stores.set(store, currency + timezone);
      }
      if (stores.get(store) !== currency + timezone) return fail(row, "zone");
      const id = JSON.stringify([store, orderId, lineId]);
      if (seen.has(id)) return fail(row, "duplicate");
      seen.add(id);
      const order = JSON.stringify([store, orderId]);
      if (orders.has(order) && orders.get(order) !== date + customerKey)
        return fail(row, "order");
      orders.set(order, date + customerKey);
      const unitPrice = amount(p),
        unitCost = amount(c),
        netDiscount = amount(d);
      if (
        ![q, b, h, l, a].every((v) => /^\d{1,6}$/.test(v)) ||
        +q < 1 ||
        +q > 1000 ||
        unitPrice === null ||
        netDiscount === null ||
        (c && unitCost === null)
      )
        return fail(row, "number");
      if (+b > +q) return fail(row, "returned");
      const key = JSON.stringify([store, sku]),
        extra: Record<string, string> = Object.fromEntries(
          ["name", "category", "variant", "supplier"]
            .map((f) => [f, r[headers.indexOf(f)]?.trim()])
            .filter(([, v]) => !!v),
        ),
        inv = JSON.stringify([h, l, a, extra]);
      if (Object.values(extra).some((v) => v.length > longest || risky(v)))
        return fail(row, "text");
      if (stock.has(key) && stock.get(key) !== inv)
        return fail(row, "inventory");
      stock.set(key, inv);
      lines.push({
        store,
        currency,
        timezone,
        orderId,
        lineId,
        date,
        sku,
        qty: +q,
        unitPrice,
        unitCost,
        netDiscount,
        returnedQty: +b,
        status,
        customerKey,
        onHand: +h,
        leadDays: +l,
        safety: +a,
        ...extra,
        row,
      });
    });
  if (!result.data.length || result.data.length > 30000) fail(1, "size");
  return { lines, headers, map, errors, preview: result.data.slice(0, 3) };
}
export function summary(
  lines: Line[],
  override: { price?: number; cost?: number } = {},
) {
  let units = 0,
    sales = 0,
    total = 0,
    returns = 0,
    discount = 0,
    missing = 0;
  const ids = new Set();
  for (const l of lines) {
    if (l.status === "cancelled") continue;
    ids.add(l.orderId);
    const n = l.qty - l.returnedQty,
      c = override.cost ?? l.unitCost;
    units += n;
    returns += l.returnedQty;
    // A fully returned line has no retained units or remaining sale.
    if (!n) continue;
    discount += l.netDiscount;
    sales += n * (override.price ?? l.unitPrice) - l.netDiscount;
    if (c === null && n) missing++;
    total += (c ?? 0) * n;
  }
  const profit = missing ? null : sales - total;
  return {
    units,
    sales,
    returns,
    discount,
    missing,
    cost: missing ? null : total,
    profit,
    margin: profit !== null && sales > 0 ? (profit / sales) * 100 : null,
    orders: ids.size,
  };
}
export function group(lines: Line[], field: "sku" | "customerKey" | "date") {
  const m = new Map<string, Line[]>();
  for (const l of lines) {
    const key = l[field];
    if (!m.has(key)) m.set(key, []);
    m.get(key)!.push(l);
  }
  return m;
}
export const reorder = (
  units: number,
  days: number,
  l: Pick<Line, "leadDays" | "safety" | "onHand">,
) => Math.max(0, Math.ceil((units * l.leadDays) / days + l.safety - l.onHand));
