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
    await p.screenshot({ path: resolve("qa/round14/" + name + ".png") });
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
  async function totals(p, rate, eligible, pending) {
    for (const [k, v] of Object.entries({ rate, eligible, pending }))
      assert.equal(await p.getByTestId(k).innerText(), String(v), k);
  }
  if (stage !== "before") {
    const p = await fresh(360);
    await upload(p, [
      line("A2", "secret-a", 2),
      line("A1", "secret-a", 2),
      line("A1", "secret-a", 2, "paid", 0, 2),
      line("B1", "secret-b", 2),
      line("B2", "secret-b", 9, "paid", 1),
      line("C1", "secret-c", 2),
      line("C2", "secret-c", 10),
      line("D1", "secret-d", 29),
      line("D2", "secret-d", 30),
      line("E1", "secret-e", 2),
      line("E2", "secret-e", 3, "cancelled"),
    ]);
    await customers(p);
    await totals(p, "50%", 4, 1);
    assert.ok(!(await p.locator(".speed").innerText()).includes("secret-"));
    const week = p.locator(".spWeek").first();
    await week.tap();
    assert.equal(await p.locator(".spPerson").count(), 4);
    assert.match(
      await p.locator(".spPerson").first().innerText(),
      /الفارق بالأيام · 0/,
    );
    assert.match(await p.locator(".spPerson").nth(1).innerText(), /مرتجع كامل/);
    await p.locator(".spTools select").selectOption("miss");
    assert.equal(await p.locator(".spPerson").count(), 2);
    await p.locator(".spTools input").fill("bad");
    await p.locator(".spNone button").tap();
    await p.locator(".spTools input").fill("B2");
    await click(p, "English");
    assert.equal(await p.locator(".spPerson").count(), 1);
    await p
      .locator(".spGroup:has(.spAudit)")
      .evaluate((e) => e.scrollIntoView());
    await shot(p, stage === "edge" ? "edge" : "after", 360);
    await p.locator("[data-window='14']").tap();
    await totals(p, "75%", 4, 1);
    await p.locator("[data-window='30']").tap();
    if (stage === "final") {
      assert.ok(!(await p.locator(".speed").innerText()).includes("0 / 0"));
      assert.equal(await p.locator(".spSuggest").count(), 1);
    }
    await totals(p, "—", 0, 5);
    await click(p, "العربية");
    await p.locator(".spJump").tap();
    if (stage === "final") {
      const key = p.locator(".spKey").first();
      assert.ok(
        !(await p.locator(".customerTable").innerText()).includes("secret-"),
      );
      await key.locator("summary").tap();
      assert.match(await key.innerText(), /secret-a/);
    }
    await click(p, "نظرة عامة");
    await p.goBack();
    await totals(p, "50%", 4, 1);
    await p.reload();
    await p.locator(".speed").waitFor();
    await totals(p, "50%", 4, 1);
    console.log(
      "360 audit, search, clear, pending, duplicate lines, returns, cutoff, language, back and reload passed",
    );
    await p.context().close();
  }
  if (stage === "final") {
    const sample = Papa.parse(
      readFileSync(resolve("public/sample.csv"), "utf8"),
      { header: true, skipEmptyLines: true },
    ).data;
    async function expected(p, store, start, end, window) {
      const orders = new Map();
      for (const l of sample) {
        if (
          l.store !== store ||
          l.status !== "paid" ||
          l.date < start ||
          l.date > end
        )
          continue;
        if (!orders.has(l.customerKey)) orders.set(l.customerKey, {});
        orders.get(l.customerKey)[l.orderId] = l.date;
      }
      let complete = 0,
        back = 0;
      for (const record of orders.values()) {
        const [a, b] = Object.values(record).sort();
        if (Date.parse(end) - Date.parse(a) >= window * 86400000) {
          complete++;
          if (b && Date.parse(b) - Date.parse(a) <= window * 86400000) back++;
        }
      }
      console.log(
        store,
        start,
        end,
        window,
        back,
        complete,
        orders.size - complete,
      );
      await totals(
        p,
        complete ? Number(((back / complete) * 100).toFixed(1)) + "%" : "—",
        complete,
        orders.size - complete,
      );
    }
    const p = await fresh(1440);
    await customers(p);
    const windowButton = (d) => p.locator("[data-window='" + d + "']");
    const period = p.locator(".controls select").last(),
      store = p.locator(".controls select").first();
    await expected(p, "Riyadh", "2026-10-31", "2026-11-29", 7);
    assert.match(
      await p.locator(".customerTable tbody tr").first().innerText(),
      /C112.*\s6\s5\s9,323/,
    );
    await windowButton(14).press("Enter");
    await expected(p, "Riyadh", "2026-10-31", "2026-11-29", 14);
    await windowButton(30).tap();
    await expected(p, "Riyadh", "2026-10-31", "2026-11-29", 30);
    await period.selectOption("90");
    await windowButton(30).tap();
    await expected(p, "Riyadh", "2026-09-01", "2026-11-29", 30);
    await store.selectOption("1");
    await expected(p, "Dubai", "2026-10-31", "2026-11-29", 7);
    await store.selectOption("0");
    await p.locator(".dateButton").click();
    await p.locator("[type=date]").first().fill("2026-11-10");
    await p.locator("[type=date]").last().fill("2026-11-10");
    await click(p, "تطبيق الفترة");
    await expected(p, "Riyadh", "2026-11-10", "2026-11-10", 7);
    await period.selectOption("30");
    await click(p, "نظرة عامة");
    const graph = p.locator(".graph svg");
    await graph.press("Home");
    await graph.press("Enter");
    await customers(p);
    await expected(p, "Riyadh", "2026-10-31", "2026-10-31", 7);
    await p.locator("main>.chip").click();
    await expected(p, "Riyadh", "2026-10-31", "2026-11-29", 7);
    for (const lang of ["ar", "en"]) {
      if (lang === "en") await click(p, "English");
      for (const [width, label] of [
        [1440, "desktop"],
        [768, "tablet"],
        [390, "mobile"],
        [360, "narrow"],
      ]) {
        await p.setViewportSize({ width, height: width === 1440 ? 960 : 875 });
        await p
          .locator(".speed")
          .evaluate((e) => e.scrollIntoView({ block: "start" }));
        await shot(p, (lang === "ar" ? "ar-" : "") + label, width);
        assert.ok(
          await p.evaluate(
            () =>
              document.documentElement.scrollWidth <= innerWidth &&
              [
                ...document.querySelectorAll(
                  ".speed,.spWeek,.spRate,.spSummary,.spPicker",
                ),
              ].every((n) => n.scrollWidth <= n.clientWidth + 1),
          ),
          lang + width,
        );
        assert.ok(
          await p
            .locator(".spNote bdi")
            .evaluate((n) => n.getClientRects().length === 1),
        );
        if (width <= 390)
          assert.ok(
            await p
              .locator(".spCount")
              .evaluateAll((ns) => ns.every((n) => n.clientHeight < 30)),
            lang + width,
          );
        assert.equal(
          await p.locator(".spMobile").first().isVisible(),
          width <= 390,
        );
      }
      const wk = p.locator(".spWeek").first();
      await wk.press("Enter");
      await p.locator(".spPerson").first().waitFor();
      await wk.evaluate((e) => e.scrollIntoView());
      await shot(p, lang + "-details", 360);
      await wk.press("Enter");
    }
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
    await totals(big, "100%", 10000, 0);
    await big.locator(".spWeek").first().tap();
    assert.equal(await big.locator(".spPerson").count(), 10);
    await big.locator(".spPages button").last().tap();
    assert.equal(await big.locator(".spPages bdi").innerText(), "2 / 1000");
    await big.locator(".spTools input").fill("C-10000");
    assert.equal(await big.locator(".spPerson").count(), 1);
    await big.context().close();
    console.log(
      "Riyadh, Dubai, date range, 8 layouts and 30,000 imported lines passed",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
