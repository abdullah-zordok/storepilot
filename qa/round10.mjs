import { preview } from "vite";
import { chromium } from "playwright";
import { existsSync } from "node:fs";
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
    await p.screenshot({ path: resolve("qa/round10/" + name + ".png") });
  }
  async function home(p) {
    await p.locator(".basketLink").click();
    await click(p, "أولويات الباقات");
    await add(p, "Studio", 12, "ORB-102");
    await add(p, "Lift", 6, "LFT-116", 2);
    await p.locator(".prSwitch").click();
  }
  if (stage === "before") {
    const p = await fresh(1440);
    await home(p);
    await shot(p, "before", 1440);
    console.log(
      "Before:",
      await p.locator(".prVendors").innerText(),
      await p.locator(".prior button").allInnerTexts(),
    );
    assert.equal(await p.locator(".prVendor").count(), 2);
    await p.context().close();
  }
  if (stage !== "before") {
    const p = await fresh(360);
    await home(p);
    const review = p.locator(".rpStart"),
      save = p.locator(".rpSave"),
      q = p.locator(".rpQty").first();
    await review.tap();
    for (const input of ["0", "11", "1", "11", "10"]) {
      await q.fill(input);
      assert.equal(await q.inputValue(), input);
      assert.equal(await save.isDisabled(), ["0", "11"].includes(input));
    }
    await q.fill("0");
    assert.ok(await save.isDisabled());
    await q.fill("11");
    assert.ok(
      await q.evaluate(async (e) => {
        await new Promise(requestAnimationFrame);
        return document.activeElement === e;
      }),
    );
    assert.equal(await q.inputValue(), "11");
    assert.equal(await q.getAttribute("aria-invalid"), "true");
    assert.ok(await save.isDisabled());
    await click(p, "English");
    assert.equal(await q.inputValue(), "11");
    await q.fill("٧");
    assert.equal(await q.inputValue(), "7");
    await click(p, "العربية");
    await p.locator(".rpCancel").tap();
    await review.press("Enter");
    assert.equal(await q.inputValue(), "10");
    await p.reload();
    await p.locator(".prSwitch").tap();
    await review.tap();
    assert.equal(await p.locator(".rpQty").count(), 2);
    await save.evaluate((b) => {
      b.click();
      b.click();
    });
    await p.locator(".rpDone").waitFor();
    await p.locator(".rpOrders").tap();
    await p.locator(".order").waitFor();
    assert.equal(await p.locator(".orders button small").count(), 2);
    await p.goBack();
    await p.locator(".prSwitch").tap();
    await review.tap();
    assert.ok(await save.isDisabled());
    assert.equal(await p.getByTestId("totalGap").innerText(), "16");
    await p.context().close();
    const f = await fresh(360);
    await click(f, "استيراد");
    const custom =
      "store,currency,timezone,orderId,lineId,date,sku,qty,unitPrice,unitCost,netDiscount,returnedQty,status,customerKey,onHand,leadDays,safety\r\nRiyadh,SAR,Asia/Riyadh,X,1,2026-11-29,AUR-101,2,0,,0,0,paid,C,0,1,0\r\nRiyadh,SAR,Asia/Riyadh,X,2,2026-11-29,ORB-102,1,0,0,0,0,paid,C,5,1,0";
    await f.locator("[type=file]").setInputFiles({
      name: "zero.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(custom),
    });
    await click(f, "تأكيد الاستيراد");
    await f.locator(".basketLink").click();
    await click(f, "أولويات الباقات");
    await add(f, "Weekend", 10, "ORB-102");
    await f.locator(".prSwitch").tap();
    await f.locator(".rpStart").tap();
    const submit = f.locator(".rpSave");
    assert.ok(await submit.isDisabled());
    const supplier = f.locator(".rpFields input:not(.rpQty)");
    await supplier.first().fill("=SUM");
    assert.ok(await submit.isDisabled());
    await f.locator(".rp").evaluate((e) => e.scrollIntoView());
    await shot(f, stage === "edge" ? "edge" : "after", 360);
    await supplier.first().fill("North");
    await supplier.last().fill("North");
    assert.equal(await f.locator(".rpTitle>bdi").first().innerText(), "North");
    assert.ok(
      await f
        .locator(".rpFlow span")
        .evaluateAll((nodes) =>
          nodes.every(
            (n) =>
              getComputedStyle(n).backgroundColor !== "rgba(0, 0, 0, 0)" &&
              n.scrollWidth <= n.clientWidth,
          ),
        ),
    );
    assert.match(await f.locator(".rpSummary").innerText(), /غير مكتمل/);
    assert.match(await f.locator(".rpFields").last().innerText(), /0 SAR/);
    assert.equal(await f.locator(".rpSummary>div").count(), 1);
    await submit.tap();
    await f.locator(".rpDone").waitFor();
    await f.locator(".rpOrders").tap();
    await f.locator(".order").waitFor();
    assert.equal(await f.locator(".order .purchaseLine").count(), 2);
    await f.context().close();
    console.log(
      "360 duplicate, back, reload, cancel, language, limits, missing and zero cost, grouped suppliers passed",
    );
  }
  if (stage === "final") {
    const p = await fresh(1440);
    await home(p);
    await p.locator(".rpStart").press("Enter");
    const q = p.locator(".rpQty").first(),
      save = p.locator(".rpSave");
    await q.waitFor();
    const other = await p.context().newPage();
    await other.goto(url + "/count");
    const sel = other.locator(".countHeading select");
    await sel.waitFor();
    await sel.selectOption({
      index: await sel
        .locator("option")
        .evaluateAll((os) =>
          os.findIndex((o) => o.textContent.includes("AUR-101")),
        ),
    });
    assert.equal(await other.getByTestId("expected").innerText(), "8");
    await other.getByTestId("actual").fill("6");
    await other.getByTestId("reason").selectOption("damage");
    await click(other, "معاينة التسوية");
    await click(other, "تأكيد التسوية");
    await other.locator(".countSuccess").waitFor();
    await save.evaluateAll((bs) => bs[0]?.click());
    await p.locator(".rp [role=alert]").waitFor();
    await p.locator(".rp [role=alert] button").click();
    assert.equal(await q.inputValue(), "12");
    assert.equal(await p.locator(".rpQty").count(), 2);
    await other.close();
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
          .locator(".rp")
          .evaluate((e) => e.scrollIntoView({ block: "start" }));
        await shot(p, (lang === "ar" ? "ar-" : "") + label, width);
        assert.ok(
          await p.evaluate(
            () =>
              document.documentElement.scrollWidth <= innerWidth &&
              [
                ...document.querySelectorAll(
                  ".rp,.rpLine,.rpFields,.rpTitle,.rpFlow,.rpHead,.rpSummary",
                ),
              ].every((e) => e.scrollWidth <= e.clientWidth + 1),
          ),
          lang + width,
        );
        if (lang === "ar")
          assert.ok(
            await p
              .locator(".rpFields bdi")
              .evaluateAll((ns) =>
                ns.every((n) => getComputedStyle(n).textAlign === "right"),
              ),
          );
        assert.ok(
          await p
            .locator(".rpHead")
            .first()
            .evaluate((h) => h.clientHeight <= 64),
          lang + width,
        );
      }
    }
    await p.setViewportSize({ width: 1440, height: 960 });
    await q.fill("4");
    await save.press("Enter");
    await p.locator(".rpDone").waitFor();
    await p.locator(".rpOrders").click();
    await p.locator(".order").waitFor();
    assert.equal(await p.locator(".orders button small").count(), 2);
    await p.goBack();
    await p.locator(".prSwitch").click();
    await p.locator(".rpStart").click();
    assert.equal(await p.locator(".rpQty").count(), 0);
    assert.ok(await save.isDisabled());
    assert.equal(await p.getByTestId("totalGap").innerText(), "18");
    const stores = p.locator(".controls select").first();
    await stores.selectOption("1");
    await p.locator(".prEmpty").waitFor();
    await add(p, "Dubai", 90, "ORB-102", 12);
    await p.locator(".prSwitch").click();
    await p.locator(".rpStart").click();
    await q.waitFor();
    assert.match(await p.locator(".rpHead").first().innerText(), /AED/);
    await save.click();
    await p.locator(".rpDone").waitFor();
    assert.match(await p.locator(".rpDone").innerText(), /PO-1001/);
    await stores.selectOption("0");
    await p.locator(".prSwitch").click();
    await p.locator(".rpStart").click();
    await p.locator(".rpOrders").click();
    await p.locator(".order").waitFor();
    assert.equal(await p.locator(".orders button small").count(), 2);
    await p.locator(".orders button").filter({ hasText: "PO-1001" }).click();
    await click(p, "العربية");
    await click(p, "اعتماد محلي");
    await p.locator(".order input").first().waitFor();
    await p.goto(url + "/priorities");
    await p.locator(".prSwitch").click();
    await p.locator(".rpStart").click();
    await q.waitFor();
    console.log(
      "After manual issue",
      await p.locator(".rpLine").first().innerText(),
    );
    assert.ok(Number(await q.inputValue()) < 12);
    await p.context().close();
    console.log(
      "Stock conflict, review refreshed, English + Arabic 4 widths, Dubai/Riyadh isolation, manual issue passed",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
