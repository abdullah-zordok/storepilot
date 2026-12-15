import { allocate, validDelay } from "../priorities.ts";
import { blank, transition } from "../supply.ts";
import test from "node:test";
import assert from "node:assert/strict";
const ref = "a".repeat(32),
  other = "b".repeat(32),
  zone = "Asia/Riyadh",
  now = Date.parse("2026-12-12T22:00Z");
const stock = (ref, available) => ({
  ref,
  available,
  cost: 10,
  pending: 3,
  safety: 6,
  date: "",
  vendor: "A",
});
const resources = [stock(ref, 12), stock(other, 50)];
const goal = (name, qty, due) => ({
  id: crypto.randomUUID(),
  name,
  qty,
  due,
  parts: [
    { ref, units: 1 },
    { ref: other, units: 1 },
  ],
});
const goals = [goal("A", 18, "2026-12-17"), goal("B", 8, "2026-12-20")];
const item = { ref, qty: 10, cost: 100, lead: 4, vendor: "A" };
const draft = transition(
  blank(),
  0,
  { op: "draft", items: [item, { ...item, ref: other }] },
  now,
);
const id = "PO-1001",
  open = transition(draft, 1, { op: "issue", id }, now);
const book = transition(
  open,
  2,
  { op: "receive", id, totals: { [ref]: 4 } },
  now,
);
const delay = { ref, id, date: "2026-12-18" };
const run = (
  change,
  include = true,
  protect = false,
  b = book,
  when = now,
  g = goals,
) => allocate(b, g, resources, zone, include, protect, when, change);
test("store day equality, partial line only, no mutation, reallocation by priority", () => {
  const original = structuredClone(book);
  const base = run(),
    after = run(delay);
  assert.equal(base.today, "2026-12-13");
  assert.deepEqual(
    base.results.map((g) => g.gap),
    [0, 8],
  );
  assert.deepEqual(
    after.results.map((g) => g.gap),
    [6, 2],
  );
  assert.deepEqual(after.results[1].lines[0].sources, [
    { id, date: delay.date, qty: 6 },
  ]);
  assert.deepEqual(after.pools.get(other), base.pools.get(other));
  assert.deepEqual(
    run(undefined, true, false, book, now, [...goals].reverse()).results.map(
      (g) => g.gap,
    ),
    [0, 8],
  );
  assert.deepEqual(original, book);
  assert.deepEqual(run(), base);
});
test("exclusion, inbound disabled, protected safety, undated, pending excluded", () => {
  assert.equal(run({ ...delay, date: null }).short, 14);
  assert.equal(run(delay, false).short, 14);
  assert.equal(run(delay, true, true).short, 14);
  assert.equal(
    run({ ...delay, date: "2027-01-01" }, true, false, book, now, [
      goals[0],
      { ...goals[1], due: "" },
    ]).short,
    8,
  );
  assert.equal(run(delay).pools.get(ref).used, 6);
});
test("reject unavailable or invalid changes including overdue shipment", () => {
  for (const d of [
    "",
    "2026-12-17",
    "2026-12-16",
    "2026-13-01",
    "2027-02-29",
  ]) {
    assert.equal(validDelay("2026-12-17", d), false);
    assert.throws(() => run({ ...delay, date: d }));
  }
  for (const b of [
    draft,
    transition(book, 3, { op: "receive", id, totals: { [ref]: 10 } }, now),
  ])
    assert.throws(() => run(delay, true, false, b));
  assert.throws(() => run({ ...delay, id: "PO-1002" }));
  assert.throws(() => run(delay, true, false, book, now + 5 * 86400000));
});
test("later date resorts eligible sources without counting any unit twice", () => {
  const next = transition(
    book,
    3,
    { op: "draft", items: [{ ...item, qty: 2, lead: 5 }] },
    now,
  );
  const issued = transition(next, 4, { op: "issue", id: "PO-1002" }, now);
  const sim = run({ ...delay, date: "2026-12-19" }, true, false, issued);
  assert.deepEqual(
    sim.results[1].lines[0].sources.map((s) => s.id),
    ["PO-1002", id],
  );
  assert.equal(sim.pools.get(ref).used, 8);
});
