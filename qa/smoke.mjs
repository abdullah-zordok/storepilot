import { preview } from "vite";
import { chromium } from "playwright";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import Papa from "papaparse";
let port = 4720;
const serve = () =>
  preview({ preview: { port, host: "127.0.0.1", strictPort: true } });
const server = await serve().catch((e) => {
  if (!["EACCES", "EADDRINUSE"].includes(e.code)) throw e;
  port = 14720;
  return serve();
});
let browser;
try {
  const fallback = resolve(
    process.env.LOCALAPPDATA || ".",
    "ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe",
  );
  browser = await chromium.launch(
    existsSync(fallback) ? { executablePath: fallback } : {},
  );
  if (process.env.STOREPILOT_ROUND === "9") {
    await (
      await import("./round9.mjs")
    ).round9(browser, "http://127.0.0.1:" + port);
  } else if (process.env.STOREPILOT_ROUND === "8") {
    await (
      await import("./round8.mjs")
    ).round8(browser, "http://127.0.0.1:" + port);
  } else if (process.env.STOREPILOT_ROUND === "7") {
    await (
      await import("./round7.mjs")
    ).round7(browser, "http://127.0.0.1:" + port);
  } else if (process.env.STOREPILOT_ROUND === "6") {
    await (
      await import("./round6.mjs")
    ).round6(browser, "http://127.0.0.1:" + port);
  } else if (process.env.STOREPILOT_ROUND === "5") {
    await (
      await import("./round5.mjs")
    ).round5(browser, "http://127.0.0.1:" + port);
  } else {
    const p = await browser.newPage();
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await p.addInitScript(() => {
      window.metrics = { LCP: 0, CLS: 0 };
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) window.metrics.LCP = e.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((l) => {
        for (const e of l.getEntries())
          if (!e.hadRecentInput) window.metrics.CLS += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    const url = "http://127.0.0.1:" + port;
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    const snap = async (name) => {
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(210);
      const bad = await p.evaluate(
        () =>
          document.documentElement.scrollWidth > innerWidth ||
          document.body.innerText.includes("NaN"),
      );
      assert.equal(bad, false, name);
      await p.screenshot({ path: resolve("qa/" + name + ".png") });
    };
    const file = async (name) => {
      await p
        .locator("[type=file]")
        .setInputFiles(resolve("public/" + name + ".csv"));
      await p.locator("tbody").first().waitFor();
    };
    const metrics = {};
    for (const width of [1440, 390, 768, 360]) {
      await p.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
      await p.goto(url);
      await p.locator(".stats").waitFor();
      await snap("ar-" + width);
      metrics[width] = await p.evaluate(() => window.metrics);
      await click("English");
      await snap("en-" + width);
      await click("العربية");
    }
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.locator("nav").getByText("استيراد").click();
    await file("errors");
    await p.getByText("سطر طلب مكرر").waitFor();
    await snap("errors");
    for (let i = 0; i < 2; i++) {
      await file("sample");
      await click("تأكيد الاستيراد");
      await p.locator(".stats").waitFor();
      const text = await p.locator(".stats").innerText();
      if (i) assert.equal(text, metrics.total);
      metrics.total = text;
      await p.locator("nav").getByText("استيراد").click();
    }
    await click("نظرة عامة");
    await p.locator(".controls select").first().selectOption("1");
    assert.match(await p.locator(".stats").innerText(), /AED/);
    await p.locator(".controls select").last().selectOption("90");
    await p.getByText("تكلفة ناقصة").first().waitFor();
    await p.reload();
    await p.locator(".stats").waitFor();
    assert.equal(await p.locator(".controls select").last().inputValue(), "90");
    await p.locator(".controls select").first().selectOption("0");
    await p.locator(".controls select").last().selectOption("30");
    const first = p.locator(".stats button").first();
    await first.click();
    await p.locator("dialog[open]").waitFor();
    await p.keyboard.press("Escape");
    assert.ok(await first.evaluate((e) => document.activeElement === e));
    await p.locator(".graph svg").click({ position: { x: 300, y: 60 } });
    await p.locator("main>.chip").click();
    await click("أعلى المبيعات بهامش ضعيف");
    await snap("filtered");
    await p.locator(".link").first().click();
    await p.reload();
    await p.locator(".simulation").waitFor();
    const before = await p.locator(".simulation").innerText();
    await p.locator("input").first().fill("170");
    assert.notEqual(await p.locator(".simulation").innerText(), before);
    await snap("detail");
    await click("إلغاء المحاكاة");
    assert.equal(await p.locator(".simulation").innerText(), before);
    await click("قائمة إعادة الطلب");
    await p.locator("[type=checkbox]").first().uncheck();
    const expected = await p
      .locator("tbody tr:has(:checked)")
      .evaluateAll((rows) =>
        rows.map((r) => {
          // The table leads with the name; the file keeps the SKU first.
          const [name, sku] = r.cells[1].innerText.split("\n");
          return [
            sku,
            ...[3, 6, 7, 2].map((i) => r.cells[i].innerText.trim()),
            name,
          ];
        }),
      );
    const download = async () => {
      const event = p.waitForEvent("download");
      await p.getByRole("button", { name: /CSV/ }).click();
      return Papa.parse(
        readFileSync(await (await event).path(), "utf8"),
      ).data.slice(1);
    };
    assert.deepEqual(await download(), expected);
    await snap("inventory");
    await p.goBack();
    await p.locator(".simulation").waitFor();
    if (!(await p.locator("nav").getByText("التقارير").isVisible()))
      await p.locator(".moreNav").click();
    await click("التقارير");
    await click("حفظ المنظور");
    assert.deepEqual(
      (await download()).map((r) => r[0]),
      await p.locator(".link .productName small").allTextContents(),
    );
    await p.setViewportSize({ width: 390, height: 844 });
    for (const [i, name] of [
      "العملاء",
      "المخزون",
      "التحليل",
      "التقارير",
      "المنتجات",
    ].entries()) {
      if (!(await p.locator("nav").getByText(name).isVisible()))
        await p.locator(".moreNav").click();
      await p.locator("nav").getByText(name).click();
      await snap("phone-" + i);
    }
    await p.locator(".link").first().click();
    await p.locator("input").first().fill("170");
    await snap("phone-detail");
    await p.locator("input").first().fill("170");
    await click("English");
    assert.equal(await p.locator("input").first().inputValue(), "170");
    await click("العربية");
    await click("قائمة إعادة الطلب");
    assert.ok((await download()).length > 0);
    await p.locator("nav").getByText("استيراد").click();
    p.once("dialog", (d) => d.accept());
    await click("حذف البيانات المحلية");
    await p.locator(".badge").waitFor({ state: "hidden" });
    await p.reload();
    await click("تحميل العينة");
    await click("تأكيد الاستيراد");
    await p.locator(".stats").waitFor();
    await (
      await import("./round2.mjs")
    ).round2({ p, click, snap, file, download, url, metrics });
    await (await import("./round3.mjs")).round3({ p, url });
    await (await import("./round4.mjs")).round4(browser, url);
    await (await import("./round5.mjs")).round5(browser, url);
    await (await import("./round6.mjs")).round6(browser, url);
    await (await import("./round7.mjs")).round7(browser, url);
    await (await import("./round8.mjs")).round8(browser, url);
    await (await import("./round9.mjs")).round9(browser, url);
    assert.deepEqual(errors, []);
    console.log(metrics);
    writeFileSync(resolve("qa/metrics.json"), JSON.stringify(metrics, null, 2));
  }
} finally {
  await browser?.close();
  await server.close();
}
