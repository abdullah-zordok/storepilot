import test from "node:test";
import assert from "node:assert/strict";
import { summary, parse } from "../domain.ts";
import { minimumPrice, basisPoints, unitMoney } from "../margin.ts";
import { readFileSync } from "node:fs";
const line = {
  orderId: "A",
  status: "paid",
  qty: 3,
  returnedQty: 1,
  netDiscount: 35,
  unitCost: 70,
  unitPrice: 99,
};
const items = [
  line,
  { ...line, orderId: "B", unitCost: 81, qty: 2, netDiscount: 3 },
  { ...line, returnedQty: 3, unitCost: null },
  { ...line, status: "cancelled", unitCost: null },
];
function verify(lines, target, cost) {
  const q = minimumPrice(lines, target, cost);
  assert.ok(!q.error);
  const actual = summary(lines);
  const expected = cost === undefined ? actual.cost : cost * actual.units;
  function sufficient(price) {
    const net = BigInt(price) * BigInt(actual.units) - BigInt(actual.discount);
    return (
      net > 0n && (net - BigInt(expected)) * 10000n >= net * BigInt(target)
    );
  }
  assert.ok(sufficient(q.price));
  assert.ok(!sufficient(q.price - 1));
  assert.equal(unitMoney((q.price / 100).toFixed(2), actual.units), q.price);
  return q;
}
test("retained units, line costs and discount exclude cancelled and fully returned revenue", () => {
  const s = summary(items);
  assert.equal(s.units, 3);
  assert.equal(s.discount, 38);
  assert.equal(s.cost, 221);
  assert.equal(s.sales, 259);
  const copy = structuredClone(items);
  for (const b of [0, 1, 100, 2500, 2555, 3333, 9999]) {
    verify(items, b);
    verify(items, b, 93);
  }
  assert.deepEqual(copy, items);
});
test("Arabic and Persian decimal input, zero, precision, invalid percentages", () => {
  for (const v of ["٢٥٫٥٠٪", "25.50%", "۲۵٫۵", "25.5"])
    assert.equal(basisPoints(v), 2550);
  assert.equal(basisPoints(".01"), 1);
  assert.equal(basisPoints("٠"), 0);
  for (const v of ["", "-1", "100.01", "٢٫٣٤٥", "NaN", "1e2", "٫", ",5", "+5"])
    assert.equal(basisPoints(v), null);
  assert.equal(unitMoney("٠٫٠١", 1), 1);
  assert.equal(unitMoney("123.456", 1), null);
  assert.equal(unitMoney("1000000", 1, true), null);
});
test("missing, zero, no positive sales, no units and impossible target", () => {
  const missing = [{ ...line, unitCost: null, unitPrice: 0 }];
  assert.equal(minimumPrice(missing, 2500).error, "missing");
  assert.equal(summary(missing).margin, null);
  verify(missing, 2500, 55);
  const free = verify(missing, 10000, 0);
  assert.equal(free.price, 18);
  assert.equal(free.result.sales, 1);
  assert.equal(free.lower.margin, null);
  assert.equal(minimumPrice(items, 10000).error, "impossible");
  assert.equal(minimumPrice(items.slice(2), 25).error, "empty");
  assert.equal(minimumPrice([], 0).error, "empty");
  assert.equal(minimumPrice(items, NaN).error, "invalid");
});
test("25 percent rounded lower margin is insufficient on actual sample", () => {
  const rows = parse(readFileSync("public/sample.csv", "utf8")).lines.filter(
    (r) =>
      r.store === "Riyadh" && r.sku === "AUR-101" && r.date >= "2026-10-31",
  );
  const q = verify(rows, 2500);
  assert.equal(q.price, 30579);
  assert.equal(q.shortfall, 148);
  assert.equal(q.lower.margin.toFixed(2), "25.00");
  assert.ok(q.lower.margin < 25);
});
test("large integer products and safe limits", () => {
  const big = {
    ...line,
    qty: 1000,
    returnedQty: 0,
    unitCost: 99999999,
    netDiscount: 99999999,
  };
  const lines = Array(30000).fill(big);
  verify(lines, 5000);
  assert.equal(minimumPrice(lines, 9999).error, "limit");
  verify([{ ...big, qty: 1 }], 9999);
});
