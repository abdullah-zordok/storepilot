import test from "node:test";
import assert from "node:assert/strict";
import { visits, followup } from "../retention.ts";
import { shift, parse } from "../domain.ts";
import { readFileSync } from "node:fs";
const first = "2026-11-01";
const line = (customerKey, orderId, d, extra = {}) => ({
  store: "Riyadh",
  status: "paid",
  qty: 1,
  returnedQty: 0,
  customerKey,
  orderId,
  date: shift(first, d),
  ...extra,
});
const run = (rows, days = 7, end = days) =>
  followup(visits(rows, "Riyadh", first, shift(first, end)), days);
test("exact deadlines 7,14,30 and cutoff prevent future data and earlier history", () => {
  for (const d of [7, 14, 30]) {
    const rows = [
      line("A", "old", -2),
      line("A", "one", 0),
      line("A", "two", d),
      line("B", "oneB", 0),
      line("B", "twoB", d + 1),
    ];
    const s = run(rows, d);
    assert.equal(s.rate, 0.5);
    assert.equal(s.eligible, 2);
    assert.equal(s.cohorts[0].people[0].first.id, "one");
    assert.equal(s.cohorts[0].people[1].next, null);
    assert.equal(run(rows, d, d - 1).rate, null);
    assert.equal(run(rows, d, d + 2).returned, 1);
  }
});
test("deduplicates lines and ties, preserves paid return policy, no mixing stores", () => {
  const rows = [
    line("z", "2", 0, { returnedQty: 1 }),
    line("z", "1", 0),
    line("z", "1", 0),
    line("z", "3", 1),
    line("b", "4", 0),
    line("b", "5", 2, { status: "cancelled" }),
    line("b", "6", 2, { store: "Dubai" }),
  ];
  const snapshot = structuredClone(rows);
  const s = run(rows);
  assert.equal(s.returned, 1);
  assert.equal(s.eligible, 2);
  const z = s.cohorts[0].people[1];
  assert.equal(z.first.lines, 2);
  assert.equal(z.gap, 0);
  assert.equal(z.next.id, "2");
  assert.deepEqual(run(rows.toReversed()), s);
  assert.deepEqual(rows, snapshot);
});
test("ongoing returns excluded even when observed; zero is distinct from no denominator", () => {
  const rows = [line("a", "A", 0), line("b", "B", 6), line("b", "C", 7)];
  const s = run(rows);
  assert.equal(s.rate, 0);
  assert.equal(s.pending, 1);
  assert.equal(s.early, 1);
  assert.equal(run([], 7).rate, null);
  assert.equal(run(rows, 7, 0).rate, null);
  assert.deepEqual(
    s.cohorts.map((c) => [c.from, c.to]),
    [
      [first, first],
      ["2026-11-02", "2026-11-08"],
    ],
  );
});
test("weekly totals agree with Riyadh and Dubai independent distinct order counts", () => {
  const rows = parse(readFileSync("public/sample.csv", "utf8")).lines;
  for (const store of ["Riyadh", "Dubai"]) {
    const filtered = rows.filter(
      (r) =>
        r.status === "paid" &&
        r.store === store &&
        r.date >= "2026-10-31" &&
        r.date <= "2026-11-29",
    );
    const source = visits(rows, store, "2026-10-31", "2026-11-29");
    for (const d of [7, 14, 30]) {
      const s = followup(source, d);
      assert.equal(
        new Set(filtered.map((r) => r.customerKey)).size,
        s.pending + s.eligible,
      );
      for (const k of ["pending", "eligible", "early", "returned"])
        assert.equal(
          s.cohorts.reduce((n, c) => n + c[k], 0),
          s[k],
        );
      console.log(store, d, s.returned, s.eligible, s.pending);
    }
  }
});
test("30000 lines yield 10000 customers with 2 distinct paid orders each", () => {
  const rows = Array.from({ length: 10000 }, (_, i) => [
    line("K" + i, "A" + i, 0),
    line("K" + i, "A" + i, 0),
    line("K" + i, "B" + i, 7),
  ]).flat();
  const s = run(rows);
  assert.deepEqual(
    [s.eligible, s.returned, s.pending, s.rate],
    [10000, 10000, 0, 1],
  );
});
