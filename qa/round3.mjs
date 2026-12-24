import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import Papa from "papaparse";
export async function round3({ p, url }) {
  const cut = async (name, width = 1440) => {
    await p.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(220);
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          !document.body.innerText.includes("NaN"),
      ),
      name,
    );
    await p.screenshot({
      fullPage: name.startsWith("feature") || name.startsWith("preview"),
      path: resolve("qa/round3/" + name + ".png"),
    });
  };
  const nav = async (name) => {
    const btn = p.locator("nav").getByText(name, { exact: true });
    if (!(await btn.isVisible())) await p.locator(".moreNav").click();
    await btn.click();
  };
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => btn(name).click();
  const csv = async (name) => {
    const event = p.waitForEvent("download");
    await click(name);
    return Papa.parse(readFileSync(await (await event).path(), "utf8")).data;
  };
  await p.goto(url + "/import");
  await click("تحميل العينة");
  await click("تأكيد الاستيراد");
  await p.locator(".stats").waitFor();
  const baseline = await p.locator(".stats").innerText();
  await nav("المنتجات");
  await click("الكتالوج");
  assert.equal(await p.locator(".catalog article").count(), 18);
  await cut("arabic");
  await cut("tablet", 768);
  await cut("compact", 360);
  await click("English");
  await cut("desktop");
  await cut("mobile", 390);
  await p.locator(".catalogFilters select").first().selectOption("Audio");
  assert.equal(await p.locator(".catalog article").count(), 6);
  await p.locator(".catalogFilters input").fill("AUR");
  assert.equal(await p.locator(".catalog article").count(), 1);
  await p.locator(".caption button").first().click();
  assert.equal(await p.locator("tbody tr").count(), 1);
  assert.equal((await csv("CSV"))[1][0], "AUR-101");
  await click("العربية");
  await nav("التنبيهات");
  await p.locator(".alerts section").last().locator("button").first().click();
  await click("إنشاء أمر توريد");
  assert.equal(await p.locator(".purchaseLine").count(), 1);
  await click("معاينة حسب المورد");
  await click("حفظ المسودات");
  await p.locator(".order").waitFor();
  await p.reload();
  await p.locator(".order").waitFor();
  const exported = await csv("CSV");
  assert.equal(exported.length, 2);
  const ordered = +exported[1][4];
  assert.ok(ordered > 3);
  await click("اعتماد محلي");
  await p.locator(".order input").fill("3");
  await click("تسجيل الاستلام");
  await p.getByText("استلام جزئي", { exact: true }).waitFor();
  await p.reload();
  await p.locator(".order input").fill("3");
  assert.ok(await btn("تسجيل الاستلام").isDisabled());
  await p.locator(".order input").fill(String(ordered + 1));
  assert.ok(await btn("تسجيل الاستلام").isDisabled());
  await p.locator(".order input").fill("");
  assert.equal(await p.locator("tbody tr").count(), 1);
  await cut("receipt");
  await click("English");
  await cut("receipt-en", 360);
  await click("العربية");
  await p.setViewportSize({ width: 1440, height: 900 });
  await click("أدوات أخرى");
  await click("التغطية");
  await p.locator(".balances").waitFor();
  assert.equal(
    await p.locator(".balances strong").nth(1).innerText(),
    String(ordered - 3),
  );
  assert.equal(await p.locator(".balances strong").first().innerText(), "3");
  await cut("result");
  await cut("coverage-phone", 390);
  await p.locator(".controls select").first().selectOption("1");
  await click("أوامر التوريد");
  await p.getByText(/اختر منتجات من قائمة/).waitFor();
  await p.locator(".controls select").first().selectOption("0");
  await p.locator(".order").waitFor();
  await click("تعبئة المتبقي");
  await click("تسجيل الاستلام");
  await p.getByText("مكتمل", { exact: true }).waitFor();
  const history = await csv("تصدير الحركات");
  assert.equal(history.length, 3);
  assert.equal(
    history.slice(1).reduce((s, r) => s + Number(r[3]), 0),
    ordered,
  );
  await click("إعادة الطلب");
  await p.locator(".stockMobile article").first().locator("input").uncheck();
  await click("إنشاء أمر توريد");
  const count = await p.locator(".purchaseLine").count();
  await p.reload();
  await p.locator(".purchaseLine").first().waitFor();
  assert.equal(await p.locator(".purchaseLine").count(), count);
  await p.locator(".purchaseLine input[type=number]").first().fill("15");
  await click("معاينة حسب المورد");
  assert.ok((await p.locator(".supplier").count()) >= 2);
  assert.equal(
    await p.locator(".previewTable").first().locator("thead th").count(),
    5,
  );
  for (const row of await p.locator(".previewTable tbody tr").all()) {
    const cells = await row.locator("td").allInnerTexts();
    assert.equal(
      +cells[0] * Number(cells[1].replaceAll(",", "")),
      Number(cells[3].replaceAll(",", "")),
    );
    assert.ok(await row.locator("th small").count());
  }
  for (const supplier of await p.locator(".supplier").all()) {
    const subtotal = (
      await supplier.locator("tbody tr td:last-child").allInnerTexts()
    ).reduce((n, v) => n + Number(v.replaceAll(",", "")), 0);
    assert.equal(
      subtotal,
      Number(
        (await supplier.locator(".vendorHead strong").innerText())
          .replaceAll(",", "")
          .split(" ")[0],
      ),
    );
  }
  await cut("feature");
  await cut("feature-mobile", 390);
  assert.ok(
    await p
      .locator(".previewTable td,.previewTable tbody th,.supplier")
      .evaluateAll((nodes) =>
        nodes.every((n) => n.scrollWidth <= n.clientWidth + 1),
      ),
  );
  await click("English");
  await cut("preview-en", 360);
  await click("العربية");
  await click("تعديل");
  assert.equal(
    await p.locator(".purchaseLine input[type=number]").first().inputValue(),
    "15",
  );
  await click("معاينة حسب المورد");
  await click("حفظ المسودات");
  await p.locator(".order").waitFor();
  await click("اعتماد محلي");
  await p.locator(".order input").first().fill("1");
  await click("تسجيل الاستلام");
  await p.getByText("استلام جزئي", { exact: true }).waitFor();
  p.once("dialog", (d) => d.accept());
  await click("إلغاء المتبقي");
  await p.getByText("ملغى", { exact: true }).waitFor();
  assert.equal((await csv("تصدير الحركات")).length, 4);
  await nav("نظرة عامة");
  assert.equal(await p.locator(".stats").innerText(), baseline);
  const load = async (name) => {
    await nav("استيراد");
    await p
      .locator("[type=file]")
      .setInputFiles(resolve("public/" + name + ".csv"));
    await click("تأكيد الاستيراد");
    await p.locator(".stats").waitFor();
  };
  await load("sample-v2");
  await nav("المخزون");
  await click("أوامر التوريد");
  await p.getByText(/اختر منتجات من قائمة/).waitFor();
  await nav("التنبيهات");
  await p.locator(".alerts section").last().locator("button").first().click();
  await click("إنشاء أمر توريد");
  await p.locator(".purchaseLine").waitFor();
  assert.ok(await btn("معاينة حسب المورد").isDisabled());
  await p.locator(".purchaseLine input").first().fill("Local supplier");
  await click("معاينة حسب المورد");
  await click("حفظ المسودات");
  await p.locator(".order").waitFor();
  assert.equal((await csv("CSV"))[1][1], "Local supplier");
  await load("sample");
  await nav("المخزون");
  await click("أوامر التوريد");
  await p.getByText("ملغى", { exact: true }).waitFor();
  assert.equal((await csv("تصدير الحركات")).length, 4);
  await nav("استيراد");
  const header = readFileSync(resolve("public/sample.csv"), "utf8").split(
    /\r?\n/,
  )[0];
  const fixture = [
    header,
    ...["", "0"].map(
      (price, i) =>
        "Test,SAR,Asia/Riyadh,O" +
        i +
        ",1,2026-11-01,S" +
        i +
        ",2,100," +
        price +
        ",0,0,paid,C,0,3,5,Item,Category,Type,Source",
    ),
  ].join("\r\n");
  await p.locator("[type=file]").setInputFiles({
    name: "costs.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(fixture),
  });
  await click("تأكيد الاستيراد");
  await p.locator(".stats").waitFor();
  await nav("المخزون");
  await click("إنشاء أمر توريد");
  await click("معاينة حسب المورد");
  const costs = await p
    .locator(
      ".previewTable tbody tr td:nth-child(3) bdi,.previewTable tbody tr td:nth-child(3) b",
    )
    .allTextContents();
  assert.deepEqual(costs.sort(), ["0", "غير متاح"]);
  await cut("preview-costs", 390);
  console.log("Round 3 purchase flow OK");
}
