// Isolated Chromium contexts. Local production assets only, no listening server.
import { chromium } from "playwright";
import { existsSync, readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import assert from "node:assert/strict";
const evidence = process.argv[2],
  base = "http://127.0.0.1:5720/";
const dist = resolve("dist") + sep;
const fallback = resolve(
  process.env.LOCALAPPDATA || ".",
  "ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe",
);
const browser = await chromium.launch(
  existsSync(fallback) ? { executablePath: fallback } : {},
);
const root = '[data-testid="returns-insights-results"]';
function fixture(size = 30000) {
  const lines = [readFileSync("public/sample.csv", "utf8").split(/\r?\n/)[0]];
  const add = (sku, day, qty, ret, status = "paid", dubai = false) => {
    const date = new Date(Date.UTC(2026, 10, 29 - day))
      .toISOString()
      .slice(0, 10);
    lines.push(
      [
        dubai ? "Dubai" : "Riyadh",
        dubai ? "AED" : "SAR",
        "Asia/Riyadh",
        "O" + lines.length,
        1,
        date,
        sku,
        qty,
        20,
        10,
        0,
        ret,
        status,
        "private-synthetic",
        9,
        4,
        2,
        "Custom " + sku,
        "Tech",
        "Gray",
        "Local",
      ].join(","),
    );
  };
  add("ITEM", 0, 4, 4);
  add("ITEM", 6, 4, 0);
  add("ITEM", 7, 8, 2);
  add("ITEM", 0, 500, 500, "cancelled");
  add("ITEM", 1, 6, 1, "paid", true);
  while (lines.length <= size) add("OTHER", lines.length % 14, 4, 0);
  return {
    name: "private-synthetic.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(lines.join("\n")),
  };
}
async function run(width, lang) {
  const ctx = await browser.newContext({
    viewport: { width, height: width > 700 ? 960 : 844 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const seen = [],
    errors = [];
  let block = false;
  await ctx.route("**/*", (r) => {
    const req = r.request(),
      url = new URL(req.url());
    if (
      url.origin !== new URL(base).origin ||
      req.method() !== "GET" ||
      url.href.includes("private-synthetic")
    ) {
      errors.push("unexpected network");
      return r.abort();
    }
    if (url.pathname === "/api/workspace")
      return r.fulfill({ json: { version: null } });
    const name = req.isNavigationRequest()
      ? "index.html"
      : url.pathname.slice(1);
    if (block && /^assets\/ReturnsInsights-.*js$/.test(name)) return r.abort();
    const file = resolve(dist, name);
    if (!file.startsWith(dist) || !existsSync(file)) return r.abort();
    seen.push(name);
    return r.fulfill({ path: file });
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(13000);
  p.on("pageerror", (e) => errors.push(e.message));
  await ctx.addInitScript((l) => localStorage.setItem("sp1lang", l), lang);
  const el = (s) => p.locator(s).first(),
    visit = async (route, s) => {
      await p.goto(base + route);
      await el(s).waitFor();
    };
  const fit = async () => {
    await p.evaluate(() => document.fonts.ready);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      lang + width + p.url(),
    );
  };
  const shot = async (tag) => {
    await fit();
    if (evidence)
      await p.screenshot({
        path: resolve(evidence, tag + "-" + lang + "-" + width + ".png"),
      });
  };
  const link = el("[data-testid=open-returns]"),
    ready = () => el(root + " input[type=checkbox]:enabled").waitFor();
  const checked = () => el(root + " input:checked:enabled").waitFor();
  const check = el(root + " tbody input"),
    filter = el(".crTools select"),
    sort = p.locator(".crTools select").nth(1),
    period = p.locator(".controls select").nth(1);
  try {
    await visit("", ".stats strong");
    assert.ok(
      !seen.some((n) => /(ReportTools|ReturnsInsights|SlowStockView)-/.test(n)),
    );
    if (!(await el("[data-page=reports]").isVisible()))
      await el(".moreNav").tap();
    await el("[data-page=reports]").tap();
    await el(".reportRows .views").waitFor();
    await el(".reportRows td").waitFor();
    await p.evaluate(() =>
      document.querySelector(".reportRows table").scrollIntoView(),
    );
    await shot("report");
    if (width < 600)
      assert.ok(
        await el(".reportRows .scroll").evaluate(
          (n) => n.scrollWidth <= n.clientWidth + 1 && n.getBoundingClientRect().left >= 36,
        ),
      );
    await el(".reportRows button[data-ref]").press("Enter");
    await el(".marginLab").waitFor();
    await p.goBack();
    await link.waitFor();
    await link.press("Enter");
    await ready();
    assert.equal(new URL(p.url()).pathname, "/returns-insights");
    await shot("returns");
    await p.evaluate(() => document.querySelector(".crList").scrollIntoView());
    await shot("rows");
    await check.press("Space");
    await checked();
    await p.reload();
    await ready();
    assert.ok(await check.isChecked());
    await p.goBack();
    await link.waitFor();
    assert.ok(p.url().endsWith("/reports"));
    await p.goForward();
    await ready();
    assert.ok(await check.isChecked());
    await filter.selectOption("watch");
    assert.equal(await p.locator(root + " tbody tr").count(), 1);
    await check.tap();
    await el(".crEmpty").waitFor();
    await el(".crTools button").tap();
    await checked();
    await el(".controls select").selectOption("1");
    await p.waitForFunction(() =>
      document.querySelector(".crSummary")?.textContent.includes("AED"),
    );
    await ready();
    assert.ok(!(await check.isChecked()));
    await el(".controls select").selectOption("0");
    await checked();
    await period.selectOption("90");
    await el(".crWarning").waitFor();
    assert.ok(
      await p
        .locator(".crList td:nth-child(4)")
        .evaluateAll((nodes) => nodes.every((n) => n.innerText === "—")),
    );
    await period.selectOption("7");
    await sort.selectOption("rate");
    await filter.selectOption("returned");
    await fit();
    await visit("slow-stock", "[data-testid=slow-stock-results]");
    await el(".ssList input[type=checkbox]:enabled").waitFor();
    assert.equal(await p.locator(".ssList input:checked").count(), 0);
    await visit("returns", ".rt");
    const stress =
      (width === 390 && lang === "ar") || (width === 1440 && lang === "en");
    if (stress) {
      const second = await ctx.newPage();
      await second.goto(base + "returns-insights");
      await second.locator(root + " input:checked:enabled").waitFor();
      await visit("returns-insights", root);
      await checked();
      await check.tap();
      await ready();
      await second.locator(root + " input:checked").click();
      await second.locator(root + " [role=alert]").waitFor();
      await second.close();
      const upload = async (n) => {
        await visit("import", ".file");
        await el("input[type=file]").setInputFiles(fixture(n));
        await el("main button.primary").click();
        await el(".stats strong").waitFor();
        const prior = seen.length;
        await visit("returns-insights", root);
        await ready();
        assert.ok(!seen.slice(prior).includes("sample.csv"));
        await period.selectOption("7");
        await el(".crTools input").fill("ITEM");
        assert.equal(await p.locator(".crList tbody tr").count(), 1);
        assert.equal(
          await el(".crList td:nth-child(4)").innerText(),
          "+25.00",
        );
        assert.equal(await el(".crList td:nth-child(5)").innerText(), "80");
        assert.ok(!(await check.isChecked()));
      };
      const now = Date.now();
      await upload(30000);
      console.log(
        lang,
        width,
        "30k import to filtered result ms",
        Date.now() - now,
      );
      await check.tap();
      await checked();
      await filter.selectOption("watch");
      const event = p.waitForEvent("download");
      await el(".crTools button.primary").click();
      const file = await event;
      const csv = readFileSync(await file.path(), "utf8");
      assert.match(csv, /Riyadh,SAR,ITEM/);
      assert.match(csv, /,4,8,50,80,/);
      assert.doesNotMatch(csv, /private-synthetic|OTHER|Dubai/);
      await upload(100);
      await shot("fixture");
      block = true;
      await visit("returns-insights", "section[role=alert]");
      block = false;
      await el("section[role=alert] button").click();
      await ready();
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS",
      lang,
      width,
      "reports, details, history, watchlist, periods, stock and supplier returns",
      stress ? "conflict, CSV, source isolation, retry" : "",
    );
  } catch (e) {
    console.log(errors, p.url(), (await el("main").innerText()).slice(0, 600));
    throw e;
  } finally {
    await ctx.close();
  }
}
try {
  for (const w of [390, 1440, 360, 768])
    for (const lang of ["ar", "en"]) await run(w, lang);
} finally {
  await browser.close();
}
