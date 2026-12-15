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
  async function add(p, name, qty, b, d = 7) {
    await p.locator(".prAdd").tap();
    const inputs = p.locator(".prEditor input");
    await inputs.first().fill(name);
    await inputs.nth(1).fill(String(qty));
    assert.ok(
      await inputs.nth(1).evaluate(async (e) => {
        await new Promise(requestAnimationFrame);
        return e === document.activeElement;
      }),
    );
    assert.equal(await inputs.nth(1).inputValue(), String(qty));
    await inputs
      .nth(2)
      .fill(
        new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Riyadh" }).format(
          Date.now() + d * 86400000,
        ),
      );
    for (const [i, k] of ["AUR-101", b].entries()) {
      const s = p.locator(".prEditor select").nth(i);
      await s.selectOption({
        index: await s
          .locator("option")
          .evaluateAll(
            (os, k) => os.findIndex((o) => o.textContent.includes(k)),
            k,
          ),
      });
    }
    await p.locator(".prEditor .primary").click();
    await p.locator(".prEditor").waitFor({ state: "hidden" });
  }
  async function shot(p, name, width) {
    await p.setViewportSize({ width, height: width === 1440 ? 960 : 875 });
    await p.mouse.move(0, 0);
    await p.evaluate(async () => {
      await document.fonts.ready;
      document.activeElement?.blur();
    });
    await p.waitForTimeout(200);
    await p.screenshot({ path: resolve("qa/round12/" + name + ".png") });
  }

  async function setup(p) {
    await p.locator(".basketLink").click();
    await click(p, "أولويات الباقات");
    await add(p, "Studio", 18, "ORB-102", 4);
    await add(p, "Orbit", 8, "VIA-104", 7);
    await p.locator(".prSwitch").tap();
    await p.locator(".rpStart").tap();
    const q = p.locator(".rpQty");
    assert.equal(await q.inputValue(), "18");
    await q.fill("10");
    await p.locator(".rpSave").tap();
    await p.locator(".rpDone").waitFor();
    await p.locator(".rpOrders").tap();
    await click(p, "اعتماد محلي");
    await p.locator(".order input").fill("4");
    await click(p, "تسجيل الاستلام");
    await p.locator(".batchReturn").first().waitFor();
    await p.goBack();
    await p.locator(".prAudit summary").first().click();
    assert.equal(await p.getByTestId("totalGap").innerText(), "8");
  }
  if (stage === "before") {
    const p = await fresh(1440);
    await setup(p);
    await p
      .locator(".prAudit")
      .first()
      .evaluate((e) => e.scrollIntoView({ block: "end" }));
    await shot(p, "before", 1440);
    console.log(
      await p.locator(".prAudit").first().innerText(),
      await p.locator(".prGoal").allInnerTexts(),
    );
    await p.context().close();
  }
  async function csv(p) {
    const dl = p.waitForEvent("download");
    await p.locator(".shipCsv").click();
    const file = await dl;
    assert.match(file.suggestedFilename(), /simulation-only/);
    return Papa.parse(readFileSync(await file.path(), "utf8"), {
      header: true,
      skipEmptyLines: true,
    }).data;
  }
  const day = (d) =>
    new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Riyadh" }).format(
      Date.now() + d * 86400000,
    );
  async function inspect(p) {
    const lines = await csv(p);
    assert.equal(lines.length, 4);
    assert.ok(
      lines.every(
        (r) =>
          r.mode === "SIMULATION_ONLY" &&
          r.currency === "SAR" &&
          r.remaining === "6" &&
          r.received === "4" &&
          r.originalETA === day(4) &&
          r.simulatedETA === day(5),
      ),
    );
    assert.deepEqual(
      lines
        .filter((r) => r.sku === "AUR-101")
        .map((r) => [
          r.inboundBefore,
          r.inboundAfter,
          r.targetGapBefore,
          r.targetGapAfter,
        ]),
      [
        ["6", "0", "0", "6"],
        ["0", "6", "8", "2"],
      ],
    );
  }
  if (stage !== "before") {
    const p = await fresh(360);
    await setup(p);
    const open = p.locator(".shipOpen"),
      input = p.locator(".shipDate input"),
      omit = p.locator(".shipOmit input");
    await open.tap();
    await inspect(p);
    for (const v of ["", day(3), day(4)]) {
      await input.fill(v);
      assert.equal(await p.locator(".shipCsv").count(), 0);
      await p.locator(".ship [role=alert]").waitFor();
    }
    await click(p, "English");
    await p.locator(".ship").evaluate((e) => e.scrollIntoView());
    await shot(p, stage === "edge" ? "edge" : "after", 360);
    await omit.check();
    assert.ok(await input.isDisabled());
    assert.ok(
      (await csv(p)).every(
        (r) => r.scenario === "excluded" && r.inboundAfter === "0",
      ),
    );
    await p.locator(".shipLimit").tap();
    assert.equal(await input.inputValue(), day(8));
    assert.ok((await csv(p)).every((r) => r.inboundAfter === "0"));
    await p.locator(".shipDay").tap();
    await inspect(p);
    await click(p, "العربية");
    await p.locator(".shipBack").tap();
    assert.equal(await p.getByTestId("totalGap").innerText(), "8");
    await open.press("Enter");
    await omit.check();
    await p.reload();
    await p.locator(".prSwitch").tap();
    await p.locator(".rpStart").tap();
    assert.equal(await p.locator(".rpQty").inputValue(), "8");
    await p.locator(".rpCancel").tap();
    await p.locator(".prSwitch").tap();
    await p.locator(".prAudit summary").first().tap();
    await p.locator(".prFilters input").first().uncheck();
    await open.tap();
    assert.ok(
      (await csv(p)).every(
        (r) =>
          r.inboundIncluded === "0" &&
          r.inboundBefore === "0" &&
          r.inboundAfter === "0",
      ),
    );
    await p.locator(".shipBack").tap();
    await p.locator(".prFilters input").first().check();
    await p.locator(".prFilters input").last().check();
    await open.tap();
    const safe = await csv(p);
    assert.equal(safe[0].stock, "6");
    assert.equal(safe[0].targetGapAfter, "12");
    console.log(
      "360: partial 4/10, six units moved on delay, invalid dates, exclude, off, safety, language, restore, purchase and CSV passed",
    );
    await p.context().close();
  }
  if (stage === "final") {
    const p = await fresh(1440);
    await setup(p);
    const open = p.locator(".shipOpen"),
      back = p.locator(".shipBack");
    await open.press("Enter");
    await inspect(p);
    assert.equal(await p.locator(".shipRedistributed").count(), 1);
    assert.equal(await p.locator(".prSwitch,.prExport,.rpSave").count(), 0);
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
          .locator(".ship")
          .evaluate((e) => e.scrollIntoView({ block: "start" }));
        await shot(p, (lang === "ar" ? "ar-" : "") + label, w);
        assert.ok(
          await p.evaluate(
            () =>
              document.documentElement.scrollWidth <= innerWidth &&
              [
                ...document.querySelectorAll(
                  ".ship,.shipGoal,.shipHead,.shipTotals,.shipSetup,.shipSources,.shipGap,.shipBand",
                ),
              ].every((n) => n.scrollWidth <= n.clientWidth + 1),
          ),
          lang + w,
        );
        assert.ok(
          await p.locator(".shipHead").evaluate((e) => e.clientHeight <= 58),
          lang + w,
        );
        assert.equal(await p.locator(".shipNew bdi").innerText(), day(5));
        assert.ok(
          await p
            .locator(".shipDate input")
            .evaluate((e) => e.getBoundingClientRect().width >= 150),
        );
        if (w <= 390)
          assert.ok(
            await p.locator(".shipGoal").evaluateAll((gs) =>
              gs.every((g) => {
                const a = g
                    .querySelector(".shipName>bdi")
                    .getBoundingClientRect(),
                  b = g.querySelector(".shipGap>bdi").getBoundingClientRect();
                return Math.max(a.left - b.right, b.left - a.right) >= 6;
              }),
            ),
            lang + w,
          );
      }
    }
    await click(p, "العربية");
    await p.setViewportSize({ width: 1440, height: 960 });
    const other = await p.context().newPage();
    await other.goto(url + "/orders");
    const count = other.locator(".order input");
    await count.fill("6");
    await click(other, "تسجيل الاستلام");
    await p.locator(".shipStale").waitFor({ timeout: 12000 });
    assert.equal(await p.locator(".shipCsv,.shipGoal").count(), 0);
    await back.click();
    assert.ok(await open.evaluate((e) => document.activeElement === e));
    await open.click();
    assert.equal((await csv(p))[0].remaining, "4");
    await count.fill("10");
    await click(other, "تسجيل الاستلام");
    await p.locator(".shipStale").waitFor({ timeout: 12000 });
    await back.click();
    assert.equal(await open.count(), 0);
    await other.close();
    const stores = p.locator(".controls select").first();
    await stores.selectOption("1");
    await p.locator(".prEmpty").waitFor();
    await add(p, "Dubai", 90, "ORB-102", 12);
    await p.locator(".prSwitch").click();
    await p.locator(".rpStart").click();
    const checks = p.locator(".rpTitle input");
    for (let i = 1; i < (await checks.count()); i++)
      await checks.nth(i).uncheck();
    await p.locator(".rpQty").first().fill("5");
    await p.locator(".rpSave").click();
    await p.locator(".rpDone").waitFor();
    await p.locator(".rpOrders").click();
    await click(p, "اعتماد محلي");
    await p.locator(".order input").first().waitFor();
    await p.goBack();
    await p.locator(".prAudit summary").first().click();
    await open.click();
    assert.ok(
      (await csv(p)).every(
        (r) =>
          r.store === "Dubai" &&
          r.currency === "AED" &&
          r.remaining === "5" &&
          r.target === "Dubai",
      ),
    );
    await stores.selectOption("0");
    await p.locator(".prGoal").first().waitFor();
    assert.equal(await open.count(), 0);
    assert.equal(await p.locator(".ship").count(), 0);
    await p.context().close();
    console.log(
      "8 layouts, SAR/AED, two-tab partial and full receipt invalidation passed",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
