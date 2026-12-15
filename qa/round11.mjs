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
    await p.screenshot({ path: resolve("qa/round11/" + name + ".png") });
  }
  async function home(p) {
    await p.locator(".basketLink").click();
    await click(p, "أولويات الباقات");
    await add(p, "Studio", 12, "ORB-102");
    await add(p, "Lift", 6, "LFT-116", 2);
    await p.locator(".prSwitch").click();
  }

  async function partial(p) {
    await home(p);
    await p.locator(".rpStart").tap();
    const q = p.locator(".rpQty").first();
    assert.equal(await q.inputValue(), "10");
    await q.fill("4");
    await p.locator(".rpTitle input").last().uncheck();
    await p.locator(".rpSave").tap();
    await p.locator(".rpDone").waitFor();
    await p.locator(".rpStart").tap();
    await p.locator(".rpLine").first().waitFor();
  }
  if (stage === "before") {
    const p = await fresh(1440);
    await partial(p);
    await shot(p, "before", 1440);
    console.log(await p.locator(".rpLine").first().innerText());
    assert.equal(
      await p.locator(".rpLine").first().locator(".rpQty").count(),
      0,
    );
    await p.context().close();
  }
  if (stage !== "before") {
    const p = await fresh(360);
    await partial(p);
    const start = p.locator(".incStart"),
      q = p.locator(".incQty"),
      save = p.locator(".incConfirm");
    await start.tap();
    assert.equal(await q.inputValue(), "6");
    await p.locator(".incBy").tap();
    assert.equal(await q.inputValue(), "2");
    await p.locator(".incFull").tap();
    assert.equal(await q.inputValue(), "6");
    for (const v of ["0", "-1", "1.5", "", "7"]) {
      await q.fill(v);
      assert.ok(await save.isDisabled());
    }
    await click(p, "English");
    assert.equal(await q.inputValue(), "7");
    await p.locator(".inc").evaluate((e) => e.scrollIntoView());
    await shot(p, stage === "edge" ? "edge" : "after", 360);
    await q.fill("٣");
    assert.equal(await q.inputValue(), "3");
    await click(p, "العربية");
    await p.locator(".incBack").tap();
    await start.press("Enter");
    assert.equal(await q.inputValue(), "6");
    await p.reload();
    await p.locator(".prSwitch").tap();
    await p.locator(".rpStart").tap();
    await start.tap();
    assert.match(await p.locator(".incDiff").innerText(), /1,374 SAR/);
    await save.evaluate((b) => {
      b.click();
      b.click();
    });
    await p.locator(".incReceipt").waitFor();
    if(stage==="final"){
      await p.locator(".incReceipt").evaluate(e=>e.scrollIntoView({block:"start"}))
      await shot(p,"result",360)
    }
    assert.match(
      await p.locator(".incReceipt").innerText(),
      /PO-1001.*4 \+ 6 = 10/,
    );
    assert.equal(await start.count(), 0);
    assert.equal(
      await p
        .locator(".rpFlow")
        .first()
        .locator("b")
        .allTextContents()
        .then((a) => a.join(",")),
      "18,8,0,10",
    );
    assert.equal(await p.locator(".rpQty").count(), 1);
    await p.locator(".rpSave").tap();
    await p.locator(".rpDone").waitFor();
    await p.locator(".rpOrders").tap();
    await p.locator(".order").waitFor();
    assert.equal(await p.locator(".orders button small").count(), 2);
    await p.goBack();
    await p.locator(".prSwitch").tap();
    await p.locator(".rpStart").tap();
    await p.locator(".incReason").first().waitFor();
    assert.equal(await start.count(), 0);
    assert.equal(await p.getByTestId("totalGap").innerText(), "16");
    assert.match(
      await p.locator(".incEntry").first().innerText(),
      /PO-1001 × 10/,
    );
    console.log(
      "360: 4+6=10; still 10 short, 0 incoming, duplicate blocked; new item saved",
    );
    await p.context().close();
  }
  if (stage === "final") {
    const p = await fresh(1440);
    await partial(p);
    const start = p.locator(".incStart"),
      save = p.locator(".incConfirm"),
      q = p.locator(".incQty");
    await start.press("Enter");
    await q.waitFor();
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
          .locator(".inc")
          .evaluate((e) => e.scrollIntoView({ block: "start" }));
        await shot(p, (lang === "ar" ? "ar-" : "") + label, w);
        assert.ok(
          await p.evaluate(
            () =>
              document.documentElement.scrollWidth <= innerWidth &&
              [
                ...document.querySelectorAll(
                  ".inc,.incGrid,.incGoal,.incBar,.incCost,.incFooter",
                ),
              ].every((n) => n.scrollWidth <= n.clientWidth + 1),
          ),
          lang + w,
        );
        assert.equal(
          await p
            .locator(".incNumbers strong")
            .evaluateAll((ns) => new Set(ns.map((n) => n.offsetTop)).size),
          1,
        );
      }
    }
    await click(p, "العربية");
    await p.setViewportSize({ width: 1440, height: 960 });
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

    await start.click();
    assert.equal(await q.inputValue(), "8");
    await other.goto(url + "/orders");
    await click(other, "اعتماد محلي");
    await other.locator(".order input").first().waitFor();
    await save.evaluateAll((ns) => ns[0]?.click());
    await p.locator(".rp [role=alert]").waitFor();
    await p.locator(".rp [role=alert] button").click();
    assert.equal(await start.count(), 0);
    assert.equal(await p.locator(".rpQty").first().inputValue(), "8");
    await other.close();
    const stores = p.locator(".controls select").first();
    await stores.selectOption("1");
    await p.locator(".prEmpty").waitFor();
    await add(p, "Dubai", 90, "ORB-102", 12);
    await p.locator(".prSwitch").click();
    await p.locator(".rpStart").click();
    const first = p.locator(".rpQty").first();
    await first.fill("1");
    await p.locator(".rpSave").click();
    await p.locator(".rpDone").waitFor();
    await p.locator(".rpStart").click();
    await start.first().click();
    await q.fill("2");
    assert.match(await p.locator(".incBar").innerText(), /AED/);
    await save.press("Enter");
    await p.locator(".incReceipt").waitFor();
    assert.match(await p.locator(".incReceipt").innerText(), /1 \+ 2 = 3/);
    await stores.selectOption("0");
    await p.locator(".prSwitch").click();
    await p.locator(".rpStart").click();
    assert.equal(await first.inputValue(), "8");
    assert.match(await p.locator(".rpHead").first().innerText(), /SAR/);
    await p.context().close();
    console.log(
      "Count and approval conflicts, AED increase with SAR isolated, 8 layouts passed",
    );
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

    await supplier.first().fill("North");
    await supplier.last().fill("North");
    await f.locator(".rpQty").first().fill("4");
    await submit.tap();
    await f.locator(".rpDone").waitFor();
    await f.locator(".rpStart").tap();
    await f.locator(".incStart").tap();
    const accept = f.locator(".incConfirm");
    assert.ok(await accept.isDisabled());
    assert.match(await f.locator(".incDiff").innerText(), /غير متاحة/);
    await f.locator(".incCheck input").check();
    await accept.tap();
    await f.locator(".incReceipt").waitFor();
    assert.equal(await f.locator(".incStart").count(), 0);
    assert.match(
      await f.locator(".incEntry").last().innerText(),
      /PO-1001 × 5/,
    );
    await f.locator(".rpOrders").tap();
    await f.locator(".order").waitFor();
    assert.equal(await f.locator(".orders button small").count(), 1);
    assert.equal(await f.locator(".order .purchaseLine").count(), 2);
    await f.context().close();
    console.log(
      "Unknown cost, explicit manual supplier and sibling line preservation passed",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}