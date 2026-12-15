import { preview } from "vite";
import { chromium } from "playwright";
import Papa from "papaparse";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const stage = process.argv[2];
const server = await preview({
  preview: { port: 14720, strictPort: true, host: "127.0.0.1" },
});
const url = "http://127.0.0.1:14720";
let browser;
try {
  const exe = resolve(
    process.env.LOCALAPPDATA,
    "ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe",
  );
  browser = await chromium.launch(
    existsSync(exe) ? { executablePath: exe } : {},
  );
  const errors = [];
  async function fresh(width) {
    const c = await browser.newContext({
      viewport: { width, height: 920 },
      hasTouch: true,
      reducedMotion: "reduce",
    });
    c.setDefaultTimeout(7000);
    c.on("page", (p) => {
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
    });
    const p = await c.newPage();
    await p.goto(url);
    await p.locator(".stats").waitFor();
    return p;
  }
  const click = (p, name) =>
    p.getByRole("button", { name, exact: true }).click();
  async function shot(p, name, width) {
    await p.setViewportSize({ width, height: width === 1440 ? 960 : 875 });
    await p.mouse.move(0, 0);
    await p.evaluate(async () => {
      await document.fonts.ready;
      document.activeElement?.blur();
    });
    await p.waitForTimeout(200);
    await p.screenshot({ path: resolve("qa/round15/" + name + ".png") });
  }

  async function customers(p) {
    const entry = p.locator("nav [data-page=customers]");
    if (!(await entry.isVisible())) await p.locator(".moreNav").tap();
    await entry.click();
    await p.locator("main tbody tr").first().waitFor();
  }
  if (stage === "before") {
    const p = await fresh(1440);
    await customers(p);
    await p.locator(".spWeek").first().click();
    await p.locator(".spAudit").evaluate((n) => n.scrollIntoView());
    await shot(p, "before", 1440);
    console.log((await p.locator("main").innerText()).slice(0, 510));
    await p.context().close();
  }
  async function upload(p, rows) {
    await click(p, "استيراد");
    const header =
      "store,currency,timezone,orderId,lineId,date,sku,qty,unitPrice,unitCost,netDiscount,returnedQty,status,customerKey,onHand,leadDays,safety";
    await p.locator("[type=file]").setInputFiles({
      name: "repeat.csv",
      mimeType: "text/csv",
      buffer: Buffer.from([header, ...rows].join("\r\n")),
    });
    await p
      .getByRole("button", { name: "تأكيد الاستيراد" })
      .click({ timeout: 30000 });
    await p.locator(".stats").waitFor({ timeout: 30000 });
  }
  const line = (id, customer, day, status = "paid", returned = 0, n = 1) =>
    "Local,SAR,Asia/Riyadh," +
    id +
    "," +
    n +
    ",2026-11-" +
    String(day).padStart(2, "0") +
    ",SKU,1,12,3,0," +
    returned +
    "," +
    status +
    "," +
    customer +
    ",20,3,0";
  const tab = (p) => p.locator(".nbTabs button").last();
  const align = (loc) =>
    loc.evaluate((n) => n.scrollIntoView({ block: "start" }));
  if (stage !== "before") {
    const p = await fresh(360);
    const item = (id, day, sku = "SKU", n = 1, ret = 0, status = "paid") =>
      line(id, "hidden-" + id[0], day, status, ret, n).replace(
        ",SKU,",
        "," + sku + ",",
      );
    await upload(p, [
      item("A2", 2),
      item("A2", 2, "NEW", 2),
      item("A2", 2, "NEW", 3),
      item("A1", 2),
      item("A1", 2, "SKU", 2, 1),
      item("B1", 2),
      item("B2", 9, "NEW"),
      item("C1", 2),
      item("C2", 9, "SKU", 1, 1),
      item("C3", 9),
      item("D1", 2),
      item("D2", 3, "SKU", 1, 0, "cancelled"),
      item("D3", 10),
      item("E1", 29),
      item("E2", 30),
      item("F1", 2, "SKU", 1, 1),
    ]);
    await customers(p);
    await tab(p).tap();
    const counts = () => p.locator(".nbOutcomes bdi").allTextContents();
    assert.deepEqual(await counts(), ["1", "1", "1", "1", "1", "1"]);
    assert.equal(await p.locator(".nbRank").count(), 2);
    await p.locator(".nbCheck input").tap();
    assert.equal(await p.locator(".nbRank").count(), 1);
    await p.locator(".nbRank").tap();
    if (stage === "final") {
      assert.ok(
        await p
          .locator(".nbTrace")
          .evaluate(
            (n) =>
              n === document.activeElement &&
              n.getBoundingClientRect().top < innerHeight,
          ),
      );
      await p.keyboard.press("Escape");
      assert.ok(
        await p
          .locator(".nbRank")
          .evaluate((n) => document.activeElement === n),
      );
      await p.keyboard.press("Enter");
    }
    await click(p, "English");
    assert.equal(await p.locator(".nbTrace article").count(), 2);
    const audit = await p.locator(".nbTrace").innerText();
    assert.match(audit, /Days apart 0/);
    assert.match(audit, /Days apart 7/);
    assert.ok(!audit.includes("hidden-"));
    await align(p.locator(".nbRank"));
    await shot(p, stage === "edge" ? "edge" : "after", 360);
    await p.locator("[data-state=returned]").tap();
    assert.match(await p.locator(".nbTrace").innerText(), /C2/);
    assert.doesNotMatch(await p.locator(".nbTrace").innerText(), /C3/);
    await p.locator("[data-window='14']").tap();
    assert.deepEqual(await counts(), ["2", "1", "1", "0", "1", "1"]);
    await p.locator("[data-window='30']").tap();
    assert.equal(await p.locator(".nbRank").count(), 0);
    await click(p, "العربية");
    await click(p, "نظرة عامة");
    await p.goBack();
    await tab(p).tap();
    assert.deepEqual(await counts(), ["1", "1", "1", "1", "1", "1"]);
    await p.reload();
    await tab(p).tap();
    assert.deepEqual(await counts(), ["1", "1", "1", "1", "1", "1"]);
    await p.context().close();
    console.log("edge passed");
  }
  if (stage === "final") {
    const p = await fresh(1440);
    await customers(p);
    await tab(p).press("Enter");
    await p.locator(".nbSelect select").selectOption("AUR-101");
    await p.locator("[data-window='14']").press("Enter");
    assert.deepEqual(await p.locator(".nbOutcomes bdi").allTextContents(), [
      "0",
      "7",
      "0",
      "0",
      "0",
      "0",
    ]);
    assert.equal(await p.locator(".nbRank").count(), 5);
    for (const lang of ["ar", "en"]) {
      if (lang === "en") await click(p, "English");
      for (const [w, label] of [
        [1440, "desktop"],
        [768, "tablet"],
        [390, "mobile"],
        [360, "narrow"],
      ]) {
        await p.setViewportSize({ width: w, height: w === 1440 ? 960 : 875 });
        await align(p.locator(".nbTabs"));
        await shot(p, (lang === "ar" ? "ar-" : "") + label, w);
        assert.ok(
          await p.evaluate(
            () =>
              document.documentElement.scrollWidth <= innerWidth &&
              [
                ...document.querySelectorAll(".nb,.nbRank,.nbOutcomes button"),
              ].every((n) => n.scrollWidth <= n.clientWidth + 1),
          ),
          lang + w,
        );
      }
      await p.locator(".nbRank").first().press("Enter");
      await shot(p, lang + "-details", 360);
      await p.locator(".nbTrace").press("Escape");
      assert.equal(await p.locator(".nbTrace").count(), 0);
    }
    await p.locator(".controls select").first().selectOption("1");
    assert.equal(await p.locator(".nb").count(), 0);
    await tab(p).tap();
    await p.locator(".nbAll").tap();
    assert.equal((await p.locator(".nbTrace article").count()) > 0, true);
    await p.context().close();
    const big = await fresh(390);
    big.setDefaultTimeout(30000);
    const data = Array.from({ length: 10000 }, (_, i) => [
      line("A" + i, "K" + i, 1),
      line("A" + i, "K" + i, 1, "paid", 0, 2),
      line("B" + i, "K" + i, 8),
    ]).flat();
    await upload(big, data);
    await customers(big);

    await tab(big).tap();
    assert.equal(
      await big.locator("[data-state=same] bdi").innerText(),
      "10000",
    );
    await big.locator(".nbRank").tap();
    assert.equal(await big.locator(".nbTrace article").count(), 6);
    await big.locator(".nbTrace button").last().tap();
    assert.match(await big.locator(".nbTrace").innerText(), /2 \/ 1667/);
    await big.context().close();
    console.log("8 layouts, keyboard, store reset and 30000 lines passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
