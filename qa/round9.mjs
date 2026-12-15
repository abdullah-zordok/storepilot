import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import Papa from "papaparse";
export async function round9(browser, url) {
  const c = await browser.newContext({
    hasTouch: true,
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 940 },
  });
  c.setDefaultTimeout(8000);
  const errors = [];
  c.on("page", (tab) => {
    tab.on("pageerror", (e) => errors.push(e.message));
    tab.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
  });
  const p = await c.newPage();
  const button = (name, tab = p) =>
    tab.getByRole("button", { name, exact: true });
  const click = (name, tab = p) => button(name, tab).click();
  const editor = p.locator(".prEditor"),
    input = editor.locator("input"),
    sku = editor.locator("select"),
    gap = p.getByTestId("totalGap");
  const day = (d) =>
    new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Riyadh" }).format(
      Date.now() + d * 86400000,
    );
  async function snap(name, width, mode = "") {
    await p.setViewportSize({ width, height: width === 1440 ? 980 : 870 });
    await p.mouse.move(1, 1);
    await p.evaluate(async (mode) => {
      await document.fonts.ready;
      document.activeElement?.blur();
      if (mode === "vendors")
        document.querySelector(".prMetrics").scrollIntoView();
      else scrollTo(0, 0);
    }, mode);
    await p.waitForTimeout(190);
    await p.screenshot({
      path: resolve("qa/round9/" + name + ".png"),
      fullPage: mode === "full",
    });
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          !document.body.innerText.includes("NaN") &&
          [
            ...document.querySelectorAll(
              ".prior,.prEditor[open],.prLine,.prHead,.prValues,.prMetrics,.prFilters,.prNeed,.prActions",
            ),
          ].every((e) => e.scrollWidth <= e.clientWidth + 1),
      ),
      name,
    );
  }
  async function csv() {
    const dl = p.waitForEvent("download");
    await p.locator(".prExport").click();
    return Papa.parse(readFileSync(await (await dl).path(), "utf8"), {
      header: true,
      skipEmptyLines: true,
    }).data;
  }
  async function choose(s, k) {
    const index = await s
      .locator("option")
      .evaluateAll(
        (os, k) => os.findIndex((o) => o.textContent.includes(k)),
        k,
      );
    assert.ok(index >= 0);
    await s.selectOption({ index });
  }
  async function fill(label, target, d, second) {
    await input.first().fill(label);
    await input.nth(1).fill(target);
    await input.nth(2).fill(day(d));
    await choose(sku.first(), "AUR-101");
    await choose(sku.last(), second);
  }
  async function submit() {
    await editor.locator(".primary").click();
    await editor.waitFor({ state: "hidden" });
  }
  async function expectGap(n) {
    await p.waitForFunction(
      (n) =>
        document.querySelector("[data-testid=totalGap]")?.textContent ===
        String(n),
      n,
    );
  }
  try {
    await p.goto(url);
    await p.locator(".stats").waitFor();
    const baseline = await p.locator(".stats").innerText();
    await click("المنتجات");
    await click("الكتالوج");
    await p
      .locator(".catalog article")
      .filter({ hasText: "AUR-101" })
      .getByText("المخزون", { exact: true })
      .click();
    for (const name of [
      "إنشاء أمر توريد",
      "معاينة حسب المورد",
      "حفظ المسودات",
      "اعتماد محلي",
    ])
      await click(name);
    await p.locator(".order input").fill("12");
    await click("تسجيل الاستلام");
    await p.locator(".batchReturn").first().click();
    await p.getByTestId("returnQty").fill("4");
    await p.getByTestId("returnReason").selectOption("defect");
    await p.locator(".rtCheck input").check();
    await p.getByTestId("review").click();
    await p.getByTestId("post").click();
    await p.locator(".rtSaved").waitFor();
    await click("الجرد");
    const sel = p.locator(".countHeading select");
    await sel.waitFor();
    await choose(sel, "AUR-101");
    assert.equal(await p.getByTestId("expected").innerText(), "16");
    await p.getByTestId("actual").fill("14");
    await p.getByTestId("reason").selectOption("loss");
    await click("معاينة التسوية");
    await click("تأكيد التسوية");
    await p.locator(".countSuccess").waitFor();
    await click("نظرة عامة");
    await p.locator(".basketLink").click();
    await p.locator(".pairFilters select").selectOption("AUR-101");
    await p.locator(".bundleOpen").first().tap();
    await p.locator(".planEntry").press("Enter");
    await p.locator(".targetQty").fill("18");
    await p.locator(".goalForm input[type=date]").fill(day(10));
    await p.locator(".comparePlan").tap();
    await editor.waitFor();
    assert.equal(await input.nth(1).inputValue(), "18");
    await input.first().fill("Studio • 01");
    await submit();
    await click("إضافة هدف");
    await fill("Express • 02", "١٢", 0, "VIA-104");
    await snap("ar-editor", 360);
    await submit();
    await click("إضافة هدف");
    await fill("Express copy", "12", 0, "VIA-104");
    assert.ok(await editor.locator(".primary").isDisabled());
    await fill("Lift • 03", "4", 14, "LFT-116");
    await submit();
    await expectGap(16);
    await p.reload();
    await expectGap(16);
    const total = await csv();
    assert.equal(total.length, 6);
    const main = total.filter((r) => r.sku === "AUR-101");
    assert.equal(
      main.reduce((n, r) => n + Number(r.assignedStock), 0),
      14,
    );
    assert.equal(
      main.reduce((n, r) => n + Number(r.assignedInbound), 0),
      8,
    );
    assert.ok(
      main.every((r) => r.undatedExcluded === "4" && r.currency === "SAR"),
    );
    for (const [n, w] of [
      ["ar-desktop", 1440],
      ["ar-tablet", 768],
      ["ar-mobile", 390],
      ["ar-small", 360],
    ])
      await snap(n, w);
    await click("English");
    for (const [n, w] of [
      ["desktop", 1440],
      ["tablet", 768],
      ["mobile", 390],
      ["small", 360],
    ])
      await snap(n, w);
    await button("Raise priority Express • 02").tap();
    await expectGap(13);
    const moved = await csv();
    assert.equal(moved[0].goal, "Express • 02");
    assert.equal(moved[0].changeVsPrevious, "-12");
    assert.equal(
      moved
        .filter((r) => r.sku === "AUR-101")
        .reduce((n, r) => n + Number(r.assignedInbound), 0),
      11,
    );
    await snap("feature", 1440);
    await snap("feature-mobile", 390, "full");
    await click("Undo");
    await expectGap(16);
    await button("Earliest first").press("Enter");
    await expectGap(13);
    await p.locator(".prFilters input").last().check();
    await expectGap(19);
    await p.locator(".prFilters input").first().uncheck();
    assert.ok((await csv()).every((r) => r.assignedInbound === "0"));
    await p.locator(".prFilters input").first().check();
    await expectGap(19);
    await click("By supplier");
    assert.equal(await p.locator(".prVendor").count(), 2);
    const combined = await csv();
    assert.equal(combined.length, 2);
    const audio = combined.find((r) => r.sku === "AUR-101");
    assert.equal(audio.shortage, "15");
    assert.equal(audio.subtotal, "3435");
    assert.equal(JSON.parse(audio.neededByTarget).length, 3);
    assert.equal(
      combined.reduce((n, r) => n + Number(r.shortage), 0),
      19,
    );
    assert.equal(await p.locator(".prExclusions").count(), 1);
    await snap("result", 1440);
    await snap("result-mobile", 390, "vendors");
    await click("العربية");
    await snap("arabic", 768, "vendors");
    await click("عرض الأولويات");
    await click("تعديل Lift • 03");
    await click("إزالة الهدف");
    await p.waitForFunction(
      () => document.querySelectorAll(".prGoal").length === 2,
    );
    await click("تراجع");
    await p.locator(".prGoal").nth(2).waitFor();
    await click("إضافة هدف");
    await fill("Extra", "6", 6, "VIA-104");
    const other = await c.newPage();
    await other.goto(url + "/priorities");
    await click("خفض أولوية Express • 02", other);
    await other.waitForFunction(() =>
      document.querySelector(".prHead")?.innerText.includes("Studio"),
    );
    if (await editor.locator(".primary").isEnabled())
      await editor.locator(".primary").click();
    await editor.getByRole("alert").waitFor();
    await p.keyboard.press("Escape");
    await other.close();
    await p.reload();
    await expectGap(16);
    const store = p.locator(".controls select").first();
    await store.selectOption("1");
    await p.locator(".prEmpty").waitFor();
    await snap("empty", 360);
    await click("إضافة هدف");
    await fill("Dubai", "5", 2, "ORB-102");
    await submit();
    const dubai = await csv();
    assert.ok(
      dubai.length === 2 &&
        dubai.every(
          (r) =>
            r.currency === "AED" && r.store === "Dubai" && r.goal === "Dubai",
        ),
    );
    await store.selectOption("0");
    await expectGap(16);
    assert.equal((await csv()).length, 6);
    await click("نظرة عامة");
    assert.equal(await p.locator(".stats").innerText(), baseline);
    assert.deepEqual(errors, []);
    console.log(
      "Round 9 shared allocation, inventory changes, dates, safety, undo, conflict, CSV and stores passed",
    );
  } finally {
    await c.close();
  }
}
