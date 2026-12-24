import { preview } from "vite";
import { chromium } from "playwright";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 5720, strictPort: true },
});
const base = "http://127.0.0.1:5720/";
const fallback = resolve(
  process.env.LOCALAPPDATA || ".",
  "ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe",
);
let browser;
try {
  browser = await chromium.launch(
    existsSync(fallback) ? { executablePath: fallback } : {},
  );
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const puts = [];
  await ctx.route("**/api/workspace", (route) => {
    const req = route.request();
    if (req.method() === "PUT") puts.push(req.postDataJSON());
    return route.fulfill({
      status: req.method() === "PUT" ? 503 : 200,
      json: { version: null },
    });
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  const button = (name) => p.getByRole("button", { name, exact: true });
  const reveal = async (tab) => {
    await tab.locator(".btReveal").waitFor();
    assert.equal(await tab.locator(".btFigures").count(), 0);
    await tab.locator(".btReveal").tap();
    await tab.locator(".btFigures").waitFor();
    return tab.locator(".btFigures strong").allTextContents();
  };
  const market = p.locator(".controls select").first();
  await p.goto(base + "overview");
  await p.locator(".stats").waitFor();
  await p.locator(".lang").click();
  await p.goto(base + "impact?cut=2026-11-25&days=14");
  await market.selectOption("1");
  await p.waitForURL(/market=1/);
  const fresh = await ctx.newPage();
  await fresh.goto(p.url());
  assert.deepEqual(await reveal(fresh), ["34", "36", "-2"]);
  await p.goBack();
  assert.deepEqual(await reveal(p), ["24", "19", "+5"]);
  const save = async (days) => {
    await p.locator(".btFilters select").selectOption(String(days));
    await reveal(p);
    await button("Save locally").click();
    await p.getByText("Saved on device").waitFor();
  };
  for (const days of [30, 14, 7]) await save(days);
  await button("History").click();
  const entries = p.locator(".btEntry");
  await entries.nth(2).waitFor();
  const choose = p.locator(".btShelf select");
  await choose.first().selectOption({ index: 1 });
  await choose.last().selectOption({ index: 2 });
  const means = p.locator(".btMeans strong");
  assert.deepEqual(await means.allTextContents(), ["2.8 units", "2.6 units"]);
  await entries.first().getByText("Copy").click();
  await entries.nth(3).waitFor();
  assert.deepEqual(await means.allTextContents(), ["2.8 units", "2.6 units"]);
  await p.goto(base + "impact?cut=2026-11-24&days=14");
  await reveal(p);
  await button("Save locally").click();
  await p.getByText("Saved on device").waitFor();
  await button("History").click();
  await entries.nth(4).waitFor();
  assert.equal(await means.count(), 0);
  await choose.first().selectOption({ index: 1 });
  assert.ok(await choose.last().locator("option").first().isDisabled());
  await p.goto(base + "import");
  await p
    .locator("input[type=file]")
    .setInputFiles(resolve("public/sample.csv"));
  await button("Confirm import").click();
  await p.locator(".stats").waitFor();
  await p.locator(".controls select").last().selectOption("14");
  await p.locator("[data-page=stock]").click();
  await p
    .locator(".stockMobile article")
    .filter({ hasText: "AUR-101" })
    .locator(".backtestItem")
    .tap();
  assert.deepEqual(await reveal(p), ["24", "19", "+5"]);
  assert.doesNotMatch(p.url(), /AUR|Riyadh|item=/);
  await fresh.goto(p.url());
  await fresh
    .getByText("Choose a store to confirm the local data source.")
    .waitFor();
  assert.equal(await fresh.locator(".btFocus").count(), 0);
  assert.equal(puts.length, 0);
  p.on("dialog", (d) => {
    throw Error("Native dialog: " + d.message());
  });
  await p.locator("#launch").click();
  await button("Save now").click();
  await button("Yes, save").click();
  const note = await p.locator("dialog:has(#pick-report)").innerText();
  assert.match(note, /Riyadh.*2026-11-12.*2026-11-25/);
  const sent = p.waitForRequest((r) => r.method() === "PUT");
  await button("Save both reports").click();
  const { state } = (await sent).postDataJSON();
  assert.equal(state.sales.units, 1372);
  assert.equal(state.filters.days, 14);
  assert.doesNotMatch(JSON.stringify(state), /Riyadh|2026-|AUR-101/);
  console.log(
    "PASS store deep link and Back, freeze, 30/14/7 comparison after copy, incompatible cut, imported privacy and 1372 units",
  );
} finally {
  await browser?.close();
  await server.close();
}
