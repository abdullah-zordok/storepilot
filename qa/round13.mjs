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
    await p.screenshot({ path: resolve("qa/round13/" + name + ".png") });
  }

  async function home(p) {
    await click(p, "أعلى المبيعات بهامش ضعيف");
    await p.locator(".link").first().click();
    await p.locator(".simulate").waitFor();
  }
  if (stage === "before") {
    const p = await fresh(1440);
    await home(p);
    await p.locator(".simulate input").nth(1).fill("300");
    await shot(p, "before", 1440);
    console.log(
      await p.locator(".simulate").innerText(),
      await p.locator(".simulation").innerText(),
    );
    await p.locator(".controls select").last().selectOption("90");
    console.log(
      "price after changing period",
      await p.locator(".simulate input").nth(1).inputValue(),
    );
    await p.context().close();
  }
  if (stage !== "before") {
    const p = await fresh(360);
    await home(p);
    const price = p.locator(".mlPrice"),
      cost = p.locator(".mlCost"),
      goal = p.locator(".mlTarget"),
      min = p.locator(".mlMin"),
      apply = p.locator(".mlApply"),
      reset = p.locator(".mlReset");
    const historical = await p
      .locator(".simulation [data-case=history]")
      .allInnerTexts();
    await price.fill("٣٠٠");
    await goal.fill("٢٥٫٠٠");
    assert.equal(await min.innerText(), "305.79");
    assert.equal(await price.inputValue(), "٣٠٠");
    await click(p, "English");
    await apply.tap();
    assert.equal(await price.inputValue(), "305.79");
    await apply.tap();
    assert.equal(await price.inputValue(), "٣٠٠");
    await apply.tap();
    await cost.fill("٠");
    assert.equal(await price.inputValue(), "٣٠٠");
    await goal.fill("١٠٠٪");
    assert.equal(await min.innerText(), "0.64");
    await cost.fill("0.01");
    assert.equal(await min.count(), 0);
    await cost.fill("1.234");
    assert.equal(await min.count(), 0);
    await cost.fill("");
    for (const bad of ["-1", "١٠١", "25.001", "1e2", "100"]) {
      await goal.fill(bad);
      assert.equal(await min.count(), 0);
      assert.equal(await apply.count(), 0);
    }
    await goal.fill("٢٥٫٥");
    await click(p, "العربية");
    await p.locator(".marginLab").evaluate((e) => e.scrollIntoView());
    await shot(p, stage === "edge" ? "edge" : "after", 360);
    await apply.press("Enter");
    await p.locator(".controls select").last().selectOption("90");
    assert.equal(await goal.inputValue(), "");
    assert.equal(await price.inputValue(), "");
    await p.locator(".controls select").last().selectOption("30");
    await goal.fill("25");
    await apply.tap();
    await reset.tap();
    assert.deepEqual(
      await p.locator(".simulation [data-case=history]").allInnerTexts(),
      historical,
    );
    assert.equal(await min.count(), 0);
    await goal.fill("30");
    await p.goBack();
    await p.locator(".link").first().click();
    assert.equal(await goal.inputValue(), "");
    await goal.fill("30");
    await p.reload();
    await goal.waitFor();
    assert.equal(await goal.inputValue(), "");
    console.log(
      "360 Arabic decimals, invalid targets, zero cost, explicit apply/undo, context and navigation passed",
    );
    await p.context().close();
  }
  if (stage === "final") {
    const p = await fresh(1440);
    await home(p);
    const goal = p.locator(".mlTarget"),
      price = p.locator(".mlPrice"),
      cost = p.locator(".mlCost"),
      min = p.locator(".mlMin");
    await price.fill("300");
    await goal.fill("25");
    assert.equal(await p.locator(".mlShortfall").innerText(), "1.48 SAR");
    await price.fill("305.78");
    assert.match(await p.locator(".mlDelta").innerText(), /دون الهدف/);
    assert.equal(
      await p.locator("[data-case=manual]").last().innerText(),
      "25%",
    );
    await price.fill("300");
    for (const lang of ["ar", "en"]) {
      if (lang === "en") await click(p, "English");
      for (const [w, label] of [
        [1440, "desktop"],
        [768, "tablet"],
        [390, "mobile"],
        [360, "narrow"],
      ]) {
        await p.setViewportSize({ width: w, height: w === 1440 ? 960 : 875 });
        await p
          .locator(".marginLab")
          .evaluate((e) => e.scrollIntoView({ block: "start" }));
        await shot(p, (lang === "ar" ? "ar-" : "") + label, w);
        assert.ok(
          await p.evaluate(
            () =>
              document.documentElement.scrollWidth <= innerWidth &&
              [
                ...document.querySelectorAll(
                  ".marginLab,.mlHead,.mlFields,.mlQuote,.mlAssumptions,.mlImpact,.barRow,.simulation,.simulation td",
                ),
              ].every((n) => n.scrollWidth <= n.clientWidth + 1),
          ),
          lang + w,
        );
        assert.ok(
          await p.locator(".mlHead").evaluate((n) => n.clientHeight <= 58),
          lang + w,
        );
        const bars = await p
          .locator(".barRow>div")
          .evaluateAll((nodes) => nodes.map((n) => n.clientWidth));
        assert.equal(bars[0], bars[1]);
        assert.ok(
          await p
            .locator(".barRow small")
            .evaluateAll((nodes) =>
              nodes.every(
                (n) =>
                  n.scrollWidth <= n.clientWidth + 1 && n.clientHeight < 30,
              ),
            ),
        );
        assert.equal(
          await p
            .locator(".simulation tbody tr")
            .nth(1)
            .evaluate((n) => getComputedStyle(n).backgroundColor),
          "rgb(255, 255, 255)",
        );
      }
    }
    await p.setViewportSize({ width: 1440, height: 960 });
    await p.locator(".mlApply").press("Enter");
    assert.equal(await price.inputValue(), "305.79");
    await goal.fill("20");
    assert.equal(await price.inputValue(), "300");
    await p.locator(".controls select").first().selectOption("1");
    assert.equal(await min.count(), 0);
    await p.goto(url + "/products");
    await p.locator(".link").first().click();
    await goal.fill("20");
    assert.match(await p.locator(".mlQuoteTitle").innerText(), /AED/);
    await p.context().close();
    const f = await fresh(360);
    await click(f, "استيراد");
    const csv =
      "store,currency,timezone,orderId,lineId,date,sku,qty,unitPrice,unitCost,netDiscount,returnedQty,status,customerKey,onHand,leadDays,safety\r\nRiyadh,SAR,Asia/Riyadh,X,1,2026-11-29,FREE,2,0,,0,0,paid,C,0,1,0\r\nRiyadh,SAR,Asia/Riyadh,X,2,2026-11-29,GONE,1,99,,10,1,paid,C,5,1,0";
    await f.locator("[type=file]").setInputFiles({
      name: "edge.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv),
    });
    await click(f, "تأكيد الاستيراد");
    await f.locator(".stats").waitFor();
    await click(f, "المنتجات");
    await f.locator(".link").filter({ hasText: "FREE" }).first().click();
    await f.locator(".mlTarget").fill("50");
    assert.equal(await f.locator(".mlMin").count(), 0);
    await f.locator(".mlQuote [role=alert]").waitFor();
    await f.locator(".mlCost").fill("٠");
    assert.equal(await f.locator(".mlMin").innerText(), "0.01");
    await f.locator(".mlCost").fill("٥٫٢٥");
    assert.equal(await f.locator(".mlMin").innerText(), "10.50");
    await f.locator(".mlApply").tap();
    assert.equal(
      await f.locator("[data-case=manual]").last().innerText(),
      "50%",
    );
    await f.goBack();
    await f.locator(".link").filter({ hasText: "GONE" }).first().click();
    await f.locator(".noNet").waitFor();
    assert.equal(await f.locator(".mlMin").count(), 0);
    await f.context().close();
    console.log(
      "8 layouts, SAR/AED, rounded lower margin, missing cost, zero sales and no net units passed",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
