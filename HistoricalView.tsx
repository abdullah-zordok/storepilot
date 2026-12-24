import { ProductLabel } from "./productNames";
import { useEffect, useState, useRef } from "react";
import { shift, type Line } from "./domain";
import { Grid, type T } from "./ui";
import { daily, type Impact, type Covered } from "./historical";
import "./historical.css";
import { TrialPanel } from "./TrialPanel";
type Props = {
  market: string;
  page: string;
  id?: string;
  all: Line[];
  scope: string;
  currency: string;
  store: string;
  first: string;
  last: string;
  t: T;
  go: (url: string) => void;
  token: (sku: string) => string | undefined;
};
export default function Historical({
  market,
  page,
  id,
  all,
  scope,
  currency,
  store,
  first,
  last,
  t,
  go,
  token,
}: Props) {
  const params = new URLSearchParams(location.search);
  const historyPage = id === "history";
  const initial = params.get("cut") || "";
  const [cut, setCut] = useState(
    initial >= first &&
      initial <= last &&
      Number.isFinite(Date.parse(initial)) &&
      shift(initial, 0) === initial
      ? initial
      : shift(last, -4) < first
        ? first
        : shift(last, -4),
  );
  const [days, setDays] = useState(
    [7, 14, 30].includes(Number(params.get("days")))
      ? Number(params.get("days"))
      : 14,
  );
  const [result, set] = useState<Impact | null>();
  const [reveal, freeze] = useState(false);
  const [item, pick] = useState(
    /^[a-f0-9]{32}$/.test(params.get("item") || "")
      ? params.get("item")!
      : (history.state?.trialItem ?? ""),
  );
  const query = "?cut=" + cut + "&days=" + days;
  const link =
    query +
    "&market=" +
    market +
    (item && market !== "local" ? "&item=" + item : "");
  useEffect(() => {
    const url = location.pathname + link;
    history.replaceState({ ...history.state, trialItem: item }, "", url);
  }, [query, item]);
  const valid = cut >= first && cut <= last;
  const engine = useRef<Worker | null>(null);
  const latest = useRef(0);
  useEffect(
    () => () => {
      engine.current?.terminate();
      engine.current = null;
    },
    [scope, historyPage],
  );
  useEffect(() => {
    set(undefined);
    if (!valid || historyPage) return;
    const request = ++latest.current;
    // Send the source once per store. Changes to lookback or reveal carry only the calculation inputs.
    const lines = engine.current ? undefined : all;
    const worker =
      engine.current ??
      new Worker(new URL("./worker.ts", import.meta.url), {
        type: "module",
      });
    engine.current = worker;
    worker.onmessage = (e) => {
      if (!e.data || e.data.request === latest.current)
        set(e.data?.result ?? null);
    };
    worker.onerror = () => {
      set(null);
      worker.terminate();
    };
    worker.postMessage({
      historical: { lines, request, spec: { cut, days }, reveal },
    });
    return () => {
      latest.current++;
    };
  }, [query, scope, historyPage, reveal]);
  const reason = (row: Covered) =>
    ({
      zero: t("المهلة صفر", "Zero lead time"),
      new: t("لم يظهر قبل القطع", "No record by cutoff"),
      past: t("نقص في فترة الحساب", "Missing calculation days"),
      end: t("نهاية الملف قبل اكتمال المهلة", "Lead exceeds file"),
      gap: t("يوم غائب في القياس", "Missing follow-up day"),
      ok: t("مكتمل", "Complete"),
    })[row.issue ?? "ok"];
  const ok = result?.rows.filter((r) => !r.issue) ?? [];
  const selected = item
    ? result?.rows.find((r) => token(r.sku) === item)
    : ok[0];
  const inspect = (sku: string) => {
    pick(token(sku) ?? "");
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(".btFocus")?.focus(),
    );
  };
  return (
    <div className="backtest">
      <div className="subnav">
        <button onClick={() => go("/stock")}>
          {t("المخزون", "Inventory")}
        </button>
        <button
          aria-pressed={page === "coverage"}
          onClick={() => go("/coverage" + link)}
        >
          {t("جودة التغطية", "Data coverage")}
        </button>
        <button
          aria-pressed={page === "impact" && !id}
          onClick={() => go("/impact" + link)}
        >
          {t("قياس الفرق", "Impact")}
        </button>
        <button
          aria-pressed={historyPage}
          onClick={() => go("/impact/history" + link)}
        >
          {t("التجارب", "History")}
        </button>
      </div>
      <section>
        <div className="row between">
          <h2>{t("اختبار التوريد", "Reorder backtest")}</h2>
          <span className="badge">
            {t("محاكاة محلية", "Local simulation")} · {currency}
          </span>
        </div>
        {!historyPage && (
          <div className="btFilters">
            <label>
              {t("آخر يوم للحساب", "Cutoff inclusive")}
              <input
                type="date"
                value={cut}
                min={first}
                max={last}
                onChange={(e) => {
                  set(undefined);
                  freeze(false);
                  setCut(e.target.value);
                }}
              />
            </label>
            <label>
              {t("أيام الحساب", "Lookback days")}
              <select
                value={days}
                onChange={(e) => {
                  set(undefined);
                  freeze(false);
                  setDays(+e.target.value);
                }}
              >
                {[7, 14, 30].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        {historyPage ? (
          <TrialPanel
            scope={JSON.stringify([
              "impact-v1",
              market === "local" ? "import" : "demo",
              scope,
              store,
              currency,
            ])}
            spec={{ cut, days }}
            {...{ t, token, historyPage, go }}
          />
        ) : !valid ? (
          <p role="alert">
            {t("اختر تاريخًا ضمن الملف", "Select a date in the file")} · {first}{" "}
            – {last}
          </p>
        ) : result === null ? (
          <p role="alert">
            {t("تعذّر الحساب", "Calculation failed")}{" "}
            <button onClick={() => location.reload()}>
              {t("إعادة المحاولة", "Retry")}
            </button>
          </p>
        ) : !result ? (
          <p role="status">{t("جارٍ الحساب", "Calculating")}…</p>
        ) : (
          <>
            {page === "impact" ? (
              <>
                {!reveal && (
                  <div className="btFocus" tabIndex={-1}>
                    {selected?.proposed != null ? (
                      <div className="btCoverage">
                        <strong>
                          <ProductLabel sku={selected.sku} /> ·{" "}
                          {t(
                            "الاقتراح قبل القياس",
                            "Proposal before measurement",
                          )}{" "}
                          · {selected.proposed} {t("وحدة", "units")}
                        </strong>
                        <bdi dir="ltr">
                          {result.start} → {cut}
                        </bdi>
                        <span>
                          {t("الصافي", "Net units")} {selected.units} ·{" "}
                          {t("المهلة", "Lead days")} {selected.lead} ·{" "}
                          {t("الأمان", "Safety")} {selected.safety} ·{" "}
                          {t("الرصيد", "Stock")} {selected.onHand}
                        </span>
                        <span dir="ltr">
                          ⌈{selected.units} ÷ {days} × {selected.lead} +{" "}
                          {selected.safety} − {selected.onHand}⌉ →{" "}
                          {selected.proposed}
                        </span>
                      </div>
                    ) : (
                      <p role="status">
                        {selected
                          ? reason(selected)
                          : t(
                              "لا توجد نتيجة لهذا الاختيار",
                              "No result for this selection",
                            )}
                      </p>
                    )}
                    <p>
                      {t(
                        "الحساب من الماضي برصيد ثابت من الملف. لا تُكشف المبيعات التالية حتى تثبّت الحساب. تغيير الفترة يعيد الاختبار.",
                        "Past sales and fixed source stock only. Lock the calculation to reveal later sales. Changing dates restarts the test.",
                      )}
                    </p>
                    <button
                      disabled={!ok.length}
                      className="primary btReveal"
                      onClick={() => {
                        set(undefined);
                        freeze(true);
                      }}
                    >
                      {t("ثبّت الحساب واكشف القياس", "Lock and reveal sales")}
                    </button>
                  </div>
                )}
                {reveal && (
                  <Results
                    {...{ t, all, days, cut, result, selected, reason }}
                  />
                )}
                {reveal && (
                  <TrialPanel
                    scope={JSON.stringify([
                      "impact-v1",
                      market === "local" ? "import" : "demo",
                      scope,
                      store,
                      currency,
                    ])}
                    spec={{ cut, days }}
                    {...{ t, result, token, historyPage, go }}
                  />
                )}
                {!historyPage && (
                  <ResultList {...{ t, result, selected, inspect, reason }} />
                )}
              </>
            ) : (
              <>
                <div className="btCoverage">
                  <strong>
                    {ok.length} {t("من", "of")} {result.rows.length}{" "}
                    {t("صنف مؤهل", "eligible items")}
                  </strong>
                  <span>
                    {result.seen}{" "}
                    {t("يومًا بسجلات للمتجر", "store days with records")}{" "}
                    <bdi dir="ltr">
                      {first} – {last}
                    </bdi>
                  </span>
                  <p>
                    {t(
                      "أيام الحساب الغائبة للجميع",
                      "Store-wide gaps in lookback",
                    )}{" "}
                    · {result.gaps.join(", ") || "0"}
                  </p>
                  <p>
                    {t("أيام متصلة بعد القطع", "Consecutive days after cutoff")}{" "}
                    · {result.full}
                  </p>
                </div>
                <p>
                  {t(
                    "أي سطر للمتجر يثبت وجود اليوم. غياب الصنف في يوم مرصود يعني صفر مبيعات صافية. لا نملأ الأيام الغائبة للجميع بأصفار.",
                    "Any store record marks a day present. No item sale on a recorded day counts as zero. Missing store days stay unknown.",
                  )}
                </p>
                <Grid
                  t={t}
                  label={t("جودة التغطية", "Data coverage")}
                  head={[
                    t("الصنف", "Item"),
                    t("المهلة", "Lead days"),
                    t("أيام بصافي صفر", "Zero days"),
                    t("الحالة", "Status"),
                  ]}
                  rows={result.rows.map((r) => [
                    <ProductLabel sku={r.sku} />,
                    r.lead,
                    r.zeroDays,
                    <b className={r.issue ? "bad" : "good"}>{reason(r)}</b>,
                  ])}
                />
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
const signed = (n: number) => (n > 0 ? "+" : "") + n;
function Results({
  t,
  all,
  days,
  cut,
  result,
  selected: r,
  reason,
}: {
  t: T;
  all: Line[];
  days: number;
  cut: string;
  result: Impact;
  selected?: Impact["rows"][number];
  reason: (row: Covered) => string;
}) {
  const m = r?.metric;
  const labels = columnLabels(t);
  return (
    <>
      <div className="btFocus" tabIndex={-1}>
        {r && (
          <h3>
            <ProductLabel sku={r.sku} /> · {t("وحدات", "Units")}
          </h3>
        )}
        {r && m ? (
          <>
            <div className="btFigures">
              {[m.proposed, m.matched, signed(m.diff)].map((v, i) => (
                <div key={i}>
                  {labels[i]}
                  <strong dir="ltr">{v}</strong>
                </div>
              ))}
            </div>
            <p>
              {m.diff > 0
                ? t(
                    "الاقتراح أعلى من الكمية المناظرة للمبيعات",
                    "Proposal above sales equivalent",
                  )
                : m.diff < 0
                  ? t(
                      "الاقتراح أقل من الكمية المناظرة للمبيعات",
                      "Proposal below sales equivalent",
                    )
                  : t("الكميتان متساويتان", "Quantities match")}{" "}
              · {t("المتوقع", "Expected")}{" "}
              <bdi>{+((r.units * r.lead) / days).toFixed(2)}</bdi> /{" "}
              {t("المرصود", "Observed")} {m.observed}
            </p>
            <div className="btTrack">
              {[
                [t("الحساب", "Calculation"), result.start, cut, r.units],
                [t("القياس", "Measurement"), shift(cut, 1), m.end, m.observed],
              ].map(([label, a, b, count]) => (
                <div key={label}>
                  <strong>
                    {label} · {count}
                  </strong>
                  <bdi dir="ltr">
                    {a} → {b}
                  </bdi>
                </div>
              ))}
            </div>
            <details key={r.sku + cut + days}>
              <summary>
                {t("المعادلة وصافي كل يوم", "Formula and daily units")}
              </summary>
              <p>
                {t("الرصيد الثابت", "Fixed stock")} {r.onHand} ·{" "}
                {t("الأمان", "Safety")} {r.safety} ·{" "}
                {t("المهلة بالأيام", "Lead days")} {r.lead}
              </p>
              <p>
                {t("نقرّب لأعلى بحد أدنى صفر", "Round up with a floor of zero")}
              </p>
              <p dir="ltr">
                ⌈{r.units} ÷ {days} × {r.lead} + {r.safety} − {r.onHand}⌉ →{" "}
                {m.proposed}
              </p>
              <p dir="ltr">
                {m.observed} + {r.safety} − {r.onHand} → {m.matched}
              </p>
              <div className="btDays">
                {daily(all, r.sku, result.start, m.end).map((d) => (
                  <span key={d.date} className={d.date > cut ? "future" : ""}>
                    <bdi>{d.date}</bdi> · {d.units}
                  </span>
                ))}
              </div>
            </details>
          </>
        ) : (
          <p role="status">
            {r
              ? reason(r)
              : t(
                  "لا توجد نتيجة لهذا الاختيار. راجع التغطية أو اختر صنفًا.",
                  "No result here. Check coverage or select an item.",
                )}
          </p>
        )}
      </div>
      <p>
        {t(
          "رصيد وأمان ومهلة ثابتة من الملف، دون حركات اليوم. نقيس المبيعات المرصودة فقط، لا الطلب المفقود. نستبعد الملغى ونطرح المرتجع من يوم البيع لغياب تاريخ الإرجاع.",
          "Stock, safety and lead time are fixed source assumptions. No live ledger or lost demand estimate. Cancelled lines excluded. Returns reduce original sales because return dates are unavailable.",
        )}
      </p>
    </>
  );
}
const columnLabels = (t: T) => [
  t("الاقتراح", "Proposed"),
  t("المناظر للمرصود", "Matched to sales"),
  t("الفرق", "Difference"),
];
function ResultList({
  t,
  result,
  selected: r,
  inspect,
  reason,
}: {
  t: T;
  result: Impact;
  selected?: Impact["rows"][number];
  inspect: (sku: string) => void;
  reason: (row: Covered) => string;
}) {
  const labels = columnLabels(t);
  const n = result.rows.filter((l) => l.issue).length;
  return (
    <>
      <h3>
        {t("كل الأصناف", "All items")} · {n} {t("مستبعد", "excluded")}
      </h3>
      <Grid
        t={t}
        label={t("النتائج", "Results")}
        head={[t("الصنف", "Item"), ...labels]}
        rows={result.rows.map((l) => [
          <button
            className="link"
            aria-pressed={r === l}
            onClick={() => inspect(l.sku)}
          >
            <ProductLabel sku={l.sku} />
          </button>,
          l.proposed ?? "—",
          l.metric?.matched ?? "—",
          l.metric ? <bdi>{signed(l.metric.diff)}</bdi> : reason(l),
        ])}
      />
    </>
  );
}
