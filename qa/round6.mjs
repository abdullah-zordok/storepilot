import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import Papa from "papaparse";
export async function round6(browser, url) {
  const c = await browser.newContext({
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const p = await c.newPage();
  p.setDefaultTimeout(7500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const snap = async (name, width, fullPage = false) => {
    await p.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    await p.mouse.move(0, 0);
    await p.evaluate(() => {
      scrollTo(0, 0);
      if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur();
      return document.fonts.ready;
    });
    await p.waitForTimeout(180);
    await p.screenshot({
      path: resolve("qa/round6/" + name + ".png"),
      fullPage,
    });
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          !document.body.innerText.includes("NaN") &&
          Array.from(
            document.querySelectorAll(
              ".basket article,.pairSheet[open],nav,.controls",
            ),
          ).every((e) => e.scrollWidth <= e.clientWidth + 1),
      ),
      name,
    );
    assert.ok(
      await p
        .locator(".brand img")
        .evaluate(
          (img) =>
            img.src.endsWith("/brand/mark.svg") &&
            img.complete &&
            img.naturalWidth > 0 &&
            img.width >= 24 &&
            img.alt === "" &&
            getComputedStyle(img).transform === "none",
        ),
    );
  };
  async function download(loc) {
    const dl = p.waitForEvent("download");
    await loc.click();
    return Papa.parse(readFileSync(await (await dl).path(), "utf8"), {
      header: true,
      skipEmptyLines: true,
    }).data;
  }
  const focus = p.locator(".pairFilters select"),
    exportBtn = p.locator(".pairFilters button"),
    open = p.locator(".basket article button").first();
  const period = p.locator(".controls select").last(),
    store = p.locator(".controls select").first();
  try {
    await p.goto(url);
    await p.locator(".stats").waitFor();
    assert.equal(
      await p.locator("link[rel=icon]").getAttribute("href"),
      "/brand/favicon.svg",
    );
    for (const [w, n] of [
      [1440, "ar-desktop"],
      [768, "ar-tablet"],
      [390, "ar-mobile"],
      [360, "ar-small"],
    ])
      await snap(n, w);
    await click("English");
    for (const [w, n] of [
      [1440, "desktop"],
      [768, "tablet"],
      [360, "small"],
      [390, "mobile"],
    ])
      await snap(n, w);
    await p.locator(".moreNav").tap();
    await snap("navigation", 390);
    await click("Insights");
    await click("Bought together");
    await focus.waitFor();
    const rows = await download(exportBtn);
    assert.equal(rows.length, 6);
    assert.ok(
      rows.every(
        (r) =>
          r.store === "Riyadh" &&
          r.currency === "SAR" &&
          +r.sharedOrders <= +r.ordersWithA,
      ),
    );
    for (const [w, n] of [
      [1440, "feature"],
      [768, "pairs-tablet"],
      [360, "pairs-small"],
      [390, "feature-mobile"],
    ])
      await snap(n, w);
    await focus.selectOption("AUR-101");
    await snap("selected", 390, true);
    const d = await download(exportBtn);
    assert.equal(d.length, 1);
    assert.equal(d[0].skuB, "ORB-102");
    assert.equal(d[0].ordersWithA, "29");
    await open.press("Enter");
    await p.locator(".pairSheet[open]").waitFor();
    await snap("result", 1440);
    await snap("result-mobile", 390);
    const orders = await download(
      p.locator(".pairSheet button").filter({ hasText: "CSV" }),
    );
    assert.equal(new Set(orders.map((o) => o.order)).size, +d[0].sharedOrders);
    await p.keyboard.press("Escape");
    assert.equal(await focus.inputValue(), "AUR-101");
    await period.selectOption("7");
    assert.equal(await focus.inputValue(), "AUR-101");
    assert.ok(+(await download(exportBtn))[0].ordersWithA <= 7);
    await store.selectOption("1");
    assert.ok(
      (await download(exportBtn)).every(
        (r) => r.store === "Dubai" && r.currency === "AED",
      ),
    );
    await click("العربية");
    for (const [w, n] of [
      [1440, "arabic"],
      [768, "ar-pairs-tablet"],
      [360, "ar-pairs-small"],
      [390, "ar-pairs-mobile"],
    ])
      await snap(n, w);
    await focus.selectOption("WAV-113");
    assert.ok(await exportBtn.isDisabled());
    await snap("no-pairs", 390);
    await focus.selectOption("AUR-101");
    await open.tap();
    await snap("ar-orders", 360);
    await click("العودة للنتائج");
    assert.equal(await store.inputValue(), "1");
    await click("نظرة عامة");
    await p.locator(".graph svg").press("Home");
    await p.locator(".graph svg").press("Enter");
    await p.locator("main>.chip").waitFor();
    await p.locator(".basketLink").click();
    const oneDay = await download(exportBtn);
    assert.ok(oneDay.every((r) => r.from === r.to && r.ordersWithA === "1"));
    await click("استيراد");
    const rowsBig = [
      "store,currency,timezone,orderId,lineId,date,sku,qty,unitPrice,unitCost,netDiscount,returnedQty,status,customerKey,onHand,leadDays,safety",
    ];
    for (let i = 0; i < 30000; i++)
      rowsBig.push(
        [
          "Local",
          "SAR",
          "Asia/Riyadh",
          "O" + Math.floor(i / 3),
          1 + (i % 3),
          "2026-10-01",
          i % 3 === 2 ? "B" + (i % 7) : "A",
          3,
          5,
          2,
          0,
          i % 3 === 2 && i % 2 === 0 ? 3 : 1,
          "paid",
          "C",
          12,
          4,
          5,
        ].join(","),
      );
    await p.locator("[type=file]").setInputFiles({
      name: "large.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(rowsBig.join("\r\n")),
    });
    await p
      .getByRole("button", { name: "تأكيد الاستيراد" })
      .click({ timeout: 30000 });
    await p.locator(".basketLink").click({ timeout: 30000 });
    const big = await download(exportBtn);
    assert.equal(big.length, 7);
    assert.equal(
      big.reduce((n, r) => n + Number(r.sharedOrders), 0),
      5000,
    );
    assert.ok(big.every((r) => r.ordersWithA === "10000"));
    await snap("large", 768);
    await open.click();
    const example = await download(
      p.locator(".pairSheet button").filter({ hasText: "CSV" }),
    );
    assert.ok(
      example.length > 0 &&
        example.every((o) => o.netUnitsA === "4" && o.netUnitsB === "2"),
    );
    await p.keyboard.press("Escape");
    await p.locator(".bundleOpen").first().tap();
    await p.locator(".kitPart input").first().fill("5");
    await p.locator(".kitPart input").last().fill("2");
    const kit = await download(p.locator(".kitSave button").last());
    assert.equal(kit[0].ordersMeetingQuantities, "0");
    assert.equal(kit[0].capacityNow, "2");
    assert.equal(kit[0].sharedOrders, big[0].sharedOrders);
    await p.locator(".planEntry").tap();
    assert.deepEqual(await p.getByTestId("buy").allInnerTexts(), ["38", "8"]);
    await p.keyboard.press("Escape");
    await p.locator(".planEntry").waitFor();
    await p.keyboard.press("Escape");
    await p.locator(".kit").waitFor({ state: "hidden" });
    const assets = await c.newPage();
    await assets.goto(url);
    await assets.setContent(
      '<body style="margin:0;display:flex">' +
        ["mark", "inverse", "favicon"]
          .map(
            (a, i) =>
              '<div style="padding:12px;background:' +
              (i === 1 ? "#10191d" : "white") +
              '">' +
              [16, 24, 33]
                .map(
                  (w) =>
                    '<img style="margin:5px" width="' +
                    w +
                    '" src="/brand/' +
                    a +
                    '.svg">',
                )
                .join("") +
              "</div>",
          )
          .join("") +
        "</body>",
    );
    assert.ok(
      await assets.evaluate(() =>
        [...document.images].every((i) => i.naturalWidth > 0),
      ),
    );
    await assets.screenshot({
      path: resolve("qa/round6/marks.png"),
      clip: { x: 0, y: 0, width: 390, height: 70 },
    });
    assert.deepEqual(errors, []);
    console.log(
      "Round 6 pairs, filters, CSV, logos, bilingual views and 30000 lines passed",
    );
  } finally {
    await c.close();
  }
}
