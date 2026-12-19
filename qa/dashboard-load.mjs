// Run after npm run build. Only browser-intercepted local files, no listening server.
import { chromium } from "playwright";
import { existsSync } from "node:fs";
import { resolve, sep } from "node:path";
import assert from "node:assert/strict";

const base = "http://127.0.0.1:5720/";
const dist = resolve("dist") + sep;
const fallback = resolve(
  process.env.LOCALAPPDATA || ".",
  "ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe",
);
const browser = await chromium.launch(
  existsSync(fallback) ? { executablePath: fallback } : {},
);
try {
  for (const [width, lang] of [
    [390, "ar"],
    [1440, "en"],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width, height: width === 390 ? 844 : 960 },
      hasTouch: true,
      reducedMotion: "reduce",
    });
    const seen = [],
      errors = [];
    let blockImport = false;
    await ctx.route("**/*", (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (url.origin !== new URL(base).origin || req.method() !== "GET") {
        errors.push("Unexpected network request");
        return route.abort();
      }
      const name = url.pathname.slice(1);
      seen.push(name);
      if (name === "api/workspace")
        return route.fulfill({ json: { version: null } });
      if (blockImport && name.startsWith("assets/ImportDetails-"))
        return route.abort();
      const file = resolve(
        dist,
        req.isNavigationRequest() ? "index.html" : name,
      );
      if (!file.startsWith(dist) || !existsSync(file)) return route.abort();
      return route.fulfill({ path: file });
    });
    const p = await ctx.newPage();
    p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript((l) => localStorage.setItem("sp1lang", l), lang);
    const visit = async (route, selector) => {
      await p.goto(base + route);
      await p.locator(selector).first().waitFor();
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        route,
      );
    };
    await visit("overview", ".stats strong");
    const totals = await p.locator(".stats strong").allTextContents();
    assert.equal(totals[0].trim(), "274,930 SAR");
    assert.ok(
      !seen.some((s) =>
        /^assets\/(ImportDetails|BasketAnalysis|PriorityBoard|ReturnSpeed|StockCount|SupplierReturns|Purchasing|HistoricalView|Catalog)-/.test(
          s,
        ),
      ),
    );
    await p.locator(".stats button").first().press("Enter");
    const dialog = p.locator("main dialog[open]");
    await dialog.waitFor();
    const rows = dialog.locator("tbody tr");
    assert.equal(await rows.count(), 60);
    await dialog.locator(".scroll + button").tap();
    assert.equal(await rows.count(), 160);
    await p.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await p.waitForFunction(
      () => document.querySelectorAll("main dialog tbody tr").length > 160,
    );
    await p.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await p.waitForFunction(
      () => document.querySelectorAll("main dialog tbody tr").length === 160,
    );
    await p.keyboard.press("Escape");
    blockImport = true;
    await visit("import", "section[role=alert]");
    assert.ok(await p.locator(".file").isVisible());
    await p.goBack();
    await p.locator(".stats").waitFor();
    assert.deepEqual(
      await p.locator(".stats strong").allTextContents(),
      totals,
    );
    await p.goForward();
    await p.locator("section[role=alert]").waitFor();
    blockImport = false;
    await p.locator("section[role=alert] button").click();
    await p.locator("main .danger").waitFor();
    await p
      .locator("input[type=file]")
      .setInputFiles(resolve("public/errors.csv"));
    await p.locator("main table").nth(1).waitFor();
    await p
      .locator("input[type=file]")
      .setInputFiles(resolve("public/sample.csv"));
    await p.locator("main button.primary").waitFor();
    await p.locator('[data-page="overview"]').tap();
    await p.locator(".stats").waitFor();
    assert.deepEqual(
      await p.locator(".stats strong").allTextContents(),
      totals,
    );
    await p.goBack();
    await p.locator("main .danger").waitFor();
    assert.equal(await p.locator("main button.primary").count(), 0);
    for (const [route, selector] of Object.entries({
      customers: ".speed",
      catalog: ".catalog",
      pairs: ".basket",
      priorities: ".prior",
      count: ".countSheet",
      returns: ".rt",
      orders: ".receiptLedger",
      timeline: ".timeline",
      draft: ".draft",
      impact: ".btReveal",
      coverage: ".btCoverage",
      reports: ".productTable table",
    }))
      await visit(route, selector);
    const event = p.waitForEvent("download");
    await p.locator(".productTable .tools .primary").click();
    assert.equal(await (await event).failure(), null);
    assert.deepEqual(errors, []);
    console.log(
      lang,
      width,
      "PASS dashboard, paging/print, failed import chunk, Back, retry, cancelled preview, direct routes, report download",
    );
    await ctx.close();
  }
} finally {
  await browser.close();
}
