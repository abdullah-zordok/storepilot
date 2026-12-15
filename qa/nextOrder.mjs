import test from "node:test";
import assert from "node:assert/strict";
import { visits, followup } from "../retention.ts";
import { choices, secondBasket } from "../nextOrder.ts";
import { shift } from "../domain.ts";
const start = "2026-10-01";
const row = (orderId, d, sku = "A", returnedQty = 0, extra = {}) => ({
  customerKey: "secret-" + orderId[0],
  orderId,
  sku,
  date: shift(start, d),
  qty: 1,
  status: "paid",
  store: "R",
  returnedQty,
  ...extra,
});
const people = (rows, n = 7, end = n) =>
  followup(visits(rows, "R", start, shift(start, end)), n).people;
test("same day and repeated lines, overlap, new-to-basket filter and private audit", () => {
  const lines = [
    row("a2", 0),
    row("a1", 0),
    row("a1", 0, "A", 1),
    row("a1", 0, "B"),
    row("a2", 0, "B"),
    row("a2", 0, "C"),
    row("a2", 0, "C"),
    row("b1", 0),
    row("b2", 7, "C"),
    row("b2", 7, "A", 1),
  ];
  const copy = structuredClone(lines);
  const p = people(lines);
  assert.equal(choices(p)[0].count, 2);
  const s = secondBasket(p, "A");
  assert.deepEqual([s.counts.same, s.counts.other, s.kept], [1, 1, 2]);
  assert.equal(s.records[0].person.gap, 0);
  assert.deepEqual(
    s.products.map((x) => x.count),
    [2, 1, 1],
  );
  assert.deepEqual(
    secondBasket(p, "A", true).products.map((x) => x.sku),
    ["C"],
  );
  assert.doesNotMatch(JSON.stringify(s), /secret/);
  assert.deepEqual(lines, copy);
});
test("returns never advance to third order, cancellations, pending and exclusions", () => {
  const p = people([
    row("a1", 0),
    row("a2", 1, "A", 1),
    row("a3", 2),
    row("b1", 0, "A", 1),
    row("c1", 1),
    row("c2", 1),
    row("d1", 0),
    row("d2", 7, "A", 0, { status: "cancelled" }),
  ]);
  const s = secondBasket(p, "A");
  assert.deepEqual(s.counts, {
    same: 0,
    other: 0,
    returned: 1,
    miss: 1,
    pending: 1,
    excluded: 1,
  });
  assert.equal(s.eligible, 2);
  assert.equal(s.products.length, 0);
});
test("deadline inclusive, period and store boundaries, empty cases", () => {
  for (const d of [7, 14, 30]) {
    const rows = [
      row("a0", -1, "OLD"),
      row("a1", 0),
      row("a2", d),
      row("b1", 0),
      row("b2", d + 1),
      row("a3", 0, "X", 0, { store: "D" }),
    ];
    const p = people(rows, d);
    assert.equal(p[1].next, null);
    assert.equal(secondBasket(p, "A").counts.same, 1);
    assert.equal(secondBasket(people(rows, d, d + 1), "A").counts.miss, 1);
    assert.equal(choices(p).length, 1);
    assert.equal(secondBasket(p, "X").records.length, 0);
  }
  assert.deepEqual(choices(people([])), []);
});
test("30k lines rank one SKU once per customer", () => {
  const rows = Array.from({ length: 10000 }, (_, i) =>
    ["1", "2", "2"].map((id) =>
      row("a" + id, id === "1" ? 0 : 7, "A", 0, { customerKey: String(i) }),
    ),
  ).flat();
  assert.equal(secondBasket(people(rows), "A").products[0].count, 10000);
});
