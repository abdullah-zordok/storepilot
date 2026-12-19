// Run after build. Optional argument: evidence directory containing before/ (previous dist).
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { gzipSync, brotliCompressSync } from "node:zlib";
const evidence = process.argv[2],
  base = "http://127.0.0.1:5720/";
const fallback = resolve(
  process.env.LOCALAPPDATA || ".",
  "ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe",
);
const browser = await chromium.launch(
  existsSync(fallback) ? { executablePath: fallback } : {},
);
const root = "[data-testid=slow-stock-results]";
const headers = readFileSync("public/sample.csv", "utf8").split(/\r?\n/)[0];
function fixture(n = 30000, changed = false) {
  const lines = [headers];
  function add(sku, day, qty, cost, ret = 0, status = "paid", second = false) {
    const date = new Date(Date.UTC(2026, 10, 29 - day))
      .toISOString()
      .slice(0, 10);
    lines.push(
      [
        second ? "Dubai" : "Riyadh",
        second ? "AED" : "SAR",
        "Asia/Riyadh",
        "O" + lines.length,
        1,
        date,
        sku,
        3,
        120,
        cost,
        0,
        ret,
        status,
        "local-only-test",
        qty,
        4,
        3,
        sku === "LAMP"
          ? "Desk light"
          : sku === "CASE"
            ? "Leather case"
            : "USB cable",
        "Tech",
        "Graphite",
        "Local",
      ].join(","),
    );
  }
  add("LAMP", 45, changed ? 11 : 10, 25);
  add("LAMP", 0, changed ? 11 : 10, 25, 3);
  add("LAMP", 1, changed ? 11 : 10, 25, 0, "cancelled");
  add("CASE", 15, 6, 30);
  add("CABLE", 3, 7, "", 3);
  add("LAMP", 1, 5, 40, 0, "paid", true);
  for (let i = 0; lines.length <= n; i++) add("USB", i % 60, 20, 9, 1);
  return {
    name: "local-only-test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(lines.join("\n")),
  };
}
async function run(width, lang, prior = false) {
  const dist = resolve(prior ? resolve(evidence, "before") : "dist") + sep;
  const ctx = await browser.newContext({
    viewport: { width, height: width > 700 ? 1000 : 844 },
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
      req.method() !== "GET" ||
      url.origin !== new URL(base).origin ||
      url.href.includes("local-only-test")
    ) {
      errors.push(req.method() + " request blocked");
      return r.abort();
    }
    if (url.pathname === "/api/workspace")
      return r.fulfill({ json: { version: null } });
    const name = req.isNavigationRequest()
      ? "index.html"
      : url.pathname.slice(1);
    if (
      block &&
      name.startsWith("assets/SlowStockView-") &&
      name.endsWith(".js")
    )
      return r.abort();
    const file = resolve(dist, name);
    if (!file.startsWith(dist) || !existsSync(file)) return r.abort();
    seen.push(name);
    return r.fulfill({ path: file });
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript((l) => localStorage.setItem("sp1lang", l), lang);
  const el = (s) => p.locator(s).first(),
    visit = async (route, s) => {
      await p.goto(base + route);
      await el(s).waitFor();
    };
  async function fit() {
    await p.evaluate(() => document.fonts.ready);
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
      [lang, width, p.url()].join(" "),
    );
  }
  const shot = async (tag) => {
    await fit();
    if (evidence)
      await p.screenshot({
        path: resolve(evidence, tag + "-" + lang + "-" + width + ".png"),
        fullPage: true,
      });
  };
  const ready = async () => {
    await el(root).waitFor();
    await el(root + " tbody input:enabled").waitFor();
  };
  try {
    await visit("overview", ".stats strong");
    await fit();
    assert.equal(
      (await el(".stats strong").textContent()).trim(),
      "274,930 SAR",
    );
    assert.ok(
      !seen.some((n) =>
        /(SlowStockView|supply-|bookStore-|UnitSimulation-)/.test(n),
      ),
      seen.join(","),
    );
    if (width === 1440 && lang === "en") {
      const sources = seen
        .filter((n) => /\.(js|css|html)$/.test(n))
        .map((n) => {
          const b = readFileSync(resolve(dist, n));
          return {
            name: n,
            bytes: b.length,
            gzip: gzipSync(b).length,
            br: brotliCompressSync(b).length,
          };
        });
      console.log(prior ? "baseline" : "final", sources);
      if (evidence)
        writeFileSync(
          resolve(evidence, prior ? "baseline.json" : "final.json"),
          JSON.stringify(sources, null, 2),
        );
    }
    if (prior) return;
    await el("[data-page=stock]").tap();
    await el(".subnav button").waitFor();
    const link = p
      .locator(".subnav button")
      .filter({ hasText: /المخزون الراكد|Slow stock/ });
    await link.press("Enter");
    await ready();
    assert.equal(new URL(p.url()).pathname, "/slow-stock");
    assert.equal(await p.locator("[data-status=slow]").count(), 0);
    await shot("sample");
    await el(".ssTools input").fill(
      lang === "ar" ? "ستوديو" : "Studio headphones",
    );
    assert.match(await el(root + " tbody").innerText(), /AUR-101/);
    await el(".ssTools input").fill("");
    await el("[data-testid=slow-window]").selectOption("14");
    const check = el(root + " tbody input");
    await check.press("Space");
    await el(root + " tbody input:checked:enabled").waitFor();
    await p.reload();
    await ready();
    assert.ok(await check.isChecked());
    await p.goBack();
    await el(".subnav").waitFor();
    assert.ok(p.url().endsWith("/stock"));
    await p.goForward();
    await ready();
    assert.ok(await check.isChecked());
    assert.equal(await el("[data-testid=slow-window]").inputValue(), "14");
    await el(".controls select").selectOption("1");
    await el(".controls select option:checked").waitFor({ state: "attached" });
    await p.waitForFunction(() =>
      document.querySelector(".ssNumbers")?.textContent.includes("AED"),
    );
    await ready();
    assert.ok(!(await check.isChecked()));
    await el(".controls select").selectOption("0");
    await el(root + " tbody input:checked:enabled").waitFor();
    await el(".ssTools button:nth-of-type(2)").tap();
    await el(root + " tbody input:not(:checked):enabled").waitFor();
    await el(".ssTools button").tap();
    await el(root + " tbody input:checked:enabled").waitFor();
    await visit("catalog", ".catalog");
    await link.tap();
    await ready();
    await el("[data-filter=slow]").tap();
    await el(".ssEmpty").waitFor();
    await fit();
    await el(".ssEmpty button").tap();
    await ready();
    await el("[data-testid=slow-window]").selectOption("90");
    await el(".ssHead p").waitFor();
    await fit();
    console.log(
      lang,
      width,
      "PASS sample, keyboard/touch, reload, Back, stores, undo, catalog, gap",
    );

    const upload = async (file) => {
      await visit("import", "input[type=file] + :is(svg,span), .file");
      await el("input[type=file]").setInputFiles(file);
      await el("main button.primary").tap();
      await el(".stats strong").waitFor();
      await visit("slow-stock", root);
      await ready();
    };
    const stress =
      (width === 360 && lang === "ar") || (width === 1440 && lang === "en");
    const tic = Date.now();
    await upload(fixture(stress ? 30000 : 100));
    const elapsed = Date.now() - tic;
    assert.equal(await p.locator(root + " tbody input:checked").count(), 0);
    assert.equal(await p.locator("[data-status=slow]").count(), 1);
    assert.equal(await p.locator("[data-status=short]").count(), 1);
    assert.match(await el(".ssNumbers").innerText(), /250/);
    await el("[data-testid=slow-window]").selectOption("7");
    assert.equal(await p.locator("[data-status=slow]").count(), 2);
    await el(".ssTools select").selectOption("value");
    await el("[data-filter=slow]").tap();
    assert.match(await el("tbody tr").innerText(), /LAMP/);
    await check.tap();
    await el(root + " tbody input:checked:enabled").waitFor();
    await el("[data-filter=all]").tap();
    await el(".ssTools input").fill("CASE");
    assert.equal(await p.locator(root + " tbody tr").count(), 1);
    const event = p.waitForEvent("download");
    await el(".ssTools .primary").tap();
    const download = await event;
    const exported = readFileSync(await download.path(), "utf8");
    assert.match(exported, /Riyadh,SAR,2026-11-23,2026-11-29,LAMP/);
    assert.doesNotMatch(exported, /local-only-test|CASE/);
    await el(".ssTools input").fill("");
    await p.keyboard.press("Tab");
    await p.mouse.move(1, 1);
    await p.evaluate(() => scrollTo(0, 0));
    await p.waitForFunction(
      () => !document.querySelector(".ssTools input").matches(":focus"),
    );
    await shot("analysis");
    if (stress) {
      const other = await ctx.newPage();
      await other.goto(base + "slow-stock");
      await other.locator(root + " tbody input:checked:enabled").waitFor();
      await el(".ssTools button:nth-of-type(2)").click();
      await el(root + " tbody input:enabled").waitFor();
      await other.locator(root + " tbody input:checked").click();
      await other.locator(root + " [role=alert]").waitFor();
      await other.close();
      await check.tap();
      await el(root + " tbody input:checked:enabled").waitFor();
      await upload(fixture(100, true));
      assert.equal(await p.locator(root + " tbody input:checked").count(), 0);
      await visit("count", ".countHeading select:enabled");
      const lamp = await p
        .locator(".countHeading option")
        .filter({ hasText: "LAMP" })
        .getAttribute("value");
      await el(".countHeading select").selectOption(lamp);
      await el(".countForm input").fill("4");
      await el(".countForm select").selectOption({ index: 1 });
      await el(".countForm button.primary").tap();
      await el(".countReview button.primary").tap();
      await el(".countSuccess").waitFor();
      await link.tap();
      await ready();
      assert.match(await el(".ssNumbers").innerText(), /100/);
      await p.reload();
      await ready();
      assert.match(await el(".ssNumbers").innerText(), /100/);
      block = true;
      await visit("slow-stock", "section[role=alert]");
      block = false;
      await el("section[role=alert] button").tap();
      await ready();
      await visit("products", "button[data-ref]");
      await el("button[data-ref]").click();
      await el(".marginLab").waitFor();
      await p.goBack();
      await el("button[data-ref]").waitFor();
    }
    assert.deepEqual(errors, []);
    console.log(
      lang,
      width,
      "PASS",
      stress
        ? "30000 lines, conflict, new file, count adjustment, chunk failure, retry and simulation"
        : "100 lines",
      "import through direct route",
      elapsed,
      "ms, filter/sort/export, GET only",
    );
  } catch (err) {
    console.log(
      p.url(),
      errors,
      (
        await p
          .locator("main")
          .innerText()
          .catch(() => "")
      ).slice(0, 600),
    );
    throw err;
  } finally {
    await ctx.close();
  }
}
try {
  if (evidence && existsSync(resolve(evidence, "before/index.html")))
    await run(1440, "en", true);
  for (const width of [360, 1440, 390, 768])
    for (const lang of ["ar", "en"]) await run(width, lang);
} finally {
  await browser.close();
}
