import { useMemo, useState } from "react";
import { Download, Undo2 } from "lucide-react";
import { customerReturns, returnsCsv, type ReturnRow } from "./customerReturns";
import { useReview } from "./useReview";
import { local } from "./catalogNames";
import type { Line } from "./domain";
import type { T } from "./ui";
import "./returnsInsights.css";
type Props = {
  all: Line[];
  store: string;
  currency: string;
  start: string;
  end: string;
  demo: boolean;
  scope: string;
  refs: Map<string, string>;
  t: T;
  fmt: (n: number | null) => string;
  download: (rows: ReturnType<typeof returnsCsv>, name: string) => void;
};
export function ReturnsInsights({
  all,
  store,
  currency,
  start,
  end,
  demo,
  scope,
  refs,
  t,
  fmt,
  download,
}: Props) {
  const report = useMemo(
    () => customerReturns(all, store, currency, start, end),
    [all, store, currency, start, end],
  );
  const { picked, change, blocked, error, undo, busy } = useReview(
    scope,
    "returns1",
  );
  const [sort, order] = useState("returned"),
    [filter, choose] = useState("all"),
    [query, find] = useState(""),
    [limit, more] = useState(40);
  const label = (s?: string) => (!s ? "" : demo ? local(s, t) : s);
  const { current, prior, previous, through, covered, days, delta } = report;
  const pct = (n: number | null) => (n === null ? "—" : n.toFixed(2) + "%");
  const difference = (n: number | null) =>
    n === null ? "—" : (n > 0 ? "+" : "") + n.toFixed(2);
  const fraction = (m: ReturnRow["current"]) =>
    m.units ? (
      <bdi dir="ltr">
        {m.returned.toLocaleString("en")} / {m.units.toLocaleString("en")}
      </bdi>
    ) : (
      t("لا مبيعات", "No sales")
    );
  const list = useMemo(() => {
    const score = (r: ReturnRow) =>
      sort === "change"
        ? r.delta
        : sort === "rate"
          ? r.current.rate
          : sort === "value"
            ? r.current.value
            : r.current.returned;
    return report.rows
      .map((r) => ({ ...r, ref: refs.get(JSON.stringify([store, r.sku]))! }))
      .sort(
        (a, b) =>
          (score(b) ?? -Infinity) - (score(a) ?? -Infinity) ||
          b.current.units - a.current.units ||
          a.sku.localeCompare(b.sku),
      );
  }, [report, refs, store, sort]);
  const term = query.toLowerCase().trim();
  const visible = list.filter(
    (r) =>
      (filter === "all" ||
        (filter === "returned"
          ? r.current.returned > 0
          : filter === "up"
            ? (r.delta ?? 0) > 0
            : picked.has(r.ref))) &&
      (!term ||
        [r.sku, r.name, r.variant, label(r.name), label(r.variant)].some((s) =>
          s?.toLowerCase().includes(term),
        )),
  );
  const review = t("المتابعة", "Watchlist");
  const value = t("قيمة المرتجع قبل الخصم", "Gross return value");
  const pp = t("نقطة مئوية", "pp");
  const missing = t("لا مقارنة", "Not comparable");
  const headers = [
    t("المنتج", "Product"),
    t("الحالية", "Current"),
    t("السابقة", "Previous"),
    t("الفرق", "Change") + " · " + pp,
    value + " · " + currency,
  ];
  const reset = () => {
    choose("all");
    find("");
    more(40);
  };
  return (
    <div className="cr" data-testid="returns-insights-results">
      <section className="crSummary">
        <div className="row between">
          <h2>{t("مرتجعات العملاء", "Customer returns")}</h2>
          <small>
            {t("حسب تاريخ الطلب", "By order date")} · {currency}
          </small>
        </div>
        <div className="crPeriods">
          {[current, prior].map((m, i) => (
            <div key={i} className="crRate">
              <strong>{headers[i + 1]}</strong>
              <bdi dir="ltr">
                {i ? previous : start} → {i ? through : end}
              </bdi>
              <div className="crFigure">
                <strong dir="ltr">{pct(m.rate)}</strong>{" "}
                <span>{fraction(m)}</span>
              </div>
              <small>
                {t("أيام بسجلات", "Days recorded")}{" "}
                <bdi dir="ltr">
                  {covered[i]} / {days}
                </bdi>
              </small>
              <div className="crTrack" aria-hidden="true">
                <div style={{ width: (covered[i] * 100) / days + "%" }} />
              </div>
            </div>
          ))}
          <div className="crValue">
            <span>{value}</span>
            <strong>
              <bdi dir="ltr">
                {current.value === null
                  ? "—"
                  : fmt(current.value) + " " + currency}
              </bdi>
            </strong>
            <span>
              {delta === null ? (
                missing
              ) : (
                <>
                  {t("الفرق", "Change")}{" "}
                  <bdi dir="ltr">{difference(delta)}</bdi> {pp}
                </>
              )}
            </span>
          </div>
        </div>
        <p>
          {t(
            "النسبة = الوحدات المرتجعة ÷ كل الوحدات المدفوعة قبل الإرجاع. لا تشمل الملغى أو إرجاع المورد.",
            "Rate = returned units / all paid units before returns. Cancellations and supplier returns are excluded.",
          )}
        </p>
        {!report.complete && (
          <p className="crWarning" role="status">
            {t(
              "السجل غير مكتمل. نعرض المبيعات المرصودة فقط ونحجب فرق النسب.",
              "History is incomplete. Only recorded sales are shown. Rate comparisons are unavailable.",
            )}
          </p>
        )}
        <details>
          <summary>
            {t(
              "كيف تُحسب القيمة والفترة؟",
              "How are value and dates calculated?",
            )}
          </summary>
          <p>
            {t(
              "تُنسب المرتجعات إلى يوم الطلب لغياب تاريخ الإرجاع. نقارن بالفترة السابقة مباشرة وبنفس عدد الأيام. قد تتغير النسبة مع وصول مرتجعات جديدة. عند غياب مبيعات مدفوعة لا توجد نسبة.",
              "Returns are assigned to the order date because return dates are unavailable. The previous period has the same length and immediately precedes the selection. Rates can change as returns arrive. No paid units means no rate.",
            )}
          </p>
          <p>
            {t(
              "القيمة = الكمية المرتجعة × سعر الوحدة المسجّل قبل الخصم. لا تمثّل مبلغًا مستردًا. لا نقدّر سعرًا مفقودًا أو نخصم تكلفة المورد.",
              "Gross value uses returned units × recorded unit price before discounts. It is not a refund amount. Missing prices are not estimated and supplier costs are excluded.",
            )}
          </p>
        </details>
      </section>
      <section className="crList">
        <div className="crTools">
          <input
            type="search"
            value={query}
            placeholder={t("الاسم أو الرمز", "Name or SKU")}
            aria-label={t("بحث المنتجات", "Search products")}
            onChange={(e) => {
              find(e.target.value);
              more(40);
            }}
          />
          <select
            aria-label={t("ترشيح", "Filter")}
            value={filter}
            onChange={(e) => {
              choose(e.target.value);
              more(40);
            }}
          >
            <option value="all">{t("كل المنتجات", "All products")}</option>
            <option value="returned">{t("بها مرتجعات", "Returned")}</option>
            <option value="up">{t("ارتفعت النسبة", "Rate increased")}</option>
            <option value="watch">
              {review} ({picked.size})
            </option>
          </select>
          <select
            aria-label={t("ترتيب", "Sort")}
            value={sort}
            onChange={(e) => {
              order(e.target.value);
              more(40);
            }}
          >
            <option value="returned">
              {t("الأكثر إرجاعًا", "Most returns")}
            </option>
            <option value="rate">{t("أعلى نسبة", "Highest rate")}</option>
            <option value="change">
              {t("أكبر ارتفاع", "Largest increase")}
            </option>
            <option value="value">{t("أعلى قيمة", "Highest value")}</option>
          </select>
          <button
            disabled={blocked || !undo}
            onClick={() => undo && change(undo, true)}
          >
            <Undo2 />
            {t("تراجع", "Undo")}
          </button>
          <button
            className="primary"
            disabled={!visible.length || (filter === "watch" && blocked)}
            onClick={() =>
              download(returnsCsv(report, visible), "customer-returns")
            }
          >
            <Download /> CSV ({visible.length})
          </button>
        </div>
        <small role="status">
          {busy
            ? t("جارٍ الحفظ…", "Saving…")
            : t(
                "حدّد المنتج لمتابعته على هذا الجهاز. يشمل CSV كل نتائج الترشيح.",
                "Check products to watch locally. CSV includes all matching rows.",
              )}
        </small>
        {error && (
          <div role="alert">
            {t(
              "تغيّرت المتابعة أو تعذّر حفظها.",
              "Watchlist changed or unavailable.",
            )}
            <button onClick={() => location.reload()}>
              {t("إعادة التحميل", "Reload")}
            </button>
          </div>
        )}
        {!visible.length ? (
          <div className="crEmpty">
            <p>
              {!list.length
                ? t(
                    "لا توجد طلبات مدفوعة في الفترتين. غيّر الفترة.",
                    "No paid orders in either period. Change the dates.",
                  )
                : filter === "watch" && !term
                  ? t(
                      "لا توجد منتجات متابعة في هاتين الفترتين.",
                      "No watched products in these periods.",
                    )
                  : t("لا نتائج مطابقة.", "No matching products.")}
            </p>
            {!!list.length && (
              <button onClick={reset}>{t("عرض الكل", "Show all")}</button>
            )}
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                {headers.map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.slice(0, limit).map((r) => (
                <tr key={r.ref} className={picked.has(r.ref) ? "crPicked" : ""}>
                  <td>
                    <label>
                      <input
                        type="checkbox"
                        checked={picked.has(r.ref)}
                        disabled={blocked}
                        onChange={() => {
                          const next = new Set(picked);
                          if (!next.delete(r.ref)) next.add(r.ref);
                          change([...next]);
                        }}
                      />
                      <span>
                        <bdi>{label(r.name) || r.sku}</bdi>
                        <small>
                          {r.name && <bdi>{r.sku}</bdi>} {label(r.variant)}
                        </small>
                      </span>
                    </label>
                  </td>
                  {[r.current, r.prior].map((m, i) => (
                    <td key={i} data-heading={headers[i + 1]}>
                      <strong dir="ltr">{pct(m.rate)}</strong>
                      <small>{fraction(m)}</small>
                    </td>
                  ))}
                  <td data-heading={headers[3]}>
                    <span
                      className={
                        r.delta === null
                          ? ""
                          : r.delta > 0
                            ? "crUp"
                            : r.delta < 0
                              ? "crDown"
                              : ""
                      }
                      dir="ltr"
                    >
                      {difference(r.delta)}
                    </span>
                  </td>
                  <td data-heading={headers[4]}>
                    <bdi>
                      {r.current.value === null ? "—" : fmt(r.current.value)}
                    </bdi>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {visible.length > limit && (
          <button onClick={() => more(limit + 40)}>
            {t("المزيد", "Show more")}
          </button>
        )}
      </section>
    </div>
  );
}
