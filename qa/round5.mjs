import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import Papa from "papaparse";
export async function round5(browser, url) {
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 1440, height: 900 },
  });
  context.setDefaultTimeout(6000);
  const errors = [];
  context.on("page", (tab) => {
    tab.on("pageerror", (e) => errors.push(e.message));
    tab.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
  });
  const p = await context.newPage();
  const click = (name, tab = p) =>
    tab.getByRole("button", { name, exact: true }).click();
  const field = (name) => p.getByTestId(name);
  const snap = async (name, width) => {
    await p.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    await p.mouse.move(1, 1);
    await p.evaluate(() => {
      scrollTo(0, 0);
      document.activeElement?.blur();
      return document.fonts.ready;
    });
    await p.waitForTimeout(160);
    await p.screenshot({
      path: resolve("qa/round5/" + name + ".png"),
      fullPage: true,
    });
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          !document.body.innerText.includes("NaN") &&
          Array.from(
            document.querySelectorAll(".rtGrid,.rt article,.rtAction,.rtHead"),
          ).every((e) => e.scrollWidth <= e.clientWidth + 1),
      ),
      name,
    );
  };
  async function stock(n) {
    assert.equal(await field("before").innerText(), String(n));
  }
  async function receipt(qty) {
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
    await p.locator(".order input").fill(qty);
    await click("تسجيل الاستلام");
    await p.locator(".batchReturn").first().waitFor();
  }
  async function count(tab, n, english = false) {
    await tab.getByTestId("actual").fill(n);
    await tab.getByTestId("reason").selectOption("damage");
    await click(english ? "Preview adjustment" : "معاينة التسوية", tab);
    await click(english ? "Confirm adjustment" : "تأكيد التسوية", tab);
    await tab.locator(".countSuccess").waitFor();
  }
  async function fill() {
    await field("returnQty").fill("٤");
    await field("returnReason").selectOption("defect");
    await p.locator(".rtCheck input").check();
  }
  async function commit() {
    await field("post").evaluate((b) => {
      b.click();
      b.click();
    });
    await p.locator(".rtSaved").waitFor();
  }
  async function csv() {
    const dl = p.waitForEvent("download");
    await p.locator(".rtLog button").first().click();
    return Papa.parse(readFileSync(await (await dl).path(), "utf8"), {
      header: true,
      skipEmptyLines: true,
    }).data;
  }
  try {
    await p.goto(url);
    await p.locator(".stats").waitFor();
    const baseline = await p.locator(".stats").innerText();
    await receipt("12");
    await click("جرد الصنف");
    const link = p.url();
    await count(p, "10");
    await click("أوامر التوريد");
    await p.locator(".batchReturn").first().click();
    await stock(10);
    await field("returnReason").selectOption("wrong");
    for (const qty of ["0", "-1", "1.5", "11"]) {
      await field("returnQty").fill(qty);
      assert.ok(await field("review").isDisabled());
    }
    await fill();
    assert.equal(await field("after").innerText(), "6");
    for (const [name, width] of [
      ["arabic", 1440],
      ["ar-tablet", 768],
      ["ar-phone", 390],
      ["ar-compact", 360],
    ])
      await snap(name, width);
    await click("English");
    for (const [name, width] of [
      ["desktop", 1440],
      ["tablet", 768],
      ["compact", 360],
      ["mobile", 390],
    ])
      await snap(name, width);
    await field("review").tap();
    await click("Cancel");
    await stock(10);
    await fill();
    await field("review").press("Enter");
    const other = await context.newPage();
    await other.goto(link);
    await count(other, "9", true);
    if (await field("post").isVisible()) await field("post").click();
    await p.locator(".rtAction [role=alert]").waitFor();
    await snap("conflict", 390);
    await other.close();
    await click("Refresh receipts");
    await stock(9);
    await fill();
    await field("review").tap();
    await click("Edit");
    await field("review").press("Enter");
    await snap("feature", 1440);
    await snap("feature-mobile", 390);
    await commit();
    await stock(5);
    assert.equal(await p.locator(".rtLog article").count(), 1);
    await snap("result", 1440);
    await snap("result-mobile", 360);
    await p.reload();
    await stock(5);
    await click("Receive replacement");
    await field("returnQty").fill("5");
    assert.ok(await field("review").isDisabled());
    await field("returnQty").fill("2");
    await field("review").tap();
    await commit();
    await stock(7);
    await click("العربية");
    await snap("ar-partial", 390);
    await snap("ar-result", 1440);
    assert.equal(
      await p.locator(".rtOpen progress").getAttribute("value"),
      "2",
    );
    await p.locator(".rtLog select").first().selectOption("in");
    await p.locator(".rtLog select").last().selectOption({ index: 1 });
    const log = await csv();
    assert.equal(log.length, 1);
    assert.equal(log[0].delta, "2");
    assert.equal(log[0].currency, "SAR");
    await click("استلام بديل");
    await field("returnQty").fill("2");
    await field("review").click();
    await commit();
    await stock(9);
    assert.equal(await p.locator(".rtOpen").count(), 0);
    const rows = await csv();
    assert.deepEqual(
      rows.map((r) => r.delta),
      ["2", "2", "-4"],
    );
    assert.ok(
      rows.every(
        (r) =>
          r.returnId === rows[2].movementId &&
          r.receipt === rows[2].receipt &&
          r.store === "Riyadh",
      ),
    );
    await click("إرجاع جديد");
    await field("returnQty").fill("9");
    await field("returnReason").selectOption("transit");
    assert.ok(await field("review").isDisabled());
    await click("نظرة عامة");
    assert.equal(await p.locator(".stats").innerText(), baseline);
    await p.locator(".controls select").first().selectOption("1");
    await click("المخزون");
    if (!(await p.getByRole("button", { name: "الإرجاع", exact: true }).count()))
      await click("أدوات أخرى");
    await click("الإرجاع");
    await p.getByRole("button", { name: "عرض أوامر التوريد" }).waitFor();
    await snap("empty", 360);
    await receipt("3");
    await p.locator(".batchReturn").first().tap();
    await stock(11);
    await field("returnQty").fill("3");
    await field("returnReason").selectOption("wrong");
    await field("review").tap();
    await commit();
    await stock(8);
    const dubai = await csv();
    assert.equal(dubai.length, 1);
    assert.equal(dubai[0].currency, "AED");
    assert.equal(dubai[0].store, "Dubai");
    await p.locator(".controls select").first().selectOption("0");
    if (!(await p.getByRole("button", { name: "الإرجاع", exact: true }).count()))
      await click("أدوات أخرى");
    await click("الإرجاع");
    await stock(9);
    assert.equal((await csv()).length, 3);
    await click("نظرة عامة");
    await p.locator(".basketLink").click();
    await p.locator(".pairFilters select").selectOption("AUR-101");
    await p.locator(".basket article button").first().tap();
    assert.match(
      await p.locator(".pairBalances .pairItem").first().innerText(),
      /المتاح 9 · القادم 11/,
    );
    await p.keyboard.press("Escape");
    assert.deepEqual(errors, []);
    console.log(
      "Round 5 supplier returns, replacement tracking, CSV, stale tabs and SAR/AED passed",
    );
  } finally {
    await context.close();
  }
}
