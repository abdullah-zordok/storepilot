import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import Papa from "papaparse";
export async function round4(browser, url) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  context.setDefaultTimeout(6000);
  const errors = [];
  context.on("page", (tab) => {
    tab.on("pageerror", (e) => errors.push(e.message));
    tab.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    tab.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
  });
  const p = await context.newPage();
  const button = (name, tab = p) =>
    tab.getByRole("button", { name, exact: true });
  const click = (name, tab = p) => button(name, tab).click();
  const actual = (tab = p) => tab.getByTestId("actual");
  const count = async (tab, v, r) => {
    await actual(tab).fill(v);
    await tab.getByTestId("reason").selectOption(r);
  };
  const expected = async (n) => {
    await p.getByTestId("expected").waitFor();
    assert.equal(await p.getByTestId("expected").innerText(), String(n));
  };
  const snap = async (name, width, fullPage = false) => {
    await p.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    await p.mouse.move(1, 1);
    await p.evaluate(() => {
      window.scrollTo(0, 0);
      if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur();
      return document.fonts.ready;
    });
    await p.waitForTimeout(180);
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          !document.body.innerText.includes("NaN") &&
          Array.from(
            document.querySelectorAll(
              ".countSheet,.countEvents article,.countInputs",
            ),
          ).every((n) => n.scrollWidth <= n.clientWidth + 1),
      ),
      name,
    );
    await p.screenshot({
      path: resolve("qa/round4/" + name + ".png"),
      fullPage,
    });
  };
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
    await click("إنشاء أمر توريد");
    await click("معاينة حسب المورد");
    await click("حفظ المسودات");
    await click("اعتماد محلي");
    await p.locator(".order input").fill("12");
    await click("تسجيل الاستلام");
    await click("جرد الصنف");
    const link = p.url();
    assert.ok(!link.includes("AUR"));
    await expected(20);
    for (const value of ["-1", "2.5", "0.1", "20"]) {
      await count(p, value, "damage");
      assert.ok(await button("معاينة التسوية").isDisabled());
    }
    await count(p, "١٨", "damage");
    await snap("arabic", 1440);
    await snap("ar-tablet", 768, true);
    await snap("ar-compact", 360, true);
    await snap("ar-phone", 390, true);
    await click("English");
    assert.equal(await actual().inputValue(), "18");
    await snap("desktop", 1440);
    await snap("tablet", 768, true);
    await snap("compact", 360, true);
    await snap("mobile", 390, true);
    await click("Preview adjustment");
    await click("Edit");
    assert.equal(await actual().inputValue(), "18");
    await click("Preview adjustment");
    await click("Cancel");
    await expected(20);
    assert.equal(await p.locator(".countEvents article").count(), 1);
    await count(p, "18", "damage");
    await click("Preview adjustment");
    await snap("feature", 1440);
    await snap("feature-mobile", 390, true);
    const other = await context.newPage();
    await other.goto(link);
    await count(other, "19", "recount");
    await click("Preview adjustment", other);
    await click("Confirm adjustment", other);
    await other.locator(".countSuccess").waitFor();
    if (await button("Confirm adjustment").isVisible())
      await click("Confirm adjustment");
    await p.locator(".conflict").waitFor();
    await snap("conflict", 390, true);
    await click("Refresh count");
    await expected(19);
    await other.close();
    await count(p, "18", "damage");
    await click("Preview adjustment");
    await p.locator(".countReview .primary").evaluate((b) => {
      b.click();
      b.click();
    });
    await p.locator(".countSuccess").waitFor();
    await expected(18);
    await snap("result", 1440, true);
    await p.reload();
    await expected(18);
    assert.equal(await p.locator(".countEvents article").count(), 3);
    const dl = p.waitForEvent("download");
    await click("Export ledger");
    const log = Papa.parse(readFileSync(await (await dl).path(), "utf8"), {
      header: true,
    }).data;
    assert.deepEqual(
      log.map((e) => [e.sku, e.change, e.expected, e.actual]),
      [
        ["AUR-101", "-1", "19", "18"],
        ["AUR-101", "-1", "20", "19"],
        ["AUR-101", "12", "", ""],
      ],
    );
    assert.equal(log[0].reason, "Damaged stock");
    assert.ok(log.every((e) => e.currency === "SAR" && e.store === "Riyadh"));
    if (!(await p.getByRole("button", { name: "Coverage", exact: true }).count()))
      await click("More tools");
    await click("Coverage");
    await p.locator(".timeline select").selectOption({
      index: await p
        .locator(".timeline option")
        .evaluateAll((rows) =>
          rows.findIndex((r) => r.innerText.includes("AUR-101")),
        ),
    });
    assert.equal(await p.locator(".balances strong").first().innerText(), "18");
    assert.equal(await p.locator(".balances strong").nth(1).innerText(), "11");
    await click("العربية");
    await click("نظرة عامة");
    assert.equal(await p.locator(".stats").innerText(), baseline);
    await p.goto(link);
    await expected(18);
    await count(p, "0", "loss");
    await click("معاينة التسوية");
    await click("تأكيد التسوية");
    await p.locator(".countSuccess").waitFor();
    await expected(0);
    await p.locator(".controls select").first().selectOption("1");
    await click("الجرد");
    await p.locator(".countLog select").selectOption("all");
    assert.equal(await p.locator(".countEvents article").count(), 0);
    await click("استيراد");
    await p
      .locator("input[type=file]")
      .setInputFiles(resolve("public/sample-v2.csv"));
    await click("تأكيد الاستيراد");
    await p.locator(".stats").waitFor();
    await p.goto(link);
    await p.getByRole("alert").waitFor();
    assert.equal(await p.locator(".countSheet").count(), 0);
    await click("استيراد");
    await click("تحميل العينة");
    await click("تأكيد الاستيراد");
    await p.locator(".stats").waitFor();
    await p.goto(link);
    await expected(0);
    assert.equal(await p.locator(".countEvents article").count(), 4);
    assert.deepEqual(errors, []);
    console.log(
      "Round 4 counts, two tabs, duplicate prevention, ledger export and isolation passed",
    );
  } finally {
    await context.close();
  }
}
