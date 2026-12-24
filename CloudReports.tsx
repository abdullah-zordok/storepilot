import { useEffect, useState } from "react";
import type { SavedReport } from "./reportSchema.ts";
import { CloudNotice, mountCloud } from "./cloud/client.ts";
import { captureReport, savable, type Scope, type Selection } from "./reportData.ts";
import type { T } from "./ui";
import { shift } from "./domain";
const key = "storepilot:restored-report:v1";
let latest: (() => Scope | null) | null = null;
let mounted = false;
const tr: T = (a, b) =>
  document.documentElement.lang.startsWith("ar") ? a : b;
function choose(s: Scope) {
  return new Promise<Selection>((resolve, reject) => {
    const dialog = document.createElement("dialog");
    dialog.style.cssText =
      "margin:auto;width:min(420px,92vw);max-height:85dvh;overflow:auto";
    dialog.setAttribute("aria-labelledby", "pick-report");
    const title = document.createElement("h2");
    title.id = "pick-report";
    title.textContent = tr("اختر ما تريد حفظه", "Choose reports to save");
    const note = document.createElement("p");
    note.textContent = [
      s.demo
        ? tr(
            "عينة تجريبية · مجاميع أسبوعية حسب الصنف",
            "Demo · weekly item totals",
          )
        : tr("ملف محلي · مجاميع المتجر فقط", "Local file · store totals only"),
      s.currency,
      s.all[0].store,
      s.start + " → " + shift(s.start, s.days - 1),
      s.days + " " + tr("يوم", "days"),
    ].join(" · ");
    const privacy = document.createElement("p");
    privacy.textContent = tr(
      "لن تُرسل الملفات أو الأسماء أو المعرّفات. المخزون من المصدر قبل الحركات المحلية. اختيارك يستبدل التقارير المحفوظة.",
      "Files, names and identifiers stay local. Stock uses source balances before local movements. This replaces the saved reports.",
    );
    dialog.append(title, note, privacy);
    for (const [value, label] of [
      ["sales", tr("حفظ ملخص المبيعات", "Save sales summary")],
      ["stock", tr("حفظ ملخص المخزون", "Save stock summary")],
      ["both", tr("حفظ التقريرين", "Save both reports")],
      ["", tr("إلغاء", "Cancel")],
    ] as const) {
      const allowed = savable(s);
      if (
        ((value === "sales" || value === "both") && !allowed.sales) ||
        ((value === "stock" || value === "both") && !allowed.stock)
      )
        continue;
      const button = document.createElement("button");
      button.textContent = label;
      button.style.cssText =
        "display:block;width:100%;margin-top:9px;min-height:44px";
      button.onclick = () => dialog.close(value);
      dialog.append(button);
    }
    dialog.onclose = () => {
      dialog.remove();
      const v = dialog.returnValue;
      if (v === "sales" || v === "stock" || v === "both") resolve(v);
      else reject(Error("422"));
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}
function connect() {
  if (mounted) return;
  mounted = true;
  mountCloud({
    async capture() {
      const read = latest;
      const s = read?.();
      if (!s || !s.all.length) {
        throw new CloudNotice(
          tr(
            "افتح فترة حساب صالحة من قياس الفرق لحفظ مجاميع التقرير فقط.",
            "Open a valid calculation window in Impact to save report totals only.",
          ),
        );
      }
      const allowed = savable(s);
      if (!allowed.sales && !allowed.stock)
        throw new CloudNotice(
          tr(
            "ملفك لا يحتوي على رقم الطلب والمرتجعات أو رصيد المخزون، فلا يمكن حفظ تقرير صحيح.",
            "Your file lacks order numbers and returns, or stock balances, so no accurate report can be saved.",
          ),
        );
      const selection = await choose(s);
      if (
        latest !== read ||
        read?.()?.start !== s.start ||
        read?.()?.days !== s.days
      )
        throw Error("422");
      return captureReport(s, selection);
    },
    async restore(state) {
      const { saved } = await import("./reportSchema.ts");
      localStorage.setItem(key, JSON.stringify(saved.parse(state)));
    },
    reset() {
      localStorage.removeItem(key);
    },
    summary() {
      return tr(
        "استخدم الاستعادة لعرض التقرير هنا.",
        "Restore to view the saved report here.",
      );
    },
  });
}
export function CloudReports({
  historical,
  scope,
  ready,
  t,
  fmt,
}: {
  scope: Scope;
  historical?: "blocked" | "cutoff";
  ready: boolean;
  t: T;
  fmt: (v: number | null) => string;
}) {
  const [copy, setCopy] = useState<SavedReport | null>(null);
  useEffect(() => {
    async function readCopy() {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const { saved } = await import("./reportSchema.ts");
      setCopy(saved.parse(JSON.parse(raw)));
    }
    void readCopy().catch(() => setCopy(null));
  }, []);
  useEffect(() => {
    latest = ready
      ? () => {
          if (!historical) return scope;
          if (historical === "blocked") return null;
          const q = new URLSearchParams(location.search);
          const cut = q.get("cut") || "",
            days = Number(q.get("days"));
          if (![7, 14, 30].includes(days) || !/^20\d\d-\d\d-\d\d$/.test(cut))
            return null;
          const start = shift(cut, 1 - days);
          const windowLines = scope.all.filter(
            (l) => l.date >= start && l.date <= cut,
          );
          if (new Set(windowLines.map((l) => l.date)).size !== days)
            return null;
          return {
            ...scope,
            start,
            days,
            lines: windowLines.filter((l) => l.status === "paid"),
          };
        }
      : null;
    if (ready) connect();
    return () => {
      latest = null;
    };
  }, [ready, scope, historical]);
  if (!copy) return null;
  const pct = (v: number | null) => (v === null ? "—" : v + "%");
  return (
    <details style={{ marginBottom: 16 }}>
      <summary
        style={{ cursor: "pointer", color: "var(--blue)", paddingBlock: 10 }}
      >
        {t("تقارير مستعادة", "Restored reports")} · {copy.filters.currency} ·{" "}
        {copy.filters.days} {t("يوم", "days")}
      </summary>
      <section>
        <p>
          {copy.source === "demo"
            ? t("عينة تجريبية", "Demo data")
            : t("مجاميع مجهولة", "Anonymous totals")}{" "}
          ·{" "}
          {t(
            "لقطة مستقلة عن الفلاتر والملف الحالي. إعادة ضبط التجربة السحابية تزيل هذه اللقطة فقط من جهازك.",
            "Separate from current filters and data. Cloud reset removes only this snapshot from your device.",
          )}
        </p>
        {copy.reports.map((r) => (
          <div key={r.type}>
            <h3>
              {r.type === "sales"
                ? t("المبيعات", "Sales")
                : t(
                    "المخزون قبل الحركات المحلية",
                    "Stock before local movements",
                  )}
            </h3>
            <dl
              style={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(auto-fit,minmax(min(100%,155px),1fr))",
                gap: 14,
              }}
            >
              {(r.type === "sales"
                ? [
                    [t("صافي المبيعات", "Net sales"), fmt(r.sales)],
                    [t("الطلبات", "Orders"), r.orders],
                    [t("متوسط السلة", "Average order"), fmt(r.average)],
                    [t("الربح الإجمالي", "Gross profit"), fmt(r.profit)],
                    [t("الهامش", "Margin"), pct(r.margin)],
                    [t("نسبة المرتجع", "Unit return rate"), pct(r.returnRate)],
                    [t("صافي الوحدات", "Net units"), r.units],
                    [t("التكلفة", "Cost"), fmt(r.cost)],
                  ]
                : [
                    [t("الأصناف", "Products"), r.products],
                    [t("الرصيد", "On hand"), r.onHand],
                    [t("بحاجة للتوريد", "Need replenishment"), r.low],
                    [
                      t("نسبة الأصناف الناقصة", "Products short"),
                      pct(r.lowRate),
                    ],
                    [t("الوحدات المقترحة", "Suggested units"), r.suggested],
                  ]
              ).map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd
                    style={{
                      margin: 0,
                      fontWeight: 700,
                      overflowWrap: "anywhere",
                    }}
                  >
                    <bdi>{value}</bdi>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </section>
    </details>
  );
}
