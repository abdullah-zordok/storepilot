import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
export async function round2({ p, click, snap, download, url, metrics }) {
  const nav = async (name) => {
    const btn = p.locator("nav").getByText(name, { exact: true });
    if (!(await btn.isVisible())) await p.locator(".moreNav").click();
    await btn.click();
  };
  const view = p.locator(".views input");
  const period = p.locator(".controls select").last();
  const store = p.locator(".controls select").first();
  const graph = p.locator(".graph svg");
  await p.setViewportSize({ width: 390, height: 844 });
  assert.equal(await p.locator("nav button:visible").count(), 5);
  await p.locator(".moreNav").click();
  assert.equal(await p.locator("nav button[data-page]:visible").count(), 8);
  await p.locator(".moreNav").press("Escape");
  const touch = await p
    .context()
    .browser()
    .newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
  try {
    await touch.goto(url);
    await touch.locator(".comparison input").tap();
    await touch.locator(".graph svg").tap({ position: { x: 120, y: 85 } });
    await touch.locator("main>.chip").waitFor();
    assert.equal(await touch.locator(".readout b").count(), 3);
    await touch.locator(".graph svg").scrollIntoViewIfNeeded();
    await touch.screenshot({ path: resolve("qa/touch.png") });
  } finally {
    await touch.close();
  }
  await p.locator(".comparison input").check();
  await graph.press("Home");
  await graph.press("ArrowRight");
  assert.equal(await graph.getAttribute("aria-valuenow"), "1");
  await graph.press("Enter");
  await graph.scrollIntoViewIfNeeded();
  await snap("phone-comparison");
  await p.locator("main>.chip").click();
  await nav("المخزون");
  await p.locator(".stockMobile summary").first().click();
  await snap("phone-supply");
  await nav("التنبيهات");
  await snap("phone-alerts");
  await click("English");
  await snap("alerts-en");
  await click("العربية");
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.locator("input").first().fill("0");
  await p.locator("input").last().fill("999");
  assert.equal(await p.locator(".signal").count(), 0);
  await click("القيم الأصلية");
  await p.locator("input").last().fill("35");
  await p.reload();
  await p.locator(".alerts").waitFor();
  assert.equal(await p.locator("input").last().inputValue(), "35");
  await snap("alerts");
  await p.locator(".alerts section").first().locator("button").first().click();
  await p.locator(".simulation").waitFor();
  await p.goBack();
  await p.locator(".alerts section").last().locator("button").first().click();
  assert.equal((await download()).length, 1);
  await nav("نظرة عامة");
  await graph.scrollIntoViewIfNeeded();
  const box = await graph.boundingBox();
  await p.mouse.move(box.x + box.width * 0.15, box.y + 50);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width * 0.55, box.y + 60, { steps: 8 });
  await snap("drag");
  await p.mouse.up();
  assert.equal(await period.inputValue(), "custom");
  await p.locator(".dateButton").click();
  await p.locator("[type=date]").first().fill("2026-09-01");
  await p.locator("[type=date]").last().fill("2026-09-07");
  await snap("date-range");
  await click("تطبيق الفترة");
  await p.getByText(/الأيام السابقة خارج/).waitFor();
  assert.equal(await p.locator(".readout b").nth(1).innerText(), "—");
  await period.selectOption("90");
  await p.locator(".dateButton").click();
  await p.locator("[type=date]").first().fill("2026-09-05");
  await p.locator("[type=date]").last().fill("2026-09-11");
  await click("تطبيق الفترة");
  await graph.press("Home");
  assert.equal(await p.locator(".readout b").nth(1).innerText(), "—");
  await graph.press("End");
  assert.notEqual(await p.locator(".readout b").nth(1).innerText(), "—");
  await nav("التقارير");
  await view.fill("أسبوع سبتمبر");
  await click("حفظ المنظور");
  await period.selectOption("14");
  await view.fill("آخر أسبوعين");
  await click("حفظ المنظور");
  await p.reload();
  await click("أسبوع سبتمبر");
  assert.equal(await period.inputValue(), "custom");
  await snap("views");
  await store.selectOption("1");
  assert.equal(await p.locator(".saved").count(), 0);
  await store.selectOption("0");
  await click("آخر أسبوعين");
  assert.equal(await period.inputValue(), "14");
  await p.emulateMedia({ media: "print" });
  assert.equal(await p.locator(".tools:visible").count(), 0);
  await p.pdf({
    path: resolve("qa/report.pdf"),
    format: "A4",
    printBackground: true,
  });
  await snap("print");
  await p.emulateMedia({ media: "screen" });
  await nav("المنتجات");
  await p.locator(".link").first().click();
  const link = p.url(),
    sku = await p.locator("h1 small").innerText();
  assert.ok(!link.includes(sku));
  const sample = readFileSync(resolve("public/sample.csv"), "utf8")
    .trim()
    .split(/\r?\n/);
  const header = sample.shift();
  const upload = async (rows) => {
    await nav("استيراد");
    await p.locator("[type=file]").setInputFiles({
      name: "inventory.csv",
      mimeType: "text/csv",
      buffer: Buffer.from([header, ...rows].join("\r\n")),
    });
    await p
      .getByRole("button", { name: "تأكيد الاستيراد" })
      .click({ timeout: 30000 });
    await p.locator(".stats").waitFor({ timeout: 30000 });
  };
  await upload(sample.reverse());
  await p.goto(link);
  await p.locator(".simulation").waitFor();
  assert.equal(await p.locator("h1 small").innerText(), sku);
  await nav("التقارير");
  assert.equal(await p.locator(".saved").count(), 2);
  await upload(sample.slice(1));
  await p.goto(link);
  await p.locator("[role=alert]").waitFor();
  assert.equal(await p.locator(".simulation").count(), 0);
  await nav("التقارير");
  assert.equal(await p.locator(".saved").count(), 0);
  const big = Array.from(
    { length: 30000 },
    (_, i) =>
      "Local,SAR,Asia/Riyadh,O" +
      i +
      ",1,2026-11-10,SKU" +
      (i % 40) +
      ",3,100,60,20,1,paid,C" +
      (i % 40) +
      ",12,4,5",
  );
  const start = Date.now();
  await upload(big.map((r) => r + ",,,,"));
  metrics.import30000ms = Date.now() - start;
  assert.match(await p.locator(".stats").innerText(), /5,400,000/);
  await snap("large-data");
  await p.reload();
  await p.locator(".stats").waitFor({ timeout: 30000 });
  await nav("استيراد");
  await p.locator("[type=file]").setInputFiles({
    name: "too-large.csv",
    mimeType: "text/csv",
    buffer: Buffer.alloc(5000001),
  });
  await p.locator("[role=alert]").waitFor();
}
