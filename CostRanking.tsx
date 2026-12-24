import { ArrowUpRight, BadgePercent } from "lucide-react";
import { useMemo, useState } from "react";
import { costFocus } from "./costFocus";
import type { Line } from "./domain";
import { ProductLabel, useTitle } from "./productNames";
import type { T } from "./ui";
import "./costRanking.css";

export const cuts = { least: 1, most: 30, start: 5 };
export function CostFocus({
  products,
  currency,
  percent,
  adjust,
  threshold,
  t,
  fmt,
  pct,
  simulate,
  addCosts,
}: {
  products: Map<string, Line[]>;
  currency: string;
  percent: number;
  adjust: (n: number) => void;
  threshold: number;
  t: T;
  fmt: (n: number) => string;
  pct: (n: number | null) => string;
  simulate: (sku: string, cost: number) => void;
  addCosts: () => void;
}) {
  const [all, showAll] = useState(false);
  const title = useTitle();
  const { rows, unknown } = useMemo(
    () => costFocus(products, percent),
    [products, percent],
  );
  const best = rows[0];
  const visible = all ? rows : rows.slice(0, 5);
  return (
    <section className="costFocus">
      <div className="cfHead">
        <h2>
          <BadgePercent />
          {t(
            "أين يفيدك خفض التكلفة أكثر؟",
            "Where would a lower cost help most?",
          )}
        </h2>
        {best && (
          <label className="cfCut">
            <span>{t("خفض تكلفة القطعة", "Unit cost cut")}</span>
            <input
              type="range"
              dir="ltr"
              min={cuts.least}
              max={cuts.most}
              value={percent}
              aria-valuetext={percent + "%"}
              onChange={(e) => adjust(+e.target.value)}
            />
            <output dir="ltr">{percent}%</output>
          </label>
        )}
      </div>
      {!best ? (
        unknown ? (
          <div className="cfEmpty">
            <p>
              {t(
                "لا يمكن ترتيب المنتجات لأن تكلفة القطعة غير معروفة. لا نفترض أن التكلفة صفر.",
                "Products cannot be ranked because unit costs are unknown. We never assume a cost of zero.",
              )}
            </p>
            <button className="primary" onClick={addCosts}>
              {t("استيراد ملف فيه التكلفة", "Import a file with costs")}
            </button>
          </div>
        ) : (
          <p>
            {t(
              "لا توجد وحدات مباعة في هذه الفترة.",
              "No units sold in this period.",
            )}
          </p>
        )
      ) : (
        <>
          <p className="cfAnswer" aria-live="polite">
            {best.gain > 0 ? (
              <>
                {t("ابدأ بـ", "Start with")} <b>{title(best.sku)}</b>
                {t("، خفض متوسط تكلفتها من ", ": cutting its average cost from ")}
                <bdi dir="ltr">{fmt(best.cost)}</bdi> {t("إلى", "to")}{" "}
                <bdi dir="ltr">
                  {fmt(best.target)} {currency}
                </bdi>{" "}
                {t("للقطعة يزيد ربح الفترة", "per unit adds")}{" "}
                <strong dir="ltr">
                  {fmt(best.gain)} {currency}
                </strong>
                {t(".", " to this period's profit.")}
              </>
            ) : (
              t(
                "هذا الخفض أقل من هللة للقطعة. زد النسبة.",
                "This cut is under one minor unit per item. Increase it.",
              )
            )}
          </p>
          <div className="cfColumns" aria-hidden="true">
            <span>{t("المنتج", "Product")}</span>
            <span>{t("الوحدات المباعة", "Units sold")}</span>
            <span>{t("الهامش الآن وبعد الخفض", "Margin now and after")}</span>
            <span>{t("زيادة الربح", "Profit gained")}</span>
          </div>
          <ol>
            {visible.map((r) => (
              <li key={r.sku}>
                <button
                  data-sku={r.sku}
                  onClick={() => simulate(r.sku, r.target)}
                >
                  <span className="cfName">
                    <ProductLabel sku={r.sku} />
                  </span>
                  <span className="cfUnits">
                    <small>{t("الوحدات المباعة", "Units sold")} </small>
                    <b>{r.units}</b>
                  </span>
                  <span className="cfMargin">
                    <small>{t("الهامش", "Margin")} </small>
                    <span dir="ltr">
                      <b
                        className={
                          r.margin !== null && r.margin < threshold ? "bad" : ""
                        }
                      >
                        {pct(r.margin)}
                      </b>{" "}
                      → {pct(r.after)}
                    </span>
                  </span>
                  <span className="cfGain">
                    <small>{t("زيادة الربح", "Profit gained")} </small>
                    <strong dir="ltr">
                      +{fmt(r.gain)} <small>{currency}</small>
                    </strong>
                    <i aria-hidden="true">
                      <i
                        style={{
                          width: (best.gain ? (r.gain * 100) / best.gain : 0) + "%",
                        }}
                      />
                    </i>
                  </span>
                  <span className="cfOpen">
                    {t("جرّب", "Simulate")}
                    <ArrowUpRight />
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <div className="cfFoot">
            <small>
              {t(
                "الحساب يفترض ثبات الوحدات والسعر والخصم في الفترة المختارة، ولا يتوقع الطلب. الوحدات بعد خصم المرتجع.",
                "Assumes the same units, price and discounts in the selected period. No demand forecast. Units exclude returns.",
              )}
              {unknown > 0 && (
                <>
                  {" "}
                  <b>
                    {t(
                      "منتجات خارج الترتيب لنقص تكلفتها:",
                      "Left out because a cost is missing:",
                    )}{" "}
                    {unknown}
                  </b>
                </>
              )}
            </small>
            {rows.length > 5 && (
              <button aria-expanded={all} onClick={() => showAll(!all)}>
                {all
                  ? t("عرض أعلى 5", "Show top 5")
                  : t("عرض كل المنتجات", "Show all products")}{" "}
                {!all && <bdi>({rows.length})</bdi>}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
