import {
  balance,
  received,
  storeDay,
  validTargets,
  type Target,
  type Book,
} from "./supply.ts";
import { shift } from "./domain.ts";

export type Resource = {
  ref: string;
  available: number;
  safety: number;
  pending: number;
  cost: number | null;
  vendor: string;
  date: string;
};
export type ShipmentChange = { id: string; ref: string; date: string | null };
export function validDelay(base: string, value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    value > base &&
    Number.isFinite(Date.parse(value)) &&
    shift(value, 0) === value
  );
}
export function allocate(
  book: Book,
  goals: Target[],
  resources: Resource[],
  zone: string,
  include: boolean,
  protect: boolean,
  now = Date.now(),
  change?: ShipmentChange,
) {
  if (!validTargets(goals)) throw Error("invalid targets");
  const today = storeDay(now, zone);
  let matched = false;
  const wanted = new Set(goals.flatMap((g) => g.parts.map((p) => p.ref)));
  const pools = new Map(
    resources
      .filter((s) => wanted.has(s.ref))
      .map((s) => {
        const buffer = protect ? Math.min(s.safety, s.available) : 0;
        const lots: {
          id: string;
          date: string;
          left: number;
          qty: number;
          ordered: number;
        }[] = [];
        const drafts: { id: string; qty: number }[] = [];
        let overdue = 0;
        for (const o of book.orders) {
          const item = o.items.find((i) => i.ref === s.ref);
          if (!item) continue;
          if (o.status === "draft") drafts.push({ id: o.id, qty: item.qty });
          if (o.status !== "open") continue;
          const qty = item.qty - received(o, s.ref);
          if (!qty) continue;
          let date = shift(storeDay(o.issued, zone), item.lead);
          if (date < today) {
            overdue += qty;
            continue;
          }
          if (change && change.ref === s.ref && change.id === o.id) {
            if (matched) throw Error("ambiguous shipment");
            matched = true;
            if (change.date === null) continue;
            if (!validDelay(date, change.date)) throw Error("invalid delay");
            date = change.date;
          }
          lots.push({ id: o.id, date, qty, left: qty, ordered: item.qty });
        }
        lots.sort(
          (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
        );
        return [
          s.ref,
          {
            ...s,
            buffer,
            free: s.available - buffer,
            lots,
            drafts,
            overdue,
            demand: 0,
            short: 0,
            used: 0,
            goals: 0,
          },
        ];
      }),
  );
  if (change && !matched) throw Error("unavailable shipment");
  const results = goals.map((g) => {
    const lines = g.parts.map((p) => {
      const pool = pools.get(p.ref);
      if (!pool) throw Error("unknown product");
      const required = p.units * g.qty;
      pool.demand += required;
      pool.goals++;
      const stock = Math.min(pool.free, required);
      pool.free -= stock;
      const sources: { id: string; qty: number; date: string }[] = [];
      let incoming = 0,
        late = 0;
      for (const lot of pool.lots) {
        if (g.due && lot.date > g.due) {
          late += lot.left;
          continue;
        }
        if (!include) continue;
        const qty = Math.min(required - stock - incoming, lot.left);
        if (qty) {
          lot.left -= qty;
          incoming += qty;
          sources.push({ id: lot.id, qty, date: lot.date });
        }
      }
      const gap = required - stock - incoming;
      pool.used += incoming;
      pool.short += gap;
      return {
        ...p,
        required,
        stock,
        incoming,
        sources,
        gap,
        late,
        cost: gap === 0 ? 0 : pool.cost === null ? null : pool.cost * gap,
      };
    });
    return {
      ...g,
      lines,
      covered: Math.min(
        ...lines.map((l) => Math.floor((l.stock + l.incoming) / l.units)),
      ),
      gap: lines.reduce((s, l) => s + l.gap, 0),
    };
  });
  const bySupplier = new Map<
    string,
    Map<
      string,
      {
        qty: number;
        amount: number | null;
        needs: { due: string; qty: number; name: string }[];
      }
    >
  >();
  for (const g of results)
    for (const l of g.lines) {
      if (!l.gap) continue;
      const pool = pools.get(l.ref)!;
      if (!bySupplier.has(pool.vendor)) bySupplier.set(pool.vendor, new Map());
      const group = bySupplier.get(pool.vendor)!;
      const line = group.get(l.ref) ?? { qty: 0, amount: 0, needs: [] };
      line.qty += l.gap;
      line.amount =
        pool.cost === null || !Number.isSafeInteger(pool.cost * line.qty)
          ? null
          : pool.cost * line.qty;
      line.needs.push({ due: g.due, name: g.name, qty: l.gap });
      line.needs.sort((a, b) => (a.due || "z").localeCompare(b.due || "z"));
      group.set(l.ref, line);
    }
  return {
    today,
    results,
    pools,
    bySupplier,
    short: results.reduce((n, g) => n + g.gap, 0),
  };
}

export function schedule(
  needs: { due: string; qty: number; name: string }[],
  arrival: string,
  qty: number,
) {
  let left = qty;
  return needs.map((n) => {
    const units = Math.min(left, n.qty);
    left -= units;
    return { ...n, units, late: !!n.due && arrival > n.due };
  });
}
export function recheckIncrease(
  book: Book,
  c: import("./supply.ts").Increase,
  source: IncreaseSource,
  now: number,
) {
  const targets = book.targets ?? [];
  const refs = new Set(targets.flatMap((g) => g.parts.map((p) => p.ref)));
  const resources = [...refs].map((ref) => {
    const base = source.item(ref);
    if (!base) throw Error("unknown variant");
    const b = balance(book, ref, now);
    return {
      ref,
      available: base.onHand + b.added + b.adjusted + b.vendorNet,
      safety: base.safety,
      pending: b.pending,
      vendor: base.supplier?.trim() ?? "",
      cost: null,
      date: "",
    };
  });
  const pool = allocate(
    book,
    targets,
    resources,
    source.zone,
    c.include,
    c.protect,
    now,
  ).pools.get(c.ref);
  if (!pool) throw Error("missing target");
  return {
    store: source.store,
    currency: source.currency,
    zone: source.zone,
    ref: pool.ref,
    vendor: pool.vendor,
    available: pool.available,
    short: pool.short,
  };
}
export type IncreaseSource = {
  store: string;
  currency: string;
  zone: string;
  item: (
    ref: string,
  ) => { onHand: number; safety: number; supplier?: string } | undefined;
};
