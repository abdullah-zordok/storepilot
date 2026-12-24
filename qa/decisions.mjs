import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { group, parse, shift, summary } from "../domain.ts";
import { kpiChange } from "../kpi.ts";
import { costFocus } from "../costFocus.ts";
import { captureReport, savable } from "../reportData.ts";

const { lines } = parse(readFileSync("public/sample.csv", "utf8"));
const window = (end, days) =>
  lines.filter(
    (l) =>
      l.store === "Riyadh" &&
      l.status === "paid" &&
      l.date > shift(end, -days) &&
      l.date <= end,
  );
const now = summary(window("2026-11-29", 30)),
  before = summary(window("2026-10-30", 30));

test("a cost increase is never good news and margin moves in points", () => {
  assert.equal(now.sales, 27493000);
  assert.equal(now.cost, 20952100);
  const cost = kpiChange("cost", now.cost, before.cost);
  assert.deepEqual(cost, { value: 17.8, unit: "percent", direction: "up", tone: "bad" });
  const margin = kpiChange("margin", now.margin, before.margin);
  assert.equal(margin.unit, "points");
  assert.equal(margin.value, Math.round((now.margin - before.margin) * 10) / 10);
  assert.equal(margin.value, -1.7);
  assert.equal(margin.tone, "bad");
  assert.equal(kpiChange("sales", 110, 100).tone, "good");
  assert.equal(kpiChange("profit", 90, 100).tone, "bad");
  // Falling cost can just be falling sales.
  assert.equal(kpiChange("cost", 90, 100).tone, "neutral");
});
test("changes without a sound base are withheld", () => {
  assert.equal(kpiChange("profit", 100, -50), null);
  assert.equal(kpiChange("sales", 100, 0), null);
  assert.equal(kpiChange("cost", null, 100), null);
  assert.equal(kpiChange("margin", 5, -3).value, 8);
  const flat = kpiChange("margin", 20.01, 20.03);
  assert.deepEqual(flat, { value: 0, unit: "points", direction: "flat", tone: "neutral" });
  assert.equal(Object.is(flat.value, -0), false);
});
test("the ranking equals the simulator for every product", () => {
  const products = group(window("2026-11-29", 30), "sku");
  for (const percent of [1, 5, 13, 30]) {
    const { rows } = costFocus(products, percent);
    assert.equal(rows.length, products.size);
    for (const r of rows) {
      const own = products.get(r.sku);
      const simulated = summary(own, { cost: r.target });
      assert.equal(r.gain, simulated.profit - summary(own).profit);
      assert.equal(r.after, simulated.margin);
      assert.equal(r.units, simulated.units);
      assert.ok(r.gain >= 0);
    }
    for (let i = 1; i < rows.length; i++)
      assert.ok(rows[i - 1].gain >= rows[i].gain);
  }
  const aur = costFocus(products, 5).rows.find((r) => r.sku === "AUR-101");
  // Summed here without the app's own helpers: costs vary between lines.
  const paid = products.get("AUR-101").reduce((n, l) => n + (l.qty - l.returnedQty) * l.unitCost, 0);
  assert.equal(aur.units, 184);
  assert.equal(aur.cost, Math.round(paid / 184));
  assert.equal(aur.target, Math.round((paid / 184) * 0.95));
  assert.equal(aur.gain, paid - 184 * aur.target);
});
test("unknown costs and empty products stay out of the ranking", () => {
  const base = { ...lines[0], returnedQty: 0, netDiscount: 0, status: "paid" };
  const map = new Map([
    ["known", [{ ...base, qty: 2, unitCost: 1001 }, { ...base, qty: 1, unitCost: 1000 }]],
    ["partly", [{ ...base, unitCost: 500 }, { ...base, unitCost: null }]],
    ["returned", [{ ...base, qty: 1, returnedQty: 1 }]],
    ["tiny", [{ ...base, qty: 5, unitCost: 1 }]],
  ]);
  const r = costFocus(map, 10);
  assert.deepEqual([r.unknown, r.idle], [1, 1]);
  assert.deepEqual(r.rows.map((x) => [x.sku, x.target, x.gain]), [
    ["known", 901, 3002 - 2703],
    ["tiny", 1, 0],
  ]);
  assert.throws(() => costFocus(map, 0));
});
test("defaults for absent columns are never saved as facts", () => {
  const scope = { demo: false, currency: "SAR", days: 7, lines, all: lines, start: "2026-11-01" };
  assert.deepEqual(savable(scope), { sales: true, stock: true });
  assert.deepEqual(savable({ absent: ["onHand"] }), { sales: true, stock: false });
  assert.throws(() => captureReport({ ...scope, absent: ["onHand"] }, "both"));
  assert.throws(() => captureReport({ ...scope, absent: ["orderId"] }, "sales"));
});
