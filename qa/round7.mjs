import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import Papa from "papaparse";
export async function round7(browser, url) {
  const c = await browser.newContext({
    hasTouch: true,
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 900 },
  });
  const p = await c.newPage();
  p.setDefaultTimeout(8000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const kit = p.locator(".kit"),
    open = p.locator(".bundleOpen").first(),
    focus = p.locator(".pairFilters select"),
    amount = p.getByTestId("kitValue"),
    name = p.getByTestId("kitName"),
    cap = p.getByTestId("capacity"),
    save = p.locator(".kitSave .primary"),
    qa = p.locator(".kitPart input").first();
  async function snap(n, width, bottom = false) {
    await p.setViewportSize({ width, height: width === 1440 ? 940 : 844 });
    await p.mouse.move(1, 1);
    await p.evaluate(async (bottom) => {
      await document.fonts.ready;
      document.activeElement?.blur();
      const d = document.querySelector(".kit");
      if (d) d.scrollTop = bottom ? d.scrollHeight : 0;
      else scrollTo(0, 0);
    }, bottom);
    await p.waitForTimeout(180);
    await p.screenshot({ path: resolve("qa/round7/" + n + ".png") });
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          (!document.querySelector(".kit") ||
            document.querySelector(".kitHead button").getBoundingClientRect()
              .top >= 0) &&
          !document.body.innerText.includes("NaN") &&
          [
            ...document.querySelectorAll(
              ".kit,.kitPart,.kitCompare,.kitRow,.pairActions",
            ),
          ].every((e) => e.scrollWidth <= e.clientWidth + 1),
      ),
      n,
    );
  }
  async function csv() {
    const dl = p.waitForEvent("download");
    await p.locator(".kitSave button").last().click();
    return Papa.parse(readFileSync(await (await dl).path(), "utf8"), {
      header: true,
      skipEmptyLines: true,
    }).data;
  }
  try {
    await p.goto(url);
    await p.locator(".stats").waitFor();
    const baseline = await p.locator(".stats").innerText();
    await p.locator(".basketLink").click();
    await focus.selectOption("AUR-101");
    await open.press("Enter");
    await kit.waitFor();
    await qa.fill("٢");
    await amount.fill("٥");
    assert.equal(await cap.innerText(), "4");
    for (const [n, w] of [
      ["arabic", 1440],
      ["ar-tablet", 768],
      ["ar-phone", 390],
      ["ar-small", 360],
    ])
      await snap(n, w);
    await p.goBack();
    await kit.waitFor({ state: "hidden" });
    assert.equal(await focus.inputValue(), "AUR-101");
    await click("English");
    await snap("entry", 390);
    await open.tap();
    for (const v of ["-1", "0", "1.5", "1000", ""]) {
      await qa.fill(v);
      assert.ok(await save.isDisabled());
      assert.equal(await cap.count(), 0);
    }
    await qa.fill("2");
    await amount.fill("101");
    assert.equal(await cap.count(), 0);
    await amount.fill("5");
    await name.fill("=bad");
    assert.ok(await save.isDisabled());
    await name.fill("Studio 5%");
    for (const [n, w] of [
      ["desktop", 1440],
      ["tablet", 768],
      ["mobile", 390],
      ["small", 360],
    ])
      await snap(n, w);
    await save.tap();
    await p.locator(".kitRow").first().waitFor();
    await name.fill("Studio 5%");
    assert.ok(await save.isDisabled());
    await p.locator(".kitMode button").last().click();
    await amount.fill("0");
    let rows = await csv();
    assert.equal(rows[0].priceAfter, "0");
    assert.equal(rows[0].marginAfterPct, "");
    assert.equal(+rows[0].profitAfter, -Number(rows[0].costAfter));
    await amount.fill("650");
    await name.fill("Studio 650");
    await snap("feature", 1440);
    await snap("feature-mobile", 390, true);
    await save.click();
    await p.locator(".kitRow").nth(1).waitFor();
    await snap("result", 1440, true);
    await snap("result-mobile", 360, true);
    rows = await csv();
    assert.equal(rows.length, 3);
    assert.ok(
      rows.every(
        (r) =>
          r.fingerprint.length === 64 &&
          r.store === "Riyadh" &&
          r.currency === "SAR" &&
          r.source === "sample" &&
          r.priceBefore === "687" &&
          r.costBefore === r.costAfter &&
          r.sharedOrders === "29",
      ),
    );
    assert.equal(rows[2].priceAfter, "652.65");
    await click("Studio 5%");
    assert.equal(await amount.inputValue(), "5");
    await p.keyboard.press("Escape");
    await kit.waitFor({ state: "hidden" });
    assert.equal(await focus.inputValue(), "AUR-101");
    await p.reload();
    await focus.selectOption("AUR-101");
    await open.tap();
    await p.locator(".kitRow").nth(1).waitFor();
    await click("Back to pair");
    await kit.waitFor({ state: "hidden" });
    const period = p.locator(".controls select").last();
    await period.selectOption("7");
    await open.tap();
    await name.fill("Studio 650");
    await p.waitForFunction(
      () => !document.querySelector(".kit .primary").disabled,
    );
    assert.equal((await csv()).length, 1);
    await click("Back to pair");
    await kit.waitFor({ state: "hidden" });
    assert.equal(await period.inputValue(), "7");
    assert.equal(await focus.inputValue(), "AUR-101");
    await period.selectOption("30");
    const store = p.locator(".controls select").first();
    await store.selectOption("1");
    await focus.selectOption("AUR-101");
    await open.tap();
    rows = await csv();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].currency, "AED");
    await click("Back to pair");
    await kit.waitFor({ state: "hidden" });
    await store.selectOption("0");
    await click("العربية");
    await click("نظرة عامة");
    assert.equal(await p.locator(".stats").innerText(), baseline);
    await click("المخزون");
    await click("الجرد");
    const sel = p.locator(".countHeading select");
    await sel.waitFor();
    await sel.selectOption({
      index: await sel
        .locator("option")
        .evaluateAll((os) =>
          os.findIndex((o) => o.textContent.includes("AUR-101")),
        ),
    });
    assert.equal(await p.getByTestId("expected").innerText(), "8");
    await p.getByTestId("actual").fill("3");
    await p.getByTestId("reason").selectOption("damage");
    await click("معاينة التسوية");
    await click("تأكيد التسوية");
    await p.locator(".countSuccess").waitFor();
    await click("نظرة عامة");
    await p.locator(".basketLink").click();
    await focus.selectOption("AUR-101");
    await open.tap();
    await click("Studio 650");
    assert.equal(await cap.innerText(), "1");
    rows = await csv();
    assert.equal(rows[1].capacitySaved, "4");
    assert.equal(rows[1].capacityNow, "1");
    await snap("ar-count", 390, true);
    await snap("ar-result", 1440, true);
    await click("العودة للزوج");
    await kit.waitFor({ state: "hidden" });
    await click("استيراد");
    const custom =
      "store,currency,timezone,orderId,lineId,date,sku,qty,unitPrice,unitCost,netDiscount,returnedQty,status,customerKey,onHand,leadDays,safety\r\nRiyadh,SAR,Asia/Riyadh,X,1,2026-11-29,AUR-101,2,0,,0,0,paid,C,0,1,0\r\nRiyadh,SAR,Asia/Riyadh,X,2,2026-11-29,ORB-102,1,0,0,0,0,paid,C,5,1,0";
    await p.locator("[type=file]").setInputFiles({
      name: "zero.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(custom),
    });
    await click("تأكيد الاستيراد");
    await p.locator(".basketLink").click();
    await open.tap();
    assert.equal(await cap.innerText(), "0");
    assert.equal(await p.locator(".kit [role=alert]").count(), 2);
    rows = await csv();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].costAfter, "");
    assert.equal(rows[0].priceBefore, "0");
    assert.equal(rows[0].unitCostB, "0");
    assert.equal(rows[0].source, "import");
    await snap("missing", 768);
    await p.locator(".planEntry").tap();
    const preview = p.locator(".goalFooter .primary");
    assert.ok(await preview.isDisabled());
    const suppliers = p.locator(".goalPart input");
    await suppliers.first().fill("North");
    await suppliers.last().fill("South");
    await preview.click();
    assert.equal(await p.locator(".goal .supplier").count(), 2);
    assert.match(await p.locator(".goalSummary").innerText(), /غير مكتملة/);
    await p.locator(".goal .goalFooter .primary").click();
    await p.locator(".goalExisting").waitFor();
    await p.locator(".comparePlan").click();
    await p.locator(".prEditor input").first().fill("Missing supplier");
    await p.locator(".prEditor .primary").click();
    await p.locator(".prSwitch").click();
    assert.match(
      await p.locator(".prVendor").first().innerText(),
      /المورد غير محدد/,
    );
    assert.match(await p.locator(".prVendor").first().innerText(), /غير مكتمل/);
    await p.locator(".prAudit summary").first().click();
    assert.match(await p.locator(".prAudit").first().innerText(), /PO-1001/);
    await p.screenshot({
      path: resolve("qa/round9/missing.png"),
      fullPage: true,
    });
    assert.deepEqual(errors, []);
    console.log(
      "Round 7 bundle prices, inventory recount, storage, back, export, zeros, unknowns, store isolation passed",
    );
  } finally {
    await c.close();
  }
}
