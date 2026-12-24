import { useTitle } from "./productNames";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Download, Undo2, Truck, CalendarDays } from "lucide-react";
import { allocate, validDelay, type Resource } from "./priorities";
import { storeDay, type Book } from "./supply";
import { shift } from "./domain";
import type { T } from "./ui";
import "./shipment.css";

export type Shipment = {
  id: string;
  ref: string;
  qty: number;
  ordered: number;
  date: string;
  rev: number;
  today: string;
};
type Props = {
  simulation: Shipment;
  book: Book;
  plan: ReturnType<typeof allocate>;
  resources: Resource[];
  zone: string;
  now: number;
  include: boolean;
  protect: boolean;
  t: T;
  sku: (ref: string) => string;
  store: string;
  currency: string;
  demo: boolean;
  fingerprint: string;
  download: (v: (string | number | null)[][], label?: string) => void;
  verifyBook: (rev: number) => Promise<boolean>;
  back: () => void;
};
type Source = { id: string; date: string; qty: number };
const sources = (v: Source[]) =>
  v.map((s) => s.id + " · " + s.date + " × " + s.qty).join(" / ") || "—";
const signed = (n: number) => (n > 0 ? "+" + n : String(n));
export function ShipmentPreview({
  simulation: s,
  book,
  plan,
  resources,
  zone,
  now,
  include,
  protect,
  t,
  sku,
  store,
  currency,
  demo,
  fingerprint,
  download,
  verifyBook,
  back,
}: Props) {
  const productTitle = useTitle();
  const [date, setDate] = useState(() => shift(s.date, 1)),
    [omit, exclude] = useState(false),
    [expired, expire] = useState(false);
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: "start" });
  }, []);
  useEffect(() => {
    let active = true;
    async function check() {
      try {
        if (
          storeDay(Date.now(), zone) !== s.today ||
          !(await verifyBook(s.rev))
        ) {
          if (active) expire(true);
        }
      } catch {
        if (active) expire(true);
      }
    }
    const id = setInterval(check, 2500);
    window.addEventListener("focus", check);
    return () => {
      active = false;
      clearInterval(id);
      window.removeEventListener("focus", check);
    };
  }, [s, verifyBook, zone]);
  const stale = expired || book.rev !== s.rev || plan.today !== s.today;
  const valid = omit || validDelay(s.date, date);
  const after =
    !stale && valid
      ? allocate(
          book,
          book.targets ?? [],
          resources,
          zone,
          include,
          protect,
          now,
          { ref: s.ref, id: s.id, date: omit ? null : date },
        )
      : null;
  const comparisons =
    after?.results.map((g, i) => {
      const old = plan.results[i],
        a = old.lines.find((l) => l.ref === s.ref),
        b = g.lines.find((l) => l.ref === s.ref);
      return { old, g, a, b, diff: g.gap - old.gap };
    }) ?? [];
  const worse = comparisons.filter((c) => c.diff > 0).length,
    better = comparisons.filter((c) => c.diff < 0).length;
  const dates = Array.from(
    new Set(
      plan.results
        .filter(
          (g) =>
            g.due && g.lines.some((l) => l.ref === s.ref && g.due >= s.date),
        )
        .map((g) => g.due),
    ),
  ).sort();
  async function exportComparison() {
    if (!after) return;
    try {
      if (
        !(await verifyBook(s.rev)) ||
        storeDay(Date.now(), zone) !== s.today ||
        !panel.current
      ) {
        expire(true);
        return;
      }
    } catch {
      expire(true);
      return;
    }
    download(
      [
        [
          "mode",
          "source",
          "fingerprint",
          "store",
          "currency",
          "timezone",
          "asOf",
          "revision",
          "inboundIncluded",
          "safetyProtected",
          "shipment",
          "affectedSku",
          "ordered",
          "received",
          "remaining",
          "originalETA",
          "scenario",
          "simulatedETA",
          "priority",
          "target",
          "due",
          "sku",
          "required",
          "stock",
          "inboundBefore",
          "inboundAfter",
          "sourcesBefore",
          "sourcesAfter",
          "lineGapBefore",
          "lineGapAfter",
          "targetGapBefore",
          "targetGapAfter",
          "targetGapChange",
          "bundlesBefore",
          "bundlesAfter",
        ],
        ...comparisons.flatMap(({ old, g, diff }, i) =>
          g.lines.map((l, j) => {
            const prev = old.lines[j];
            return [
              "SIMULATION_ONLY",
              demo ? "demo" : "import",
              fingerprint,
              store,
              currency,
              zone,
              s.today,
              s.rev,
              +include,
              +protect,
              s.id,
              sku(s.ref),
              s.ordered,
              s.ordered - s.qty,
              s.qty,
              s.date,
              omit ? "excluded" : "delayed",
              omit ? "" : date,
              i + 1,
              g.name,
              g.due,
              sku(l.ref),
              l.required,
              l.stock,
              prev.incoming,
              l.incoming,
              JSON.stringify(prev.sources),
              JSON.stringify(l.sources),
              prev.gap,
              l.gap,
              old.gap,
              g.gap,
              diff,
              old.covered,
              g.covered,
            ];
          }),
        ),
      ],
      "shipment-simulation-only",
    );
  }
  return (
    <section className="prior ship" ref={panel} tabIndex={-1}>
      <div className="shipHead">
        <h2>{t("أثر تأخّر الشحنة", "Shipment delay")}</h2>
        <button className="shipBack" onClick={back}>
          <Undo2 />
          {t("العودة للأصل", "Reset")}
        </button>
      </div>
      {stale ? (
        <div role="alert" className="shipStale">
          {t(
            "تغيّر الدفتر أو يوم المتجر، أو تعذّر التحقق. أُوقفت المقارنة. ارجع للأصل وافتح البند مجددًا.",
            "Ledger or store day changed, or verification failed. Comparison stopped. Restore the original and reopen the line.",
          )}
        </div>
      ) : (
        <>
          <div className="shipBand">
            <Truck />
            <strong>
              <bdi>
                {s.id} · {productTitle(sku(s.ref))}
              </bdi>
            </strong>
            <span>
              <bdi>
                {store} · {currency}
              </bdi>
            </span>
            <b>{t("محاكاة فقط", "Simulation only")}</b>
          </div>
          <div className="shipSetup">
            <div>
              <div className="shipStats">
                {[
                  [t("المطلوب", "Ordered"), s.ordered],
                  [t("المستلم", "Received"), s.ordered - s.qty],
                  [t("المتبقي", "Remaining"), s.qty],
                ].map(([label, n]) => (
                  <div key={label}>
                    {label}
                    <strong>{n}</strong>
                  </div>
                ))}
              </div>
              <div className="shipBase">
                <CalendarDays />
                <span>
                  {t("الأصلي", "Original")} <bdi>{s.date}</bdi>
                </span>
                <span className="shipNew">
                  {t("المفترض", "Simulated")}{" "}
                  <bdi>
                    {omit ? t("مستبعد", "Excluded") : valid ? date : "—"}
                  </bdi>
                </span>
              </div>
              <small>
                {t("أمان محمي", "Protected stock")}{" "}
                {plan.pools.get(s.ref)?.buffer} · {t("الوارد", "Inbound")}{" "}
                {include ? t("محتسب", "included") : t("مستبعد", "off")}
              </small>
            </div>
            <div>
              <label className="shipDate">
                {t("وصول مفترض", "Assumed arrival")}
                <input
                  type="date"
                  min={shift(s.date, 1)}
                  value={omit ? "" : date}
                  disabled={omit}
                  aria-invalid={!valid}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              {!valid && (
                <small role="alert">
                  {t("اختر يومًا بعد", "Choose a date after")}{" "}
                  <bdi>{s.date}</bdi>
                </small>
              )}
              <div className="shipButtons">
                <button
                  className="shipDay"
                  onClick={() => {
                    exclude(false);
                    setDate(shift(s.date, 1));
                  }}
                >
                  {t("تأخير يوم", "Delay one day")}
                </button>
                {dates.length > 0 && dates.at(-1)! > s.date && (
                  <button
                    className="shipLimit"
                    onClick={() => {
                      exclude(false);
                      setDate(shift(dates.at(-1)!, 1));
                    }}
                  >
                    {t("بعد آخر موعد للصنف", "Past last deadline")}
                  </button>
                )}
              </div>
              <label className="shipOmit">
                <input
                  type="checkbox"
                  checked={omit}
                  onChange={(e) => exclude(e.target.checked)}
                />
                {t("استبعاد المتبقي من التوقع", "Exclude remaining units")}
              </label>
            </div>
          </div>
          {!include && (
            <p className="shipStale">
              {t(
                "احتساب الوارد معطّل في الأصل. لن تتغير النتائج.",
                "Inbound is off in the original plan. Results will not change.",
              )}
            </p>
          )}
          {after && (
            <>
              <div className="shipTotals" aria-live="polite">
                <span>
                  {t("إجمالي العجز", "Total shortage")}{" "}
                  <bdi dir="ltr">
                    {plan.short} → {after.short}
                  </bdi>
                </span>
                <span className="shipLoss">
                  {t("متضرر", "Worse off")} {worse}
                </span>
                <span className="shipGain">
                  {t("مستفيد", "Better off")} {better}
                </span>
                <button className="shipCsv primary" onClick={exportComparison}>
                  <Download />
                  {t("محاكاة CSV", "Simulation CSV")}
                </button>
              </div>
              <p>
                {worse > 0 && better > 0 && plan.short === after.short && (
                  <strong className="shipRedistributed">
                    {t(
                      "تغيّر توزيع العجز وبقي الإجمالي ثابتًا. ",
                      "Shortage shifted between goals. Total unchanged. ",
                    )}
                  </strong>
                )}
                {t(
                  "العجز للهدف كاملًا والوارد للصنف المحدد.",
                  "Shortage per goal · Inbound for the selected item.",
                )}
              </p>
              {comparisons.map(({ old, g, a, b, diff }, i) => (
                <article className="shipGoal" key={g.id}>
                  <div className="shipName">
                    <strong>
                      {i + 1} · <bdi>{g.name}</bdi>
                    </strong>
                    <bdi>{g.due || t("بلا موعد", "Undated")}</bdi>
                  </div>
                  <div className="shipGap">
                    <span>
                      {t("العجز قبل وبعد", "Shortage before / after")}
                    </span>
                    <strong dir="ltr">
                      {old.gap} → {g.gap}
                    </strong>
                    <bdi
                      className={
                        diff > 0 ? "shipLoss" : diff < 0 ? "shipGain" : ""
                      }
                    >
                      {diff > 0
                        ? t("متضرر", "Worse off")
                        : diff < 0
                          ? t("مستفيد", "Better off")
                          : t("ثابت", "Unchanged")}{" "}
                      <bdi dir="ltr">{signed(diff)}</bdi>
                    </bdi>
                  </div>
                  <div className="shipCovers">
                    {t("باقات مكتملة", "Complete bundles")}
                    <strong dir="ltr">
                      {old.covered} → {g.covered}
                    </strong>
                  </div>
                  <div className="shipSources">
                    {a && b ? (
                      <>
                        <div>
                          {t("الوارد الأصلي", "Original inbound")}{" "}
                          <bdi>{sources(a.sources)}</bdi>
                        </div>
                        <div>
                          {t("الوارد المفترض", "Simulated inbound")}{" "}
                          <bdi>{sources(b.sources)}</bdi>
                        </div>
                      </>
                    ) : (
                      t("لا يستخدم هذا الصنف", "Does not use this item")
                    )}
                  </div>
                </article>
              ))}
            </>
          )}
          <p>
            {t(
              "مؤقتة فقط. لا تغيّر الاستلام أو الأوامر أو كميات الشراء.",
              "Temporary only. Receipts, orders and purchase quantities stay unchanged.",
            )}
          </p>
        </>
      )}
    </section>
  );
}
