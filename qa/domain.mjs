import { summary, reorder, parse, csv, fields, group } from "../domain.ts";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
const r = [
  "متجر, محلي",
  "SAR",
  "Asia/Riyadh",
  "o",
  "1",
  "2026-11-01",
  "A",
  3,
  100,
  60,
  20,
  1,
  "paid",
  "c",
  12,
  4,
  5,
];
const batch = (...rows) => parse(csv([fields, ...rows]));
const { lines } = batch(r);
test("returns discount cents", () => {
  assert.deepEqual(summary(lines), {
    sales: 18000,
    cost: 12000,
    profit: 6000,
    margin: (60 / 180) * 100,
    units: 2,
    missing: 0,
    orders: 1,
    returns: 1,
    discount: 2000,
  });
  assert.equal(summary(lines, { cost: 5000 }).profit, 8000);
  assert.equal(summary(lines).profit, 6000);
  assert.equal(reorder(70, 7, lines[0]), 33);
});
test("validation", () => {
  assert.equal(batch(r, r).errors[0][1], "duplicate");
  assert.equal(batch(r.with(11, 4)).errors[0][1], "returned");
  assert.equal(batch(r.with(9, "")).lines[0].unitCost, null);
  assert.equal(summary(batch(r.with(9, "")).lines).profit, null);
  assert.equal(summary(batch(r.with(12, "cancelled")).lines).sales, 0);
  assert.equal(summary(batch(r, r.with(4, 2)).lines).orders, 1);
  assert.equal(summary(batch(r.with(11, 3).with(10, 0)).lines).margin, null);
  assert.throws(() => csv([[" =SUM()"]]));
  assert.ok(parse("a,b").errors.length);
  assert.ok(batch(r, r.with(4, 2).with(1, "AED")).errors.length);
});
test("monetary boundaries and invalid fields", () => {
  assert.equal(
    summary(batch(r.with(8, "10.25").with(10, 0)).lines).sales,
    2050,
  );
  assert.equal(batch(r.with(8, "1.234")).errors[0][1], "number");
  assert.equal(batch(r.with(5, "2026-02-29")).errors[0][1], "dateError");
  assert.equal(
    parse(csv([fields, r]).replace(",A,", ",=BAD,")).errors[0][1],
    "text",
  );
  assert.equal(batch(r.with(2, "Bad/Time")).errors[0][1], "zone");
  assert.equal(summary([]).margin, null);
  assert.equal(reorder(0, 7, lines[0]), 0);
});
test("fixtures", () => {
  const read = (n) => parse(readFileSync("public/" + n + ".csv", "utf8"));
  assert.equal(read("errors").errors.length, 4);
  const data = read("sample");
  assert.deepEqual(data.errors, []);
  assert.equal(group(data.lines, "sku").size, 18);
  assert.equal(new Set(data.lines.map((l) => l.store)).size, 2);
});

import { blank, transition, received, balance, forecast } from "../supply.ts";
const x = {
  ref: "a".repeat(32),
  vendor: "North",
  qty: 10,
  lead: 3,
  cost: 1100,
};
const y = { ...x, ref: "b".repeat(32), vendor: "South" };
const drafts = transition(blank(), 0, { op: "draft", items: [x, y] });
const opened = transition(drafts, 1, { op: "issue", id: "PO-1001" }, 100);
const receive = (n) => ({
  op: "receive",
  id: "PO-1001",
  totals: { [x.ref]: n },
});
test("grouping and lifecycle", () => {
  assert.equal(drafts.orders.length, 2);
  assert.equal(balance(drafts, x.ref).incoming, 0);
  assert.equal(balance(opened, x.ref, 100).incoming, 10);
  const partial = transition(opened, 2, receive(4));
  assert.equal(balance(partial, x.ref).added, 4);
  assert.equal(balance(partial, x.ref).incoming, 6);
  for (const n of [0, -1, 2.5, 4, 12])
    assert.throws(() => transition(partial, 3, receive(n)));
  assert.throws(() => transition(partial, 2, receive(7)));
  const done = transition(partial, 3, receive(10));
  assert.equal(done.orders[0].moves.length, 2);
  assert.equal(received(done.orders[0], x.ref), 10);
  assert.equal(balance(done, x.ref).incoming, 0);
  assert.throws(() => transition(done, 4, receive(10)));
  const cancelled = transition(partial, 3, { op: "cancel", id: "PO-1001" });
  assert.equal(balance(cancelled, x.ref).added, 4);
  assert.equal(balance(cancelled, x.ref).incoming, 0);
  assert.throws(() => transition(cancelled, 4, receive(7)));
  assert.equal(opened.orders[0].moves.length, 0);
});
test("shortfall, supplier safety and legacy files", () => {
  const days = forecast(3, 2, [{ day: 3, qty: 10 }]);
  assert.equal(days[2].gap, true);
  assert.equal(days[3].units, 10);
  assert.equal(days[4].units, 8);
  for (const vendor of ["", "=BAD", "  "])
    assert.throws(() =>
      transition(blank(), 0, { op: "draft", items: [{ ...x, vendor }] }),
    );
  const old = parse(readFileSync("public/sample-v2.csv", "utf8"));
  assert.equal(old.errors.length, 0);
  assert.equal(old.lines[0].supplier, undefined);
  assert.equal(
    new Set(
      parse(readFileSync("public/sample.csv", "utf8")).lines.map(
        (l) => l.supplier,
      ),
    ).size,
    3,
  );
});

test("stock counts preserve legacy receipts, pending orders and immutable input", () => {
  const legacy = transition(opened, 2, receive(4));
  const id = crypto.randomUUID();
  const command = {
    op: "adjust",
    base: 2,
    revision: 3,
    count: { ref: x.ref, id, expected: 6, actual: 0, reason: "damage" },
  };
  const adjusted = transition(legacy, 3, command);
  assert.equal(legacy.adjustments, undefined);
  assert.equal(balance(adjusted, x.ref).adjusted, -6);
  assert.equal(balance(adjusted, x.ref).incoming, 6);
  assert.equal(balance(adjusted, y.ref).adjusted, 0);
  const rest = transition(adjusted, 4, receive(10));
  assert.equal(
    balance(rest, x.ref).added + balance(rest, x.ref).adjusted + 2,
    6,
  );
  assert.throws(() => transition(rest, 5, { ...command, revision: 5 }));
  assert.throws(() => transition(adjusted, 4, command));
  const increase = transition(adjusted, 4, {
    ...command,
    revision: 4,
    count: {
      ...command.count,
      id: crypto.randomUUID(),
      expected: 0,
      actual: 3,
      reason: "found",
    },
  });
  assert.equal(balance(increase, x.ref).adjusted, -3);
  for (const override of [
    { actual: -1 },
    { actual: 1.5 },
    { actual: NaN },
    { actual: 6 },
    { expected: 7 },
    { reason: "" },
    { ref: "bad" },
    { id: "bad" },
  ])
    assert.throws(() =>
      transition(legacy, 3, {
        ...command,
        count: { ...command.count, ...override },
      }),
    );
  const changed = transition(legacy, 3, receive(5));
  assert.throws(() => transition(changed, 4, command));
});

import { lots, vendorEvents, replaced } from "../supply.ts";
test("return eligibility by partial receipt and counted balance", () => {
  const one = transition(opened, 2, receive(4), 500);
  const two = transition(one, 3, receive(9), 600);
  assert.deepEqual(
    lots(two).map((l) => l.qty),
    [5, 4],
  );
  const counted = transition(two, 4, {
    op: "adjust",
    base: 0,
    revision: 4,
    count: {
      ref: x.ref,
      id: crypto.randomUUID(),
      expected: 9,
      actual: 3,
      reason: "loss",
    },
  });
  const cmd = {
    op: "sendBack",
    batch: lots(one)[0].batch,
    ref: x.ref,
    base: 0,
    expected: 3,
    revision: 5,
    qty: 2,
    id: crypto.randomUUID(),
    replace: true,
    reason: "defect",
  };
  for (const p of [
    { qty: 4 },
    { qty: 0 },
    { qty: -1 },
    { qty: 1.5 },
    { ref: y.ref },
    { batch: "fake" },
    { expected: 4 },
    { reason: "" },
    { revision: 4 },
  ]) {
    assert.throws(() => transition(counted, 5, { ...cmd, ...p }));
  }
  const sent = transition(counted, 5, cmd);
  assert.equal(balance(sent, x.ref).vendorNet, -2);
  assert.equal(balance(sent, x.ref).pending, 2);
  assert.equal(balance(sent, x.ref).incoming, 3);
  assert.equal(lots(sent)[1].remaining, 2);
  assert.equal(lots(sent)[0].remaining, 5);
  assert.throws(() =>
    transition(sent, 6, { ...cmd, qty: 1, expected: 1, revision: 6 }),
  );
  const partial = transition(sent, 6, {
    op: "replace",
    parent: cmd.id,
    id: crypto.randomUUID(),
    total: 1,
    revision: 6,
  });
  assert.equal(balance(partial, x.ref).vendorNet, -1);
  assert.equal(replaced(partial.returns[0]), 1);
  const replacement = {
    op: "replace",
    parent: cmd.id,
    id: crypto.randomUUID(),
    total: 2,
    revision: 7,
  };
  for (const p of [
    { total: 1 },
    { total: 3 },
    { total: 1.5 },
    { id: cmd.id },
    { revision: 6 },
  ])
    assert.throws(() => transition(partial, 7, { ...replacement, ...p }));
  const full = transition(partial, 7, replacement);
  assert.equal(balance(full, x.ref).pending, 0);
  assert.equal(balance(full, x.ref).vendorNet, 0);
  assert.equal(vendorEvents(full).length, 3);
  assert.throws(() =>
    transition(full, 8, {
      ...cmd,
      revision: 8,
      id: crypto.randomUUID(),
      qty: 3,
    }),
  );
  const final = transition(full, 8, {
    ...cmd,
    revision: 8,
    id: crypto.randomUUID(),
    replace: false,
  });
  assert.equal(lots(final)[1].remaining, 0);
  assert.throws(() =>
    transition(final, 9, {
      ...replacement,
      revision: 9,
      id: crypto.randomUUID(),
      parent: final.returns[1].id,
    }),
  );
  assert.equal(
    transition(final, 9, {
      op: "adjust",
      base: 0,
      revision: 9,
      count: {
        ref: x.ref,
        id: crypto.randomUUID(),
        expected: 1,
        actual: 0,
        reason: "correction",
      },
    }).adjustments.length,
    2,
  );
  assert.equal(counted.returns, undefined);
});

import { baskets, rank, matches } from "../pairs.ts";
test("distinct retained orders and directional denominator", () => {
  const row = (orderId, sku, patch = {}) => ({
    orderId,
    sku,
    status: "paid",
    store: "A",
    currency: "SAR",
    qty: 3,
    returnedQty: 1,
    date: "2026-01-01",
    ...patch,
  });
  const data = baskets(
    [
      row("1", "a"),
      row("1", "a"),
      row("1", "b"),
      row("1", "c", { returnedQty: 3 }),
      row("1", "d", { status: "cancelled" }),
      row("1", "e", { store: "B" }),
      row("1", "f", { currency: "AED" }),
      row("2", "a"),
      row("3", "a"),
      row("3", "c"),
      row("4", "c"),
      row("4", "a"),
    ],
    "A",
    "SAR",
  );
  assert.deepEqual(rank(data, "a"), [
    { a: "a", b: "c", n: 2, base: 4 },
    { a: "a", b: "b", n: 1, base: 4 },
  ]);
  assert.equal(rank(data, "b")[0].base, 1);
  assert.equal(matches(data, "a", "b")[0].units.get("a"), 4);
  assert.equal(rank(data, "").length, 2);
  assert.deepEqual(rank(baskets([], "A", "SAR"), ""), []);
  const big = baskets(
    Array.from({ length: 30000 }, (_, i) => row("1", "s" + i)),
    "A",
    "SAR",
  );
  assert.equal(big.large, true);
  assert.equal(rank(big, "").length, 0);
  assert.equal(rank(big, "s1").length, 29999);
});

import { simulate, latest } from "../bundles.ts";
test("bundle cents, constraints, no forecast or reservation", () => {
  const a = Object.freeze({
      k: "A",
      available: 8,
      incoming: 60,
      price: 1001,
      cost: 600,
    }),
    b = { ...a, k: "B", available: 5, price: 1000 };
  const input = { a: 2, b: 1, value: 2500, mode: "discount" };
  const shot = simulate(a, b, input);
  assert.equal(shot.before.price, 3002);
  assert.equal(shot.after.price, 2252);
  assert.equal(shot.after.cost, 1800);
  assert.equal(shot.after.profit, 452);
  assert.equal(shot.capacity, 4);
  assert.equal(shot.limiter, "a");
  assert.equal(simulate({ ...a, available: 10 }, b, input).limiter, "both");
  assert.equal(simulate({ ...a, available: 0 }, b, input).capacity, 0);
  assert.equal(simulate(a, { ...b, cost: null }, input).after.profit, null);
  assert.equal(simulate(a, b, { ...input, value: 10000 }).after.margin, null);
  assert.equal(
    simulate(a, b, { ...input, mode: "price", value: 0 }).after.profit,
    -1800,
  );
  assert.equal(
    simulate({ ...a, price: 0 }, { ...b, price: 0 }, input).before.margin,
    null,
  );
  for (const patch of [
    { a: 0 },
    { a: 1000 },
    { a: 1.2 },
    { b: -1 },
    { value: -1 },
    { value: 10001 },
    { value: NaN },
  ])
    assert.equal(simulate(a, b, { ...input, ...patch }), null);
  const row = {
    sku: "A",
    date: "2026-10-02",
    status: "paid",
    qty: 4,
    returnedQty: 3,
    unitCost: 0,
  };
  assert.equal(
    latest(
      [
        row,
        { ...row, date: "2026-10-03", returnedQty: 4 },
        { ...row, date: "2026-10-04", status: "cancelled" },
      ],
      "A",
    ),
    row,
  );
});

import { requirements, storeDay, activeGoal } from "../supply.ts";
test("bundle purchase timing, unknown ETA, shortages and atomic duplicate guards", () => {
  const zone = "Asia/Riyadh",
    now = Date.parse("2026-12-11T22:00Z");
  assert.equal(storeDay(now, zone), "2026-12-12");
  const parts = [
    { ...x, available: 2, units: 2, cost: 100 },
    { ...y, available: 11, units: 1, cost: null },
  ];
  const start = transition(drafts, 1, { op: "issue", id: "PO-1001" }, now);
  const plan = (b, date = "", use = true, time = now, count = 10) =>
    requirements(b, parts, count, date, use, zone, time);
  assert.equal(plan(start, "2026-12-11"), null);
  assert.equal(plan(start, "", false, now, 10000), null);
  assert.equal(plan(start, "2026-12-14").lines[0].late, 10);
  assert.equal(plan(start, "2026-12-15").lines[0].eligible, 10);
  assert.equal(plan(start).total, 800);
  assert.equal(plan(start, "", false).total, 1800);
  assert.equal(plan(start, "", true, now + 4 * 86400000).lines[0].overdue, 10);
  assert.equal(plan(start, "", true, now, 12).total, null);
  const partial = transition(start, 2, receive(4), now);
  assert.equal(plan(partial).lines[0].eligible, 6);
  const sent = transition(
    partial,
    3,
    {
      op: "sendBack",
      id: crypto.randomUUID(),
      ref: x.ref,
      batch: lots(partial)[0].batch,
      reason: "wrong",
      replace: true,
      qty: 2,
      revision: 3,
      base: 0,
      expected: 4,
    },
    now,
  );
  assert.equal(plan(sent).lines[0].unknown, 2);
  const goal = plan(start).goal;
  const cmd = { op: "draft", items: [{ ...x, qty: 8 }], goal };
  const one = transition(start, 2, cmd, now);
  assert.equal(activeGoal(one, goal.key).length, 1);
  assert.equal(one.orders.at(-1).status, "draft");
  assert.throws(() =>
    transition(one, 3, { ...cmd, goal: { ...goal, rev: 3 } }, now),
  );
  assert.throws(() => transition(partial, 3, cmd, now));
  assert.throws(() => transition(start, 2, cmd, now + 86400000));
  const cancelled = transition(one, 3, { op: "cancel", id: "PO-1003" }, now);
  assert.equal(activeGoal(cancelled, goal.key).length, 0);
});

import { allocate } from "../priorities.ts";
test("priority consumes each stock and arrival once, protects buffer and rejects stale/duplicate goals", () => {
  const now = Date.parse("2026-12-12T10:00Z"),
    zone = "Asia/Riyadh";
  const a = {
    id: crypto.randomUUID(),
    name: "A",
    due: "2026-12-18",
    qty: 9,
    parts: [
      { ref: x.ref, units: 1 },
      { ref: y.ref, units: 1 },
    ],
  };
  const b = {
    ...a,
    id: crypto.randomUUID(),
    name: "B",
    due: "2026-12-12",
    qty: 6,
  };
  const c = { ...a, id: crypto.randomUUID(), name: "C", qty: 4 };
  const start = transition(drafts, 1, { op: "issue", id: "PO-1001" }, now);
  const partial = transition(start, 2, receive(3), now);
  const adj = transition(
    partial,
    3,
    {
      op: "adjust",
      base: 5,
      revision: 3,
      count: {
        id: crypto.randomUUID(),
        ref: x.ref,
        expected: 8,
        actual: 7,
        reason: "loss",
      },
    },
    now,
  );
  const sent = transition(
    adj,
    4,
    {
      op: "sendBack",
      ref: x.ref,
      batch: lots(adj)[0].batch,
      reason: "defect",
      qty: 1,
      replace: true,
      id: crypto.randomUUID(),
      expected: 7,
      base: 5,
      revision: 4,
    },
    now,
  );
  const balanceX = balance(sent, x.ref, now);
  const resources = [
    {
      ref: x.ref,
      available: 5 + balanceX.added + balanceX.adjusted + balanceX.vendorNet,
      pending: balanceX.pending,
      cost: 100,
      safety: 2,
      vendor: "North",
    },
    {
      ref: y.ref,
      available: 50,
      pending: 0,
      cost: null,
      safety: 0,
      vendor: "",
    },
  ];
  const run = (goals, include = true, protect = false) =>
    allocate(sent, goals, resources, zone, include, protect, now);
  const original = run([a, b]);
  assert.equal(original.short, 6);
  assert.equal(original.pools.get(x.ref).pending, 1);
  assert.equal(original.pools.get(y.ref).drafts[0].qty, 10);
  const early = run([b, a, c]);
  assert.deepEqual(
    early.results.map((g) => g.gap),
    [0, 2, 4],
  );
  assert.equal(early.bySupplier.get("North").get(x.ref).qty, 6);
  assert.equal(early.bySupplier.get("North").get(x.ref).amount, 600);
  assert.equal(
    early.results
      .flatMap((g) => g.lines)
      .filter((l) => l.ref === x.ref)
      .reduce((s, l) => s + l.incoming, 0),
    7,
  );
  assert.equal(run([b, a], false).short, 9);
  assert.equal(run([b, a], true, true).short, 4);
  assert.equal(run([b, a]).short, 2);
  assert.equal(resources[0].available, 6);
  const save = { op: "priorities", targets: [a, b], revision: 5 };
  const recorded = transition(sent, 5, save, now);
  assert.equal(sent.targets, undefined);
  assert.deepEqual(recorded.orders, sent.orders);
  assert.throws(() => transition(recorded, 6, save));
  assert.throws(() =>
    transition(sent, 5, {
      ...save,
      targets: [
        a,
        { ...a, id: c.id, name: "X", parts: [...a.parts].reverse() },
      ],
    }),
  );
  assert.throws(() => run([a, a]));
  assert.throws(() => run([{ ...a, qty: 0 }]));
  assert.throws(() => run([{ ...a, parts: [a.parts[0], a.parts[0]] }]));
  const unknown = run([{ ...a, qty: 55 }]);
  assert.equal(unknown.bySupplier.get("").get(y.ref).amount, null);
});

import { schedule } from "../priorities.ts";
test("review respects earliest deadlines, does not promise later targets", () => {
  const needs = [
    { name: "one", due: "2026-12-13", qty: 3 },
    { name: "two", due: "2026-12-15", qty: 5 },
    { name: "three", due: "", qty: 1 },
  ];
  assert.deepEqual(
    schedule(needs, "2026-12-15", 4).map((n) => [n.units, n.late]),
    [
      [3, true],
      [1, false],
      [0, false],
    ],
  );
});
test("review guard rejects repeat, overlap, day change and stale revisions", () => {
  const now = Date.now(),
    zone = "Asia/Riyadh",
    review = { rev: 0, today: storeDay(now, zone), zone };
  const c = {
    op: "draft",
    items: [x, y, { ...y, ref: "c".repeat(32), cost: null }],
    review,
  };
  const b = transition(blank(), 0, c, now);
  assert.equal(b.orders.length, 2);
  assert.equal(b.orders[1].items.length, 2);
  assert.deepEqual(balance(b, x.ref), balance(blank(), x.ref));
  assert.throws(() => transition(b, 0, c, now), /stale/);
  assert.throws(() => transition(b, 1, c, now), /stale review/);
  assert.throws(
    () => transition(b, 1, { ...c, review: { ...review, rev: 1 } }, now),
    /overlapping/,
  );
  assert.throws(
    () => transition(blank(), 0, c, now + 86400000),
    /stale review/,
  );
});
import {coverage} from "../historical.ts";
const historical=parse(readFileSync("public/sample.csv","utf8")).lines.filter(l=>l.store==="Riyadh");
const spec={cut:"2026-11-25",days:14};
test("historical completeness uses store days, not product days",()=>{
 const c=coverage(historical,spec);
 const a=c.rows.find(l=>l.sku==="AUR-101");
 assert.equal(a.units,91);assert.equal(a.issue,null);
 assert.ok(coverage(historical,{...spec,cut:"2026-09-25"}).gaps.includes("2026-09-21"));
 const reason=(rows,cut=spec.cut)=>coverage(rows,{...spec,cut}).rows.find(l=>l.sku==="AUR-101").issue;
 assert.equal(reason(historical,"2026-11-29"),"end");
 assert.equal(reason(historical.map(l=>({...l,leadDays:0}))),"zero");
 assert.equal(reason(historical.filter(l=>l.date!=="2026-11-27")),"gap");
 assert.equal(reason(historical.filter(l=>l.date!=="2026-11-27"||l.sku!=="AUR-101")),null)
});
import {impact,daily} from "../historical.ts";
test("past proposal vs observed units, cancellations, partial returns and no lookahead",()=>{
 const run=(rows,days=14)=>impact(rows,{...spec,days}).rows.find(l=>l.sku==="AUR-101");
 const a=run(historical);
 assert.deepEqual([a.lead,a.safety,a.onHand,a.units],[4,6,8,91]);
 assert.deepEqual(a.metric,{end:"2026-11-29",observed:21,proposed:24,matched:19,diff:5});
 assert.deepEqual(daily(historical,a.sku,"2026-11-26",a.metric.end).map(d=>d.units),[6,0,6,9]);
 const b=run(historical,7);
 assert.deepEqual([b.units,b.metric.proposed,b.metric.diff],[46,25,6]);
 const altered=historical.map(l=>l.date>spec.cut?{...l,qty:4,returnedQty:2,unitCost:null}:l);
 assert.equal(run(altered).metric.proposed,24);
 assert.equal(run(altered).metric.observed,altered.filter(l=>l.sku===a.sku&&l.date>spec.cut&&l.status==="paid").length*2);
 assert.equal(run(historical.filter(l=>l.date!=="2026-11-28")).metric,null);
});
import {compare,snapshot} from "../trialStore.ts";
test("history compares only eligible intersection within one scope",()=>{
 const a=snapshot("file-1",spec,impact(historical,spec),k=>k);
 const b={...a,values:[["AUR-101",-2]]};
 assert.deepEqual(compare(a,b),{left:5,right:2,n:1,omitted:a.values.length+a.excluded-1});
 assert.throws(()=>compare(a,{...b,scope:"file-2"}));
 assert.equal(compare(a,{...b,values:[]}).left,null)
})
test("historical scopes cannot combine stores, currencies or a later launch",()=>{
 const row=historical[0];
 for(const patch of [{store:"other"},{currency:"AED"}])
 assert.throws(()=>coverage([row,{...row,...patch}],spec),/mixed scope/);
 const later={...row,sku:"later",leadDays:4,date:"2026-11-26"};
 assert.equal(impact([...historical,later],spec).rows.find(r=>r.sku==="later").issue,"new");
 const gap=coverage(historical.filter(l=>l.date!=="2026-11-19"),spec);
 assert.ok(gap.rows.every(r=>r.zeroDays<=13&&r.issue==="past"))
})
test("no measurement before lock and no comparison across cutoffs",()=>{
 const prior=impact(historical,spec,false);
 assert.ok(prior.rows.every(l=>l.metric===null));
 assert.equal(prior.rows.find(l=>l.sku==="AUR-101").proposed,24);
 const a=snapshot("demo",spec,impact(historical,spec),k=>k);
 assert.throws(()=>compare(a,{...a,cut:"2026-11-24"}),/cutoff/);
})

import { indexSales, available, analyze, reviewCsv } from "../slowStock.ts";
import { shift } from "../domain.ts";

const slowEnd = "2026-11-29";
const recent = (sku, days, patch = {}) => ({
  ...lines[0], sku, date: shift(slowEnd, -days), orderId: String(days),
  qty: 2, returnedQty: 0, onHand: 3, unitCost: 100, ...patch,
});
const covered = Array.from({length:7},(_,i)=>recent("daily",i,{onHand:0}));
function stockResult(data, book=blank(), days=7) {
  const index=indexSales(data, r[0], "SAR", slowEnd);
  const refs=new Map(data.map(l=>[JSON.stringify([l.store,l.sku]),l.sku]));
  return analyze(index,available(index, book, refs),days);
}
test("slow stock: inclusive window, positive units kept, no resets from cancellation or complete return",()=>{
  const data=[...covered,recent("slow",7),recent("slow",1,{returnedQty:2}),
    recent("slow",0,{status:"cancelled"}),recent("new",2,{returnedQty:2}),
    recent("active",6,{returnedQty:1}),recent("unknown",8,{unitCost:null}),recent("zero",8,{unitCost:0})];
  const out=stockResult(data);
  assert.deepEqual(out.counts,{slow:3,short:1,active:1});
  assert.deepEqual([out.units,out.value,out.unknown],[9,300,1]);
  const [idle,fresh,active]=out.rows;
  assert.equal(idle.age,7);
  assert.equal(idle.sold,0);
  assert.equal(fresh.reason,"new");
  assert.equal(fresh.sale,null);
  assert.equal(active.sold,1);
  const gap=stockResult(data.filter(l=>l.date!==shift(slowEnd,-3)));
  assert.equal(gap.missing,1);
  assert.equal(gap.counts.slow,0);
  assert.equal(gap.counts.active,1);
  assert.equal(stockResult(data,blank(),14).rows[0].status,"active");
  for(const patch of [{store:"elsewhere"},{currency:"AED"},{date:"2026-12-01"}])
    assert.throws(()=>stockResult([...data,recent("slow",8,patch)]),/mixed scope/);
  const csvRows=reviewCsv(out.rows,r[0],"SAR",out.start,slowEnd);
  assert.equal(csvRows[4].at(-1),null);
  assert.equal(csvRows[5].at(-1),0);
  assert.throws(()=>csv(reviewCsv([{...idle,name:"=bad"}],r[0],"SAR",out.start,slowEnd)),/unsafe/);
});
test("slow stock: uses current ledger, excludes incoming units, deterministic latest cost and no mutations",()=>{
  const data=[...covered,recent("a",7,{orderId:"B"}),recent("a",7,{orderId:"A",unitCost:205})];
  const book={...blank(),orders:[{status:"open",issued:Date.now(),items:[{ref:"a",lead:2,qty:20}],moves:[{ref:"a",qty:5}]}],
    returns:[{ref:"a",qty:2,replace:true,deliveries:[{qty:1}]}],adjustments:[{ref:"a",expected:3,actual:1}]};
  const snapshot=structuredClone({book,data});
  for(const order of [data,data.toReversed()]){
    const out=stockResult(order,book);
    assert.equal(out.units,5);
    assert.equal(out.value,1025);
  }
  assert.deepEqual({book,data},snapshot);
  assert.equal(stockResult(data,{...blank(),adjustments:[{ref:"a",expected:3,actual:0}]}).rows.length,0);
});
test("slow stock: 30k lines indexed once across windows, Riyadh sample reflects net sales",()=>{
  const data=Array.from({length:30000},(_,i)=>recent(String(i%100),i%30,{orderId:String(i)}));
  const out=stockResult(data,blank(),30);
  assert.equal(out.rows.length,100);
  assert.equal(out.rows.reduce((n,p)=>n+p.sold,0),60000);
  const sample=parse(readFileSync("public/sample.csv","utf8")).lines.filter(l=>l.store==="Riyadh");
  const index=indexSales(sample,"Riyadh","SAR",slowEnd);
  assert.equal(index.products.get("AUR-101").sale,slowEnd);
  assert.equal(index.products.get("AUR-101").units[2],summary(sample.filter(l=>l.sku==="AUR-101"&&l.date>="2026-10-31")).units);
});

import { customerReturns, returnsCsv } from "../customerReturns.ts";
const outcome = data => customerReturns(data, r[0], "SAR", "2026-11-23", slowEnd);
test("customer returns: order dates, full and partial returns, cancelled and supplier movements", () => {
  const base=Array.from({length:14},(_,i)=>recent("ignored",i,{status:"cancelled"}));
  const source=[...base,
    recent("A",13,{qty:4,returnedQty:1}),
    recent("A",7,{qty:6,returnedQty:1}),
    recent("A",6,{qty:3,returnedQty:3,unitPrice:121}),
    recent("A",0,{qty:7,returnedQty:2,unitPrice:210,netDiscount:99}),
    recent("A",0,{qty:20,returnedQty:20,status:"cancelled"}),
    recent("A",-1,{qty:20,returnedQty:20}),
    recent("A",14,{qty:20,returnedQty:20}),
    recent("B",0,{qty:1,unitCost:null}),
    recent("C",7,{qty:1})
  ];
  const copy=structuredClone(source);
  const a=outcome(source);
  assert.deepEqual(source,copy);
  assert.equal(a.current.units,11);
  assert.equal(a.current.returned,5);
  assert.equal(a.current.value,783);
  assert.equal(a.current.rate,500/11);
  assert.equal(a.rows[0].delta,30);
  assert.equal(a.rows[1].current.rate,0);
  assert.equal(a.rows[2].current.rate,null);
  assert.equal(a.rows[1].delta,null);
  assert.equal(a.rows[2].delta,null);
  assert.equal(a.complete,true);
  const gap=outcome(source.filter(l=>l.date!=="2026-11-21"));
  assert.deepEqual(gap.covered,[7,6]);
  assert.equal(gap.delta,null);
  assert.ok(gap.rows.every(l=>l.delta===null));
  assert.equal(outcome(base).rows.length,0);
  assert.equal(outcome(base).current.value,null);
  assert.equal(outcome([recent("A",1,{unitPrice:0,returnedQty:1})]).current.value,0);
  assert.equal(outcome([recent("A",1,{unitPrice:null,returnedQty:1})]).current.value,null);
  for(const patch of [{store:"Dubai"},{currency:"AED"},{returnedQty:3}])
    assert.throws(()=>outcome([recent("A",1,patch)]));
  assert.throws(()=>csv(returnsCsv(a,[{...a.rows[0],name:"=BAD"}])),/unsafe/);
  assert.equal(returnsCsv(a,a.rows)[1][10],50);
  assert.equal(returnsCsv(a,a.rows)[1][11],7.83);
  const single=customerReturns(source,r[0],"SAR",slowEnd,slowEnd);
  assert.deepEqual([single.previous,single.through,single.current.returned],["2026-11-28","2026-11-28",2]);
});
test("customer returns: 30k lines agree with independent gross units",()=>{
 const rows=Array.from({length:30000},(_,i)=>recent("S"+i%500,i%14,{qty:4,returnedQty:i%3,orderId:String(i)}));
 const a=outcome(rows);
 const current=summary(rows.filter(l=>l.date>=a.start));
 assert.equal(a.current.units,current.units+current.returns);
 assert.equal(a.current.returned,current.returns);
 assert.equal(a.rows.length,500);
 assert.equal(a.current.units+a.prior.units,120000);
});
