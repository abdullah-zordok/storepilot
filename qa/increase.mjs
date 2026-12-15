import test from "node:test";
import assert from "node:assert/strict";
import { blank, transition, balance } from "../supply.ts";
import { recheckIncrease } from "../priorities.ts";
const now = Date.parse("2026-12-13T10:00Z"),
  ref = "a".repeat(32),
  second = "b".repeat(32);
const source = {
  store: "Riyadh",
  currency: "SAR",
  zone: "Asia/Riyadh",
  item: (r) => ({ supplier: "North", onHand: r === ref ? 8 : 18, safety: 2 }),
};
const draft = {
  op: "draft",
  items: [
    { ref, vendor: "North", lead: 4, qty: 4, cost: 22900 },
    { ref: second, vendor: "North", lead: 4, qty: 3, cost: 0 },
  ],
};
const book = transition(
  transition(blank(), 0, {
    op: "priorities",
    revision: 0,
    targets: [
      {
        id: crypto.randomUUID(),
        name: "Lift",
        due: "",
        qty: 18,
        parts: [
          { ref, units: 1 },
          { ref: second, units: 1 },
        ],
      },
    ],
  }),
  1,
  draft,
);
const command = {
  op: "increase",
  store: "Riyadh",
  currency: "SAR",
  zone: source.zone,
  ref,
  vendor: "North",
  id: "PO-1001",
  prior: 4,
  lead: 4,
  delta: 6,
  short: 10,
  available: 8,
  rev: 2,
  today: "2026-12-13",
  cost: 22900,
  include: true,
  protect: false,
  confirmedVendor: false,
};
function apply(b = book, patch = {}, src = source) {
  const c = { ...command, ...patch };
  return transition(b, b.rev, c, now, recheckIncrease(b, c, src, now));
}
test("one draft, one item, unchanged stock and actual gap", () => {
  const updated = apply();
  assert.equal(updated.orders.length, 1);
  assert.equal(updated.orders[0].items[0].qty, 10);
  assert.deepEqual(updated.orders[0].items[1], book.orders[0].items[1]);
  assert.equal(book.orders[0].items[0].qty, 4);
  assert.deepEqual(balance(updated, ref), balance(book, ref));
  assert.equal(recheckIncrease(updated, command, source, now).short, 10);
  assert.throws(() => apply(updated));
  assert.throws(() => apply(updated, { rev: 3, prior: 10, delta: 1 }));
  const half = apply(book, { delta: 2 });
  assert.equal(
    apply(half, { rev: 3, prior: 6, delta: 4 }).orders[0].items[0].qty,
    10,
  );
});
test("boundaries, wrong scope, supplier and review snapshots", () => {
  for (const change of [
    { delta: 0 },
    { delta: -1 },
    { delta: 0.5 },
    { delta: 7 },
    { cost: 0 },
    { lead: 1 },
    { id: "PO-1002" },
    { currency: "AED" },
    { store: "Dubai" },
    { ref: second },
    { vendor: "South" },
    { today: "2026-12-12" },
    { rev: 1 },
    { prior: 1 },
    { available: 0 },
    { short: 11 },
    { protect: true },
  ])
    assert.throws(() => apply(book, change));
  assert.throws(() =>
    apply(
      book,
      { confirmedVendor: true },
      { ...source, item: (r) => ({ ...source.item(r), supplier: "South" }) },
    ),
  );
  assert.throws(() => apply(book, {}, { ...source, item: () => undefined }));
});
test("ambiguous, linked, approved and cancelled orders stay intact", () => {
  const twice = transition(book, 2, draft);
  assert.throws(() => apply(twice, { rev: 3 }), /ambiguous/);
  const linked = structuredClone(book);
  linked.orders[0].goal = { key: "g", target: 10, due: "" };
  assert.throws(() => apply(linked));
  for (const op of ["issue", "cancel"]) {
    const b = transition(book, 2, { op, id: "PO-1001" }, now);
    assert.throws(() => apply(b, { rev: 3, short: op === "issue" ? 6 : 10 }));
  }
});
test("unknown cost preserved, unknown supplier needs explicit choice", () => {
  const missing = structuredClone(book);
  missing.orders[0].items[0].cost = null;
  const src = {
    ...source,
    item: (r) => ({ ...source.item(r), supplier: undefined }),
  };
  assert.throws(() => apply(missing, { cost: null }, src));
  const item = apply(missing, { cost: null, confirmedVendor: true }, src)
    .orders[0].items[0];
  assert.equal(item.cost, null);
  assert.equal(item.qty, 10);
});
