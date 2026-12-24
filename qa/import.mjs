import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fields, group, parse, summary } from "../domain.ts";
import {
  autoMap,
  cleanCount,
  cleanDate,
  cleanMoney,
  parseFile,
  targets,
} from "../importMap.ts";

const file = (...rows) => rows.join("\n");
const line = (r) => [r.date, r.sku, r.qty, r.unitPrice, r.unitCost];

test("documented 17-column files keep the original lines and errors", () => {
  for (const name of ["sample", "sample-v2", "errors"]) {
    const raw = readFileSync("public/" + name + ".csv", "utf8");
    const { absent, info, ...now } = parseFile(raw);
    assert.deepEqual(now, parse(raw), name);
    assert.deepEqual(absent, []);
    assert.equal(info, undefined);
  }
  // A complete mapping stored by an earlier version takes the same path.
  const raw = readFileSync("public/sample.csv", "utf8").replace(
    "store,currency",
    "Shop,currency",
  );
  const map = fields.map((_, i) => i);
  assert.deepEqual(parseFile(raw, map).lines, parse(raw, map).lines);
  assert.equal(parseFile(raw, map).lines.length, 3204);
});

test("four columns are enough and unknown cost never becomes zero", () => {
  const b = parseFile(
    file("التاريخ,المنتج,الكمية,السعر", "2026-11-01,قهوة,3,58.00", "2026-11-02,كوب,1,45"),
  );
  assert.deepEqual(b.errors, []);
  assert.deepEqual(b.lines.map(line), [
    ["2026-11-01", "قهوة", 3, 5800, null],
    ["2026-11-02", "كوب", 1, 4500, null],
  ]);
  const s = summary(b.lines);
  assert.equal(s.sales, 21900);
  assert.deepEqual([s.cost, s.profit, s.margin], [null, null, null]);
  for (const f of ["unitCost", "onHand", "orderId", "customerKey", "returnedQty"])
    assert.ok(b.absent.includes(f), f);
  assert.equal(b.info.missingCost, 2);
  assert.equal(b.lines[0].currency, "SAR");
  assert.equal(b.lines[0].status, "paid");
  // Rows without an order number are separate sales, not one basket.
  assert.equal(s.orders, 2);
});

test("English headers with cost give the exact profit", () => {
  const b = parseFile(
    file(
      "Order Date;Product Name;SKU;Quantity;Unit Price;Unit Cost;Status",
      '03/11/2026 14:20;"Beans, 250g";B-1;12;"1,058.50";SAR 900;Delivered',
      "25/11/2026;Beans 250g;B-1;2.00;1058.5;;canceled",
    ),
  );
  assert.deepEqual(b.errors, []);
  assert.deepEqual(b.lines.map(line), [
    ["2026-11-03", "B-1", 12, 105850, 90000],
    ["2026-11-25", "B-1", 2, 105850, null],
  ]);
  assert.equal(b.lines[1].name, "Beans, 250g");
  assert.equal(summary(b.lines).profit, 12 * 15850);
  assert.equal(b.info.ambiguous, false);
  assert.equal(b.info.missingCost, 0);
});

test("a partly missing cost keeps only that product unknown", () => {
  const b = parseFile(
    file("date,product,qty,price,cost", "2026-11-01,A,1,10,4", "2026-11-01,B,1,10,", "2026-11-01,C,1,10,0"),
  );
  const by = group(b.lines, "sku");
  assert.equal(summary(by.get("A")).profit, 600);
  assert.equal(summary(by.get("B")).profit, null);
  assert.equal(summary(by.get("C")).profit, 1000);
  assert.deepEqual([b.info.missingCost, b.info.zeroCost], [1, 1]);
});

test("headers that could mean something else are left to the person", () => {
  for (const h of ["Total", "الإجمالي", "السعر (شامل الضريبة)", "Price (total)", "الكمية المطلوبة"])
    assert.deepEqual(autoMap([h]).filter((n) => n >= 0), [], h);
  assert.equal(autoMap(["السعر (ر.س)"])[targets.indexOf("unitPrice")], 0);
  assert.equal(autoMap(["الكمية المتاحة"])[targets.indexOf("onHand")], 0);
  assert.equal(autoMap(["الكمية المتاحة"])[targets.indexOf("qty")], -1);
  const b = parseFile(file("date,product,qty,total", "2026-11-01,A,2,30"));
  assert.deepEqual(b.info.needs, ["unitPrice"]);
  assert.equal(b.errors[0][1], "required");
  assert.equal(b.lines.length, 0);
});

test("manual mapping completes, reuses and clears columns", () => {
  const raw = file("a,b,c,d,e", "2026-11-01,A,2,30,pending", "2026-11-02,A,1,30,x");
  const map = targets.map(() => -1);
  const set = (f, n) => (map[targets.indexOf(f)] = n);
  set("date", 0), set("name", 1), set("qty", 2), set("unitPrice", 3);
  assert.equal(parseFile(raw, map).errors.length, 0);
  set("status", 4);
  assert.equal(parseFile(raw, map).errors[0][1], "format");
  set("status", 3);
  assert.equal(parseFile(raw, map).errors[0][1], "repeat");
  // Dropping one column of a documented file also works.
  const sample = readFileSync("public/sample.csv", "utf8");
  const partial = fields.map((_, i) => i).with(fields.indexOf("unitCost"), -1);
  const b = parseFile(sample, partial);
  assert.deepEqual(b.errors, []);
  assert.equal(b.lines.length, 3204);
  assert.equal(summary(b.lines).profit, null);
  assert.equal(b.lines[0].name, "Studio");
});

test("dates are read as written and doubtful orders are flagged", () => {
  assert.equal(cleanDate("2026-11-01T23:30:00+03:00", "dmy"), "2026-11-01");
  assert.equal(cleanDate("٠٣/١١/٢٠٢٦", "dmy"), "2026-11-03");
  assert.equal(cleanDate("03/11/2026", "mdy"), "2026-03-11");
  const rows = (...d) =>
    parseFile(file("date,product,qty,price", ...d.map((v) => v + ",A,1,5")));
  assert.equal(rows("03/11/2026").info.ambiguous, true);
  assert.equal(rows("11/25/2026", "11/03/2026").info.options.dateOrder, "mdy");
  assert.equal(rows("11/25/2026", "11/03/2026").lines[1].date, "2026-11-03");
  assert.equal(rows("25/11/2026", "11/25/2026").errors[0][1], "dateError");
  assert.equal(rows("31/02/2026").errors[0][1], "dateError");
  assert.equal(rows("tomorrow").errors[0][1], "dateError");
});

test("amounts are cleaned but never guessed", () => {
  assert.equal(cleanMoney("١٬٢٥٠٫٥٠ ر.س", "SAR"), "1250.50");
  assert.equal(cleanMoney("249.0000", "SAR"), "249.00");
  // Three decimals, a decimal comma and another currency stay unreadable.
  for (const v of ["1.250", "12,50", "216.5217", "249 AED", "-5"])
    assert.equal(
      parseFile(file("date,product,qty,price", `2026-11-01,A,1,"${v}"`))
        .errors[0]?.[1],
      "number",
      v,
    );
  assert.equal(cleanCount("1,000.0"), "1000");
  assert.equal(
    parseFile("date,product,qty,price\n2026-11-01,A,1,$5", undefined, { currency: "USD" })
      .lines[0].unitPrice,
    500,
  );
});

test("orders, guests and long names", () => {
  const long = "منتج ".repeat(25).trim();
  const b = parseFile(
    file(
      "رقم الطلب,العميل,تاريخ الطلب,اسم المنتج,الكمية,سعر الوحدة",
      `1,+966500000000,2026-11-01,${long},1,5`,
      `1,+966500000000,2026-11-01,B,1,5`,
      `2,,2026-11-01,B,1,5`,
      `3,,2026-11-01,B,1,5`,
    ),
  );
  assert.deepEqual(b.errors, []);
  assert.equal(summary(b.lines).orders, 3);
  assert.equal(new Set(b.lines.map((l) => l.customerKey)).size, 3);
  assert.equal(b.lines[0].sku, long);
  const bad = parseFile("date,product,qty,price\n2026-11-01,=SUM(1),1,5\n2026-11-01,A,1,5,9");
  assert.deepEqual(bad.errors.map(([n, k]) => [n, k]).sort(), [[2, "text"], [3, "text"]]);
});
