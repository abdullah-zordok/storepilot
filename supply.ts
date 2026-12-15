import { risky, shift } from "./domain.ts";
export type Item = {
  ref: string;
  qty: number;
  cost: number | null;
  lead: number;
};
export type Proposal = Item & { vendor: string };
export type Movement = { ref: string; qty: number; time: number };
export type Order = {
  id: string;
  vendor: string;
  items: Item[];
  status: "draft" | "open" | "cancelled" | "done";
  issued: number;
  moves: Movement[];
  goal?: GoalTag;
};
export const reasons = [
  "damage",
  "loss",
  "found",
  "recount",
  "correction",
] as const;
export type Reason = (typeof reasons)[number];
export type Count = {
  id: string;
  ref: string;
  expected: number;
  actual: number;
  reason: Reason;
};
export type Adjustment = Count & { time: number };
export const returnReasons = ["defect", "wrong", "transit", "surplus"] as const;
export type ReturnReason = (typeof returnReasons)[number];
export type Delivery = { id: string; time: number; qty: number };
export type VendorReturn = {
  id: string;
  batch: string;
  ref: string;
  qty: number;
  time: number;
  reason: ReturnReason;
  replace: boolean;
  deliveries: Delivery[];
};
export type Target = {
  id: string;
  name: string;
  due: string;
  qty: number;
  parts: { ref: string; units: number }[];
};
export function validTargets(goals: Target[]) {
  if (!Array.isArray(goals)) return false;
  const keys = new Set<string>(),
    names = new Set<string>(),
    ids = new Set<string>();
  for (const g of goals) {
    if (
      !g ||
      !validVendor(g.name) ||
      typeof g.due !== "string" ||
      typeof g.id !== "string" ||
      !/^[a-f0-9-]{36}$/.test(g.id) ||
      !quantity(g.qty) ||
      g.qty > 9999 ||
      !Array.isArray(g.parts) ||
      g.parts.length !== 2 ||
      g.parts.some(
        (p) =>
          !p ||
          !/^[a-f0-9]{32}$/.test(p.ref) ||
          !quantity(p.units) ||
          p.units > 999,
      ) ||
      g.parts[0].ref === g.parts[1].ref
    )
      return false;
    if (
      g.due &&
      (!/^\d{4}-\d\d-\d\d$/.test(g.due) ||
        !Number.isFinite(Date.parse(g.due)) ||
        shift(g.due, 0) !== g.due)
    )
      return false;
    const name = g.name.trim().toLowerCase(),
      key = JSON.stringify([
        g.due,
        g.qty,
        g.parts.map((p) => [p.ref, p.units]).sort(),
      ]);
    if (names.has(name) || keys.has(key) || ids.has(g.id)) return false;
    keys.add(key);
    ids.add(g.id);
    names.add(name);
  }
  return true;
}
export type Book = {
  targets?: Target[];
  version: 1;
  rev: number;
  orders: Order[];
  adjustments?: Adjustment[];
  returns?: VendorReturn[];
};
function validCount(a: Count) {
  return (
    /^[a-f0-9-]{36}$/.test(a.id) &&
    /^[a-f0-9]{32}$/.test(a.ref) &&
    Number.isSafeInteger(a.expected) &&
    a.expected >= 0 &&
    Number.isSafeInteger(a.actual) &&
    a.actual >= 0 &&
    a.expected !== a.actual &&
    reasons.includes(a.reason)
  );
}
export const blank = (): Book => ({ version: 1, rev: 0, orders: [] });
export type IncreaseContext = {
  store: string;
  currency: string;
  ref: string;
  vendor: string;
  available: number;
  short: number;
  zone: string;
};
export type Increase = IncreaseContext & {
  op: "increase";
  id: string;
  rev: number;
  today: string;
  prior: number;
  delta: number;
  cost: number | null;
  lead: number;
  include: boolean;
  protect: boolean;
  confirmedVendor: boolean;
};
export type Command =
  | Increase
  | { op: "priorities"; targets: Target[]; revision: number }
  | {
      op: "sendBack";
      id: string;
      batch: string;
      ref: string;
      qty: number;
      reason: ReturnReason;
      replace: boolean;
      base: number;
      expected: number;
      revision: number;
    }
  | {
      op: "replace";
      id: string;
      parent: string;
      total: number;
      revision: number;
    }
  | { op: "adjust"; count: Count; revision: number; base: number }
  | {
      op: "draft";
      items: Proposal[];
      review?: { rev: number; today: string; zone: string };
      goal?: GoalTag & { rev: number; today: string; zone: string };
    }
  | { op: "issue" | "cancel"; id: string }
  | { op: "receive"; id: string; totals: Record<string, number> };
export const received = (o: Order, ref: string) =>
  o.moves.reduce((n, m) => n + (m.ref === ref ? m.qty : 0), 0);
export function validVendor(v: string) {
  return (
    typeof v === "string" && v.trim().length > 0 && v.length <= 64 && !risky(v)
  );
}
const quantity = (n: number) =>
  Number.isSafeInteger(n) && n > 0 && n <= 9999999;
const validItem = (i: Item) =>
  /^[a-f0-9]{32}$/.test(i.ref) &&
  quantity(i.qty) &&
  Number.isInteger(i.lead) &&
  i.lead >= 0 &&
  i.lead <= 999999 &&
  (i.cost === null || (Number.isSafeInteger(i.cost) && i.cost >= 0));
export function check(book: Book) {
  if (
    book.version !== 1 ||
    !Number.isSafeInteger(book.rev) ||
    book.rev < 0 ||
    !Array.isArray(book.orders) ||
    new Set(book.orders.map((o) => o.id)).size !== book.orders.length
  )
    throw Error("book");
  for (const o of book.orders) {
    if (
      !/^PO-\d+$/.test(o.id) ||
      !validVendor(o.vendor) ||
      !["draft", "open", "cancelled", "done"].includes(o.status) ||
      !Array.isArray(o.items) ||
      !o.items.length ||
      new Set(o.items.map((i) => i.ref)).size !== o.items.length ||
      !o.items.every(validItem) ||
      !Array.isArray(o.moves) ||
      !Number.isSafeInteger(o.issued)
    )
      throw Error("order");
    for (const m of o.moves)
      if (
        !quantity(m.qty) ||
        !o.items.some((i) => i.ref === m.ref) ||
        !Number.isSafeInteger(m.time)
      )
        throw Error("movement");
    if (
      o.items.some((i) => received(o, i.ref) > i.qty) ||
      (o.status === "draft" && o.moves.length) ||
      (o.status === "done" && o.items.some((i) => received(o, i.ref) !== i.qty))
    )
      throw Error("amount");
  }
  const entries = book.adjustments ?? [];
  if (
    !Array.isArray(entries) ||
    new Set(entries.map((a) => a.id)).size !== entries.length ||
    entries.some(
      (a) =>
        !validCount(a) ||
        !Number.isSafeInteger(a.time) ||
        !Number.isFinite(new Date(a.time).getTime()),
    )
  )
    throw Error("invalid ledger");
  if (book.targets !== undefined && !validTargets(book.targets))
    throw Error("invalid targets");
  verifyReturns(book);
  return book;
}
export function transition(
  book: Book,
  rev: number,
  c: Command,
  time = Date.now(),
  context?: IncreaseContext,
): Book {
  check(book);
  if (book.rev !== rev) throw Error("stale");
  const next = structuredClone(book);
  next.rev++;
  if (c.op === "increase") {
    if (
      !context ||
      context.store !== c.store ||
      context.currency !== c.currency ||
      context.ref !== c.ref ||
      context.zone !== c.zone ||
      context.available !== c.available ||
      context.short !== c.short ||
      c.rev !== rev ||
      storeDay(time, c.zone) !== c.today
    )
      throw Error("stale draft review");
    const matches = next.orders.filter(
      (o) => o.status === "draft" && o.items.some((i) => i.ref === c.ref),
    );
    const o = matches[0];
    if (
      matches.length !== 1 ||
      o.id !== c.id ||
      o.goal ||
      o.vendor !== c.vendor ||
      (context.vendor ? context.vendor !== o.vendor : !c.confirmedVendor)
    )
      throw Error("ambiguous draft");
    const line = o.items.find((i) => i.ref === c.ref)!;
    if (
      line.qty !== c.prior ||
      line.cost !== c.cost ||
      line.lead !== c.lead ||
      !quantity(c.delta) ||
      !quantity(line.qty + c.delta) ||
      line.qty + c.delta > context.short
    )
      throw Error("invalid increase");
    line.qty += c.delta;
  } else if (c.op === "priorities") {
    if (c.revision !== rev || !validTargets(c.targets))
      throw Error("stale or duplicate targets");
    next.targets = structuredClone(c.targets);
  } else if (c.op === "sendBack") {
    const b = lots(book).find((l) => l.batch === c.batch);
    if (
      !b ||
      b.ref !== c.ref ||
      c.revision !== rev ||
      !quantity(c.qty) ||
      c.qty > b.remaining ||
      !Number.isSafeInteger(c.base) ||
      c.base < 0
    )
      throw Error("invalid receipt");
    const current = balance(book, b.ref);
    const available =
      c.base + current.added + current.adjusted + current.vendorNet;
    if (available !== c.expected || available < c.qty)
      throw Error("insufficient or stale stock");
    next.returns = [
      ...(book.returns ?? []),
      {
        id: c.id,
        batch: c.batch,
        ref: c.ref,
        qty: c.qty,
        reason: c.reason,
        replace: c.replace,
        time,
        deliveries: [],
      },
    ];
  } else if (c.op === "replace") {
    const r = next.returns?.find((r) => r.id === c.parent);
    if (
      !r?.replace ||
      c.revision !== rev ||
      !quantity(c.total) ||
      c.total > r.qty ||
      c.total <= replaced(r)
    )
      throw Error("invalid replacement");
    r.deliveries.push({ id: c.id, time, qty: c.total - replaced(r) });
  } else if (c.op === "adjust") {
    const a = c.count;
    if (
      c.revision !== book.rev ||
      !validCount(a) ||
      !Number.isSafeInteger(c.base) ||
      c.base < 0 ||
      book.adjustments?.some((m) => m.id === a.id)
    )
      throw Error("invalid count");
    const b = balance(book, a.ref);
    if (c.base + b.added + b.adjusted + b.vendorNet !== a.expected)
      throw Error("stale balance");
    next.adjustments = [...(book.adjustments ?? []), { ...a, time }];
  } else if (c.op === "draft") {
    if (
      !c.items.length ||
      new Set(c.items.map((i) => i.ref)).size !== c.items.length
    )
      throw Error("empty");
    if (
      c.goal &&
      (c.goal.rev !== rev ||
        c.goal.today !== storeDay(time, c.goal.zone) ||
        activeGoal(book, c.goal.key).length ||
        !quantity(c.goal.target))
    )
      throw Error("changed or duplicate goal");
    if (c.review) {
      if (
        c.review.rev !== rev ||
        c.review.today !== storeDay(time, c.review.zone)
      )
        throw Error("stale review");
      const refs = new Set(c.items.map((i) => i.ref));
      if (
        book.orders.some(
          (o) => o.status === "draft" && o.items.some((i) => refs.has(i.ref)),
        )
      )
        throw Error("overlapping draft");
    }
    const groups = new Map<string, Item[]>();
    for (const { vendor, ...item } of c.items) {
      if (!validVendor(vendor) || !validItem(item)) throw Error("invalid");
      const key = vendor.trim();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(item);
    }
    for (const [vendor, items] of groups)
      next.orders.push({
        id: "PO-" + (1001 + next.orders.length),
        ...(c.goal
          ? {
              goal: { key: c.goal.key, target: c.goal.target, due: c.goal.due },
            }
          : {}),
        vendor,
        items,
        status: "draft",
        issued: 0,
        moves: [],
      });
  } else {
    const o = next.orders.find((o) => o.id === c.id);
    if (!o || o.status === "cancelled" || o.status === "done")
      throw Error("closed");
    if (c.op === "cancel") o.status = "cancelled";
    else if (c.op === "issue") {
      if (o.status !== "draft") throw Error("issued");
      o.status = "open";
      o.issued = time;
    } else if (c.op === "receive") {
      if (o.status !== "open" || !Object.keys(c.totals).length)
        throw Error("not open");
      for (const [ref, total] of Object.entries(c.totals)) {
        const line = o.items.find((i) => i.ref === ref);
        const delta = total - received(o, ref);
        if (!line || !quantity(delta) || total > line.qty)
          throw Error("duplicate or excessive");
        o.moves.push({ ref, qty: delta, time });
      }
      if (o.items.every((i) => received(o, i.ref) === i.qty)) o.status = "done";
    }
  }
  return check(next);
}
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
export function forecast(
  stock: number,
  daily: number,
  arrivals: { day: number; qty: number }[],
  horizon = 14,
) {
  let units = stock;
  return Array.from({ length: horizon + 1 }, (_, day) => {
    const inbound = arrivals.reduce(
      (s, a) => s + (a.day === day ? a.qty : 0),
      0,
    );
    const gap = day > 0 && units + 1e-8 < daily;
    units = Math.max(0, units - (day ? daily : 0)) + inbound;
    return { day, inbound, units: Math.round(units * 100) / 100, gap };
  });
}

export function receiptCode(id: string, index: number) {
  return id + "-" + String(index + 1).padStart(3, "0");
}
export const replaced = (r: VendorReturn) =>
  r.deliveries.reduce((sum, m) => sum + m.qty, 0);
export function lots(book: Book) {
  const returned = new Map<string, number>();
  for (const r of book.returns ?? [])
    returned.set(r.batch, (returned.get(r.batch) ?? 0) + r.qty);
  return book.orders
    .flatMap((o) =>
      o.moves.map((m, i) => {
        const batch = receiptCode(o.id, i);
        return {
          ...m,
          batch,
          order: o.id,
          vendor: o.vendor,
          remaining: m.qty - (returned.get(batch) ?? 0),
        };
      }),
    )
    .sort((a, b) => b.time - a.time);
}
function verifyReturns(book: Book) {
  if (book.returns === undefined) return;
  if (!Array.isArray(book.returns)) throw Error("invalid returns");
  const batches = new Map(lots(book).map((l) => [l.batch, l]));
  const seen = new Set<string>();
  const validate = (m: Delivery) => {
    if (
      !/^[a-f0-9-]{36}$/.test(m.id) ||
      seen.has(m.id) ||
      !quantity(m.qty) ||
      !Number.isSafeInteger(m.time) ||
      !Number.isFinite(new Date(m.time).getTime())
    )
      throw Error("invalid movement");
    seen.add(m.id);
  };
  for (const r of book.returns) {
    validate(r);
    const b = batches.get(r.batch);
    if (
      !b ||
      r.ref !== b.ref ||
      b.remaining < 0 ||
      !returnReasons.includes(r.reason) ||
      typeof r.replace !== "boolean" ||
      !Array.isArray(r.deliveries) ||
      (!r.replace && r.deliveries.length)
    )
      throw Error("invalid return");
    r.deliveries.forEach(validate);
    if (replaced(r) > r.qty) throw Error("too many replacements");
  }
}
export function vendorEvents(book: Book) {
  return (book.returns ?? [])
    .flatMap((r) => [
      {
        id: r.id,
        parent: r.id,
        ref: r.ref,
        batch: r.batch,
        reason: r.reason,
        time: r.time,
        delta: -r.qty,
      },
      ...r.deliveries.map((m) => ({
        id: m.id,
        parent: r.id,
        ref: r.ref,
        batch: r.batch,
        reason: r.reason,
        time: m.time,
        delta: m.qty,
      })),
    ])
    .reverse()
    .sort((a, b) => b.time - a.time);
}

export type GoalTag = { key: string; target: number; due: string };
export function activeGoal(book: Book, key: string) {
  return book.orders.filter(
    (o) => o.goal?.key === key && (o.status === "draft" || o.status === "open"),
  );
}
export function storeDay(time: number, zone: string) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(time);
}
export function requirements(
  book: Book,
  parts: {
    ref: string;
    units: number;
    available: number;
    cost: number | null;
    lead: number;
  }[],
  target: number,
  due: string,
  include: boolean,
  zone: string,
  now = Date.now(),
) {
  const today = storeDay(now, zone);
  if (
    !quantity(target) ||
    target > 9999 ||
    parts.length !== 2 ||
    parts[0].ref === parts[1].ref ||
    parts.some((p) => !quantity(p.units) || p.units > 999) ||
    (due &&
      (!/^\d{4}-\d\d-\d\d$/.test(due) ||
        due < today ||
        !Number.isFinite(Date.parse(due)) ||
        shift(due, 0) !== due))
  )
    return null;
  const key = JSON.stringify(
    parts.map((p) => [p.ref, p.units * target]).sort(),
  );
  const lines = parts.map((p) => {
    const required = p.units * target,
      short = Math.max(0, required - p.available);
    let eligible = 0,
      late = 0,
      overdue = 0;
    const unknown = balance(book, p.ref, now).pending;
    const arrivals: { id: string; eta: string; qty: number; kind: string }[] =
      [];
    for (const o of book.orders) {
      if (o.status !== "open") continue;
      const i = o.items.find((v) => v.ref === p.ref);
      if (!i) continue;
      const qty = i.qty - received(o, i.ref);
      if (!qty) continue;
      const eta = shift(storeDay(o.issued, zone), i.lead);
      const kind =
        eta < today ? "overdue" : due && eta > due ? "late" : "eligible";
      if (kind === "overdue") overdue += qty;
      else if (kind === "late") late += qty;
      else eligible += qty;
      arrivals.push({ id: o.id, qty, eta, kind });
    }
    const buy = Math.max(0, short - (include ? eligible : 0));
    const cost = buy === 0 ? 0 : p.cost === null ? null : buy * p.cost;
    return {
      ...p,
      required,
      short,
      eligible,
      late,
      overdue,
      unknown,
      buy,
      amount: cost,
      arrivals,
      earliest: shift(today, p.lead),
    };
  });
  const total = lines.some((l) => l.amount === null)
    ? null
    : lines.reduce((s, l) => s + l.amount!, 0);
  return {
    lines,
    total,
    goal: { key, target, due, today, zone, rev: book.rev },
  };
}
