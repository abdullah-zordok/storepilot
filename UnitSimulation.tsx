import { ProductLabel } from "./productNames";
import { useState } from "react";
import { CheckCircle2, RotateCcw, Target } from "lucide-react";
import { Impact } from "./features";
import { type Line, summary } from "./domain";
import { basisPoints, minimumPrice, unitMoney, meets } from "./margin";
import type { T } from "./ui";
import "./margin.css";
type Props = {
  items: Line[];
  currency: string;
  sku: string;
  // Offered by the ranking on the overview. Still editable here.
  startCost?: number;
  t: T;
  fmt: (n: number | null) => string;
  pct: (n: number | null) => string;
};
const fixed = (v: number) => (v / 100).toFixed(2);
export function UnitSimulation({ items, currency, sku, startCost, t, fmt, pct }: Props) {
  const [cost, setCost] = useState(startCost === undefined ? "" : fixed(startCost)),
    [price, setPrice] = useState(""),
    [goal, target] = useState(""),
    [backup, remember] = useState<string | null>(null);
  const actual = summary(items);
  if (!actual.units)
    return (
      <section className="noNet" role="status">
        {t(
          "لا توجد وحدات صافية لهذا الصنف في الفترة. اختر فترة أخرى.",
          "No retained units for this item. Select a different period.",
        )}
      </section>
    );
  const c = cost ? unitMoney(cost, actual.units, true) : undefined;
  const p = price ? unitMoney(price, actual.units) : undefined;
  const bp = basisPoints(goal);
  const manual =
    c === null || p === null ? null : summary(items, { price: p, cost: c });
  const solution = goal && c !== null ? minimumPrice(items, bp, c) : null;
  const quote = solution && "price" in solution ? solution : null;
  const adopted = backup !== null;
  const shown = quote?.result ?? manual;
  const change =
    quote && p !== null && p !== undefined ? quote.price - p : null;
  const issue =
    c === null
      ? t(
          "أدخل تكلفة من صفر إلى 999999.99 بمنزلتين عشريتين كحد أقصى.",
          "Use a cost from 0 to 999999.99 with up to two decimals.",
        )
      : solution && "error" in solution
        ? {
            invalid: t(
              "أدخل هامشًا من 0 إلى 100 بمنزلتين عشريتين كحد أقصى.",
              "Enter 0 to 100 with up to two decimal places.",
            ),
            impossible: t(
              "لا يمكن بلوغ 100% بتكلفة موجبة.",
              "A positive cost makes 100% unattainable.",
            ),
            limit: t(
              "الناتج يتجاوز نطاق الدقة. خفّض الهدف.",
              "Result exceeds safe precision. Lower the target.",
            ),
            missing: t(
              "تنقص تكلفة بعض الوحدات. أدخل تكلفة افتراضية للحساب.",
              "Some unit costs are missing. Enter a simulated cost.",
            ),
            empty: t("لا توجد وحدات صافية.", "No net units."),
          }[solution.error]
        : null;
  function revert() {
    if (backup !== null) setPrice(backup);
    remember(null);
  }
  function reset() {
    setCost("");
    setPrice("");
    target("");
    remember(null);
  }
  const scenarios = [
    { label: t("فعلي", "Actual"), data: actual, kind: "history" },
    ...(manual
      ? [{ label: t("محاكاة", "Simulation"), data: manual, kind: "manual" }]
      : []),
    ...(quote && !adopted
      ? [
          {
            label: t("عند أقل سعر", "Minimum"),
            data: quote.result,
            kind: "minimum",
          },
        ]
      : []),
  ];
  return (
    <section className="marginLab">
      <div className="mlHead">
        <h2>
          {t("محاكاة الوحدة", "Unit simulator")} · <ProductLabel sku={sku} />
        </h2>
        <button
          className="mlReset"
          aria-label={t("إلغاء المحاكاة", "Reset simulation")}
          onClick={reset}
        >
          <RotateCcw />
          <span>{t("إلغاء المحاكاة", "Reset simulation")}</span>
        </button>
      </div>
      <p>
        {t(
          "الكمية والخصم ثابتان. الحقول الفارغة تستخدم قيم البنود. لا تمثّل المحاكاة توقعًا للطلب.",
          "Fixed units and discounts. Blank fields use actual line values. No demand forecast.",
        )}
      </p>
      <div className="simulate">
        <div className="mlFields">
          <label>
            {t("تكلفة افتراضية", "Simulated cost")}
            <input
              className="mlCost"
              inputMode="decimal"
              dir="ltr"
              aria-invalid={c === null}
              placeholder={t("حسب البند", "Per line")}
              value={cost}
              onChange={(e) => {
                revert();
                setCost(e.target.value);
              }}
            />
          </label>
          <label>
            {t("سعر افتراضي", "Simulated price")}
            <input
              className="mlPrice"
              inputMode="decimal"
              dir="ltr"
              aria-invalid={p === null}
              placeholder={t("حسب البند", "Per line")}
              value={price}
              onChange={(e) => {
                remember(null);
                setPrice(e.target.value);
              }}
            />
          </label>
          <label className="mlGoal">
            {t("هامش الربح المستهدف", "Target gross margin")} %
            <input
              className="mlTarget"
              inputMode="decimal"
              dir="ltr"
              placeholder="25"
              value={goal}
              aria-invalid={!!goal && bp === null}
              onChange={(e) => {
                revert();
                target(e.target.value);
              }}
            />
          </label>
        </div>
        {p === null && (
          <p role="alert">
            {t(
              "أدخل سعرًا غير سالب بمنزلتين عشريتين ضمن نطاق الدقة.",
              "Enter a non-negative price with up to two decimals within safe precision.",
            )}
          </p>
        )}
        <div className="mlQuote" aria-live="polite">
          <div className="mlQuoteTitle">
            <Target />
            {t("أقل سعر للوحدة", "Minimum unit price")} · {currency}
          </div>
          {issue ? (
            <p role="alert">{issue}</p>
          ) : quote ? (
            <>
              <div className="mlAnswer">
                <strong className="mlMin" dir="ltr">
                  {fixed(quote.price)}
                </strong>
                <button
                  className="mlApply primary"
                  onClick={() => {
                    if (adopted) revert();
                    else {
                      remember(price);
                      setPrice(fixed(quote.price));
                    }
                  }}
                >
                  {adopted
                    ? t("تراجع عن النقل", "Undo transfer")
                    : t("نقل للمحاكاة", "Use in simulation")}
                </button>
              </div>
              <div className="mlCheck">
                <CheckCircle2 />
                {t("يحقق الهدف", "Meets target")} ·{" "}
                <bdi>{pct(quote.result.margin)}</bdi>
              </div>
              <div className="mlProof">
                <bdi>
                  {fixed(quote.price - 1)} {currency}
                </bdi>{" "}
                ·{" "}
                {quote.lower.sales <= 0 ? (
                  t("لا يحقق إيرادًا موجبًا", "No positive revenue")
                ) : (
                  <>
                    {t("ينقص صافي المبيعات", "Net sales fall short by")}{" "}
                    <bdi className="mlShortfall">
                      {fixed(quote.shortfall)} {currency}
                    </bdi>
                  </>
                )}
              </div>
              {change !== null && !adopted && (
                <div className="mlDelta">
                  {t("فرق السعر", "Price change")}{" "}
                  <bdi dir="ltr">
                    {change > 0 ? "+" : ""}
                    {fixed(change)} {currency}
                  </bdi>{" "}
                  ·{" "}
                  {meets(manual!, bp!)
                    ? t("مدخلك يفي بالهدف", "Your price meets target")
                    : t("السعر المدخل دون الهدف", "Entered price too low")}
                </div>
              )}
              {adopted && (
                <div className="mlApplied">
                  {t(
                    "نُقل السعر لهذه التجربة فقط.",
                    "Price applied to this scenario only.",
                  )}
                </div>
              )}
            </>
          ) : (
            <p>
              {t(
                "أدخل الهامش لحساب أقل سعر يحققه مع ثبات الخصم.",
                "Enter a margin to find the lowest price with discounts held fixed.",
              )}
            </p>
          )}
        </div>
        <div className="mlImpact">
          {shown && (
            <>
              <strong>
                {quote
                  ? t("أثر أقل سعر مقابل الفعلي", "Minimum price vs actual")
                  : t("المحاكاة مقابل الفعلي", "Simulation vs actual")}
              </strong>
              <Impact
                before={actual.profit}
                after={shown.profit}
                {...{ fmt, t, currency }}
              />
            </>
          )}
          <div className="mlAssumptions">
            {[
              [t("صافي الوحدات", "Net units"), actual.units],
              [t("المرتجع", "Returns"), actual.returns],
              [t("الخصم المتبقي", "Retained discount"), fmt(actual.discount)],
              [
                c !== undefined
                  ? t("تكلفة افتراضية إجمالية", "Total simulated cost")
                  : t("تكلفة البنود", "Line costs"),
                c === null
                  ? "—"
                  : fmt(c === undefined ? actual.cost : c * actual.units),
              ],
            ].map(([k, v]) => (
              <div key={k}>
                {k}
                <bdi>{v}</bdi>
              </div>
            ))}
          </div>
        </div>
      </div>
      {actual.sales <= 0 && (
        <p className="mlNotice">
          {t(
            "لا هامش فعلي دون مبيعات صافية موجبة. الحساب يفترض سعرًا جديدًا.",
            "Historical margin needs positive sales. The scenario assumes a new price.",
          )}
        </p>
      )}
      {manual && manual.sales <= 0 && (
        <p className="mlNotice">
          {t(
            "هامش المحاكاة غير معرّف عند صافي مبيعات صفري أو سالب.",
            "Simulation margin is undefined at zero or negative net sales.",
          )}
        </p>
      )}
      <div className="simulation">
        <table>
          <thead>
            <tr>
              <th>{currency}</th>
              {scenarios.map((s) => (
                <th key={s.kind}>{s.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(
              [
                [t("صافي المبيعات", "Net sales"), "sales"],
                [t("التكلفة", "Cost"), "cost"],
                [t("مجمل الربح", "Gross profit"), "profit"],
                [t("هامش الربح", "Gross margin"), "margin"],
              ] as const
            ).map(([label, k]) => (
              <tr key={k}>
                <th>{label}</th>
                {scenarios.map((s) => (
                  <td key={s.kind} data-case={s.kind}>
                    <bdi>
                      {k === "margin" ? pct(s.data[k]) : fmt(s.data[k])}
                    </bdi>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small>
        {t(
          "التكلفة الفعلية من صافي المبيعات",
          "Actual cost share of net sales",
        )}{" "}
        <bdi>
          {actual.cost === null || actual.sales <= 0
            ? "—"
            : pct((actual.cost * 100) / actual.sales)}
        </bdi>{" "}
        · {currency}
      </small>
    </section>
  );
}
