// Browser proof of the decisions on the overview and of importing a small file.
// SHOTS=<folder> also keeps screenshots.
import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
const port = 14790,
  url = "http://127.0.0.1:" + port;
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const server = await preview({
  preview: { port, host: "127.0.0.1", strictPort: true },
});
const number = (s) => Number(s.replace(/[^\d.-]/g, ""));
const words = {
  ar: {
    sample: "تحميل العينة",
    confirm: "تأكيد الاستيراد",
    unknown: "غير معروف",
    save: ["حفظ الآن", "نعم، احفظ", "رجوع"],
    more: "أدوات أخرى",
  },
  en: {
    sample: "Load sample",
    confirm: "Confirm import",
    unknown: "nknown",
    save: ["Save now", "Yes, save", "Back"],
    more: "More tools",
  },
};
let browser;
try {
  const fallback = resolve(
    process.env.LOCALAPPDATA || ".",
    "ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe",
  );
  browser = await chromium.launch(
    existsSync(fallback) ? { executablePath: fallback } : {},
  );
  for (const lang of ["ar", "en"])
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ]) {
      const w = words[lang],
        tag = lang + "-" + width,
        errors = [];
      const context = await browser.newContext({
        viewport: { width, height },
        hasTouch: width < 500,
      });
      await context.addInitScript(
        (l) => localStorage.getItem("sp1lang") || localStorage.setItem("sp1lang", l),
        lang,
      );
      // No account service in preview: answer as a browser without a saved copy.
      let puts = 0;
      await context.route("**/api/**", (r) => {
        if (r.request().method() === "PUT") puts++;
        return r.fulfill({ json: { version: null } });
      });
      const p = await context.newPage();
      p.setDefaultTimeout(15000);
      p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("requestfailed", (r) => errors.push(r.url()));
      p.on("dialog", (d) => {
        errors.push("native dialog " + d.message());
        d.dismiss();
      });
      const button = (name) => p.getByRole("button", { name, exact: true });
      const look = async (name, target, full) => {
        if (target) await p.locator(target).first().scrollIntoViewIfNeeded();
        await p.evaluate(() => document.fonts.ready);
        await p.waitForTimeout(250);
        const wide = await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        assert.ok(wide <= 0, tag + " " + name + " overflows by " + wide);
        assert.doesNotMatch(await p.locator("body").innerText(), /NaN|undefined/);
        if (shots)
          await p.screenshot({
            path: resolve(shots, name + "-" + tag + ".png"),
            fullPage: !!full,
          });
      };
      const upload = (name, text) =>
        p.locator("[type=file]").setInputFiles({
          name,
          mimeType: "text/csv",
          buffer: Buffer.from(text),
        });

      // A higher cost is not good news. Margin moves in points, not percent.
      await p.goto(url + "/overview");
      await p.locator(".costFocus li").first().waitFor();
      const tiles = p.locator(".stats button");
      const delta = (i) => tiles.nth(i).locator(".good, .bad, .neutral, small").first();
      const texts = await tiles.allInnerTexts();
      const cost = texts.findIndex((s) => /تكلفة|ost/.test(s));
      const margin = texts.findIndex((s) => /هامش|argin/.test(s));
      assert.match(texts[cost], /\+17\.8%/);
      assert.equal(await tiles.nth(cost).locator(".good").count(), 0);
      assert.equal(await tiles.nth(cost).locator(".bad").count(), 1);
      assert.match(texts[margin], /1\.7/);
      assert.doesNotMatch(texts[margin], /6\.7/);
      assert.ok(await delta(margin).count());

      // The ranking and the simulator it opens must agree to the halala.
      const top = p.locator(".costFocus li button").first();
      const sku = await top.getAttribute("data-sku");
      const read = async () => number(await top.locator(".cfGain strong").innerText());
      const five = await read();
      const slider = p.locator(".cfCut input");
      await slider.focus();
      for (let i = 0; i < 5; i++) await p.keyboard.press("ArrowRight");
      const ten = await read();
      assert.ok(ten > five * 1.9 && ten < five * 2.1);
      const gain = await read();
      const chosen = await top.getAttribute("data-sku");
      await (width < 500 ? top.tap() : top.press("Enter"));
      await p.locator(".simulation").waitFor();
      assert.match(await p.locator("h1").innerText(), new RegExp(chosen));
      const shown = await p.locator("main").innerText();
      const near = gain.toLocaleString("en-US", { maximumFractionDigits: 2 });
      assert.ok(
        shown.replace(/[\u200e\u200f\u061c]/g, "").includes(near.split(".")[0]),
        "simulator shows " + near,
      );
      await look("simulator", ".simulation");
      await p.goBack();
      await p.locator(".costFocus li").first().waitFor();
      assert.equal(await slider.inputValue(), "10");
      assert.ok(sku);

      // Every page keeps its address, names lead and codes follow.
      for (const [path, sel] of [
        ["/products", ".link"],
        ["/reports", ".sheet, .report, table"],
        ["/priorities", ".subnav"],
        ["/count", ".subnav"],
        ["/orders", ".subnav"],
        ["/slow-stock", ".subnav"],
        ["/pairs", "main h1"],
        ["/alerts", ".alerts"],
        ["/customers", "main h1"],
      ]) {
        await p.goto(url + path);
        await p.locator(sel).first().waitFor();
        assert.equal(await p.locator(".notFound").count(), 0, path);
        await look(path.slice(1));
      }
      await p.goto(url + "/stock/anything/else");
      await p.locator(".notFound").waitFor();

      // Asking and answering happens inside the panel.
      await p.goto(url + "/reports");
      await p.locator("#launch").click();
      const [save, yes, back] = w.save;
      await button(save).click();
      assert.ok(await button(yes).isVisible());
      await look("cloud");
      await button(back).click();
      assert.ok(await button(save).isVisible());
      assert.equal(puts, 0);
      await p.keyboard.press("Escape");

      // Four Arabic columns, no cost: sales yes, profit never.
      await p.goto(url + "/import");
      await upload(
        "simple.csv",
        "التاريخ,المنتج,الكمية,السعر\n2026-11-01,قهوة,3,50\n2026-11-02,كوب,2,20.50\n",
      );
      await button(w.confirm).waitFor();
      await look("mapped", ".impMap", true);
      await button(w.confirm).click();
      await p.locator(".stats").waitFor();
      const stats = await p.locator(".stats").innerText();
      assert.match(stats, /191/);
      assert.match(await p.locator("main").innerText(), new RegExp(w.unknown));
      assert.equal(await p.locator(".costFocus li").count(), 0);
      await look("no-cost");
      await p.goto(url + "/products");
      await p.locator(".link").first().waitFor();
      assert.doesNotMatch(await p.locator("table").first().innerText(), /100(\.0+)?%/);
      await look("no-cost-products");
      await p.goto(url + "/stock");
      await look("no-stock");

      // Unfamiliar headers wait for a person to map them.
      await p.goto(url + "/import");
      await upload("other.csv", "d1,thing,n,p,c\n2026-11-01,Tea,4,25,10\n");
      await p.locator(".impMap [role=alert]").waitFor();
      assert.equal(await button(w.confirm).count(), 0);
      for (const [field, column] of [
        ["date", "0"],
        ["name", "1"],
        ["qty", "2"],
        ["unitPrice", "3"],
        ["unitCost", "4"],
      ]) {
        const s = p.locator(`[data-field=${field}]`);
        await p.waitForFunction((f) => !document.querySelector(`[data-field=${f}]`).disabled, field);
        await s.selectOption(column);
      }
      await button(w.confirm).click();
      await p.locator(".costFocus li").first().waitFor();
      assert.match(await p.locator(".stats").innerText(), /60(\.00)?%/);
      await p.reload();
      await p.locator(".costFocus li").first().waitFor();
      assert.match(await p.locator(".costFocus").innerText(), /Tea/);
      assert.deepEqual(errors, [], tag);
      await context.close();
      console.log("PASS " + tag);
    }
} finally {
  await browser?.close();
  await server.close();
}
