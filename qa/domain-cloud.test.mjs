import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fixture } from "./fixture.mjs";
import { project } from "../server/domain.ts";
import { tables } from "../server/config.ts";
import { parse, summary } from "../domain.ts";
import { captureReport } from "../reportData.ts";

test("projection computes margins, average basket, coverage and every table", () => {
  const input = fixture();
  const result = project(input, null);
  assert.deepEqual(input, fixture());
  for (const k of tables) assert.ok(result.tables[k].length, k);
  const [sales, stock] = result.state.reports;
  assert.equal(sales.profit, 8000);
  assert.equal(sales.average, 10000);
  assert.equal(sales.margin, 40);
  assert.equal(sales.returnRate, 10);
  assert.equal(stock.suggested, 5);
  assert.equal(stock.lowRate, 50);
  assert.deepEqual(result, project(fixture(), result.state));
});
test("reject unknown keys, inconsistent demand, unsafe amounts, missing selection, oversized body", () => {
  for (const patch of [
    (x) => (x.name = "private"),
    (x) => (x.filters.store = "private"),
    (x) => (x.weeks[0].items[0].sku = "X"),
    (x) => x.inventory[0].units++,
    (x) => (x.inventory[0].onHand = -1),
    (x) => (x.weeks[0].orders = 0),
    (x) => (x.weeks[0].items[0].cost = 1.1),
    (x) => (x.filters.days = 9),
    (x) => (x.file = "x".repeat(524289)),
    (x) => {
      delete x.weeks;
      delete x.inventory;
    },
  ]) {
    const f = fixture();
    patch(f);
    assert.throws(() => project(f, null));
  }
});
test("full sample, bounded rollups and exact net sales for both stores", () => {
  const parsed = parse(readFileSync("public/sample.csv", "utf8"));
  assert.equal(parsed.errors.length, 0);
  for (const store of ["Riyadh", "Dubai"]) {
    const all = parsed.lines.filter((l) => l.store === store);
    const lines = all.filter((l) => l.status === "paid");
    const scope = {
      demo: true,
      currency: all[0].currency,
      start: "2026-09-01",
      days: 90,
      all,
      lines,
    };
    for (const choice of ["sales", "stock", "both"]) {
      const payload = captureReport(scope, choice);
      const { tables, state } = project(payload, null);
      assert.ok(Object.values(tables).flat().length <= 2500);
      assert.ok(Buffer.byteLength(JSON.stringify(payload)) < 524288);
      assert.equal(state.reports.length, choice === "both" ? 2 : 1);
      if (choice !== "stock")
        assert.equal(state.reports[0].sales, summary(lines).sales);
    }
  }
});
test("imported data only exports opted-in totals, never IDs, raw fields, rows or old reports", () => {
  const marker = "secret@example.test";
  const l = {
    sku: marker,
    orderId: marker,
    name: marker,
    customerKey: marker,
    store: marker,
    date: "2026-11-01",
    supplier: marker,
    qty: 7,
    returnedQty: 1,
    status: "paid",
    unitPrice: 1000,
    unitCost: null,
    netDiscount: 20,
    onHand: 1,
    leadDays: 7,
    safety: 2,
  };
  const scope = {
    all: [l],
    lines: [l],
    demo: false,
    currency: "SAR",
    days: 7,
    start: l.date,
  };
  const old = project(fixture(), null).state;
  for (const c of ["sales", "stock", "both"]) {
    const input = captureReport(scope, c);
    const result = project(input, old);
    assert.doesNotMatch(
      JSON.stringify([input, result]),
      /secret|2026|customerKey|sku|orderId|supplier/,
    );
    assert.equal(result.tables.demo_orders.length, 0);
    assert.equal(result.tables.order_items.length, 0);
    assert.equal(result.state.reports.length, c === "both" ? 2 : 1);
    if (c !== "stock") assert.equal(result.state.reports[0].profit, null);
    if (c === "sales") assert.equal(result.tables.inventory.length, 0);
    if (c === "stock") assert.equal(input.sales, undefined);
  }
});
test("private historical trial data cannot enter the guest report",()=>{
 const lines=parse(readFileSync("public/sample.csv","utf8")).lines.filter(l=>l.store==="Riyadh").map(l=>({...l,sku:"PRIVATE-CSV",customerKey:"PRIVATE-ID"}));
 const scope={all:lines,lines,demo:false,currency:"SAR",days:90,start:"2026-09-01",trialId:"LOCAL-ONLY"};
 const input=captureReport(scope,"both");
 assert.deepEqual(Object.keys(input),["source","filters","sales","inventory"]);
 assert.doesNotMatch(JSON.stringify([input,project(input,null)]),/PRIVATE|LOCAL-ONLY/);
 assert.throws(()=>project({...input,trialId:scope.trialId},null))
});
