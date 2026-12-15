import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import Papa from "papaparse";
export async function round8(browser, url) {
  const c = await browser.newContext({
    hasTouch: true,
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 960 },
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
  const click = (name, tab = p) =>
    tab.getByRole("button", { name, exact: true }).click();
  const focus = p.locator(".pairFilters select"),
    launch = p.locator(".bundleOpen").first(),
    entry = p.locator(".planEntry"),
    qty = p.locator(".targetQty"),
    due = p.locator(".goalForm input[type=date]"),
    include = p.locator(".countIncoming input"),
    btn = p.locator(".goalFooter .primary"),
    suppliers = p.locator(".goalPart input");
  const buy = () => p.getByTestId("buy").allInnerTexts();
  async function snap(name, width, full = false) {
    await p.setViewportSize({ width, height: width === 1440 ? 962 : 844 });
    await p.mouse.move(1, 1);
    await p.evaluate(async (full) => {
      await document.fonts.ready;
      document.activeElement?.blur();
      const el = document.querySelector(".kit");
      if (el) el.scrollTop = full ? el.scrollHeight : 0;
      else scrollTo(0, 0);
    }, full);
    await p.waitForTimeout(180);
    await p.screenshot({ path: resolve("qa/round8/" + name + ".png") });
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          !document.body.innerText.includes("NaN") &&
          [
            ...document.querySelectorAll(
              ".goal,.kit,.goalPart,.supplier,.goalForm,.goalBuy",
            ),
          ].every((e) => e.scrollWidth <= e.clientWidth + 1),
      ),
      name,
    );
  }
  async function csv() {
    const dl = p.waitForEvent("download");
    await p.locator(".goalTitle button").click();
    return Papa.parse(readFileSync(await (await dl).path(), "utf8"), {
      header: true,
      skipEmptyLines: true,
    }).data;
  }
  async function plan() {
    await launch.tap();
    await entry.press("Enter");
    await qty.fill("60");
    await due.fill(
      new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
    );
    await include.check();
  }
  async function back() {
    await p.goBack();
    await entry.waitFor();
    await p.keyboard.press("Escape");
    await p.locator(".kit").waitFor({ state: "hidden" });
    assert.equal(await focus.inputValue(), "AUR-101");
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
    await click("نظرة عامة");
    await p.locator(".basketLink").click();
    await focus.selectOption("AUR-101");
    await plan();
    assert.deepEqual(await buy(), ["33", "6"]);
    const initial = await csv();
    assert.equal(initial[0].onHand, "16");
    assert.equal(initial[0].undated, "4");
    assert.equal(initial[0].eligible, "11");
    await due.fill(await due.getAttribute("min"));
    assert.deepEqual(await buy(), ["44", "6"]);
    assert.equal((await csv())[0].afterDeadline, "11");
    await btn.tap();
    await p.locator(".goal .draft [role=alert]").waitFor();
    await click("تعديل");
    await due.fill(
      new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
    );
    await include.uncheck();
    assert.deepEqual(await buy(), ["44", "6"]);
    await include.check();
    for (const bad of ["0", "-1", "1.5", "10000"]) {
      await qty.fill(bad);
      assert.equal(await btn.count(), 0);
    }
    await qty.fill("٥");
    await p.locator(".enough").waitFor();
    await qty.fill("٦٠");
    for (const [n, w] of [
      ["ar-desktop", 1440],
      ["ar-tablet", 768],
      ["ar-small", 360],
      ["ar-mobile", 390],
    ])
      await snap(n, w);
    await btn.tap();
    await snap("arabic", 390);
    await click("تعديل");
    await p.goBack();
    await entry.waitFor();
    await p.locator(".kitPart input").first().fill("2");
    await entry.tap();
    assert.deepEqual(await buy(), ["93", "6"]);
    await back();
    await click("English");
    await plan();
    for (const [n, w] of [
      ["desktop", 1440],
      ["tablet", 768],
      ["small", 360],
      ["mobile", 390],
    ])
      await snap(n, w);
    await snap("mobile-bottom", 390, true);
    await p.locator(".goal summary").first().tap();
    assert.match(
      await p.locator(".goal details").first().innerText(),
      /PO-1001/,
    );
    await snap("arrivals", 768);
    await p.locator(".goal summary").first().tap();
    await suppliers.last().fill("Gulf Supply");
    await btn.tap();
    assert.equal(await p.locator(".goal .supplier").count(), 2);
    const other = await c.newPage();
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
    await other.getByTestId("actual").fill("14");
    await other.getByTestId("reason").selectOption("damage");
    await click("Preview adjustment", other);
    await click("Confirm adjustment", other);
    await other.locator(".countSuccess").waitFor();
    if (await btn.isVisible()) await btn.click();
    await p.locator(".goal [role=alert]").waitFor();
    await snap("stale", 360);
    await other.close();
    await click("Review stock");
    assert.deepEqual(await buy(), ["35", "6"]);
    await btn.click();
    await snap("feature", 1440);
    await snap("feature-mobile", 390);
    await btn.evaluate((b) => {
      b.click();
      b.click();
    });
    await p.locator(".goalExisting").waitFor();
    assert.equal(await p.locator(".goalExisting>div").count(), 2);
    await snap("result", 1440);
    await snap("result-mobile", 360);
    const result = await csv();
    assert.equal(result[0].activeGoalOrders, "PO-1002 PO-1003");
    assert.equal(result[0].totalCost, String(35 * 229 + 6 * 112));
    assert.equal(result[0].revision, result[1].revision);
    await back();
    await plan();
    await p.locator(".goalExisting").waitFor();
    assert.equal(await btn.count(), 0);
    await click("Open purchases");
    await p.locator(".goalSource").waitFor();
    await p.getByRole("button", { name: "Confirm locally" }).waitFor();
    await p.goBack();
    await focus.waitFor();
    assert.equal(await focus.inputValue(), "AUR-101");
    const store = p.locator(".controls select").first();
    await store.selectOption("1");
    await focus.selectOption("AUR-101");
    await plan();
    const dubai = await csv();
    assert.equal(dubai[0].currency, "AED");
    assert.equal(dubai[0].activeGoalOrders, "");
    assert.equal(dubai[0].onHand, "8");
    await back();
    await store.selectOption("0");
    await click("العربية");
    await click("نظرة عامة");
    assert.equal(await p.locator(".stats").innerText(), baseline);
    assert.deepEqual(errors, []);
    console.log(
      "Round 8 goal, arrivals, return, stale review, draft guards, store and CSV passed",
    );
  } finally {
    await c.close();
  }
}
