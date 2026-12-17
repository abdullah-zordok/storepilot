import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Download, Table2, Upload, FileSpreadsheet } from "lucide-react";
import { fields } from "./domain";
import { sample, type Batch, type Source } from "./store";
export type T = (ar: string, en: string) => string;
export function Grid({
  head,
  label,
  labelCells,
  initialLimit = 60,
  rows,
  t,
}: {
  label: string;
  head: ReactNode[];
  labelCells?: boolean;
  initialLimit?: number;
  rows: ReactNode[][];
  t: T;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const hint = useId();
  const [overflow, measure] = useState({ x: false, y: false });
  const populated = rows.length > 0;
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const check = () => {
      const x = el.scrollWidth > el.clientWidth + 1,
        y = el.scrollHeight > el.clientHeight + 1;
      measure((prev) => (prev.x === x && prev.y === y ? prev : { x, y }));
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    observer.observe(el.querySelector("table")!);
    return () => observer.disconnect();
  }, [populated]);
  const scrollable = overflow.x || overflow.y;
  const [limit, more] = useState(Math.max(60, initialLimit));
  const [printing, printMode] = useState(false);
  useEffect(() => {
    const show = () => printMode(true),
      hide = () => printMode(false);
    window.addEventListener("beforeprint", show);
    window.addEventListener("afterprint", hide);
    return () => {
      window.removeEventListener("beforeprint", show);
      window.removeEventListener("afterprint", hide);
    };
  }, []);
  return rows.length ? (
    <>
      {overflow.x && (
        <div className="panHint" id={hint}>
          <span aria-hidden="true">↔</span>
          {t(
            "اسحب أفقيًا أو استخدم الأسهم لعرض بقية الأعمدة",
            "Swipe or use arrow keys for more columns",
          )}
        </div>
      )}
      <div
        className="scroll"
        ref={viewport}
        role={scrollable ? "region" : undefined}
        tabIndex={scrollable ? 0 : undefined}
        aria-label={scrollable ? label : undefined}
        aria-describedby={overflow.x ? hint : undefined}
      >
        <table aria-label={label}>
          <thead>
            <tr>
              {head.map((h, i) => (
                <th scope="col" key={i}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, printing ? rows.length : limit).map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (
                  <td
                    key={j}
                    data-label={
                      labelCells && typeof head[j] === "string"
                        ? head[j]
                        : undefined
                    }
                  >
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {limit < rows.length && (
        <button onClick={() => more(limit + 100)}>
          {t("عرض المزيد", "Show more")} ({rows.length - limit})
        </button>
      )}
    </>
  ) : (
    <p className="empty">
      {t(
        "لا توجد نتائج، جرّب تغيير الفترة أو المرشحات.",
        "No results. Try changing dates or filters.",
      )}
    </p>
  );
}
export function Importer({
  t,
  batch,
  preview,
  confirm,
  clear,
}: {
  t: T;
  batch?: Batch & { source: Source };
  preview: (s: Promise<Source>) => void;
  confirm: () => void;
  clear: () => void;
}) {
  const reason: Record<string, string> = {
    quotes: t("اقتباس غير صالح", "Invalid quotes"),
    columns: t(
      "اربط جميع الأعمدة دون تكرار العناوين",
      "Map all columns with unique headers",
    ),
    text: t(
      "معرّف ناقص أو نص غير آمن أو عدد حقول خاطئ",
      "Missing or unsafe ID or incorrect field count",
    ),
    format: t("العملة أو الحالة غير مدعومة", "Unknown currency or status"),
    dateError: t("تاريخ غير صالح", "Invalid date"),
    zone: t(
      "تحقق من المنطقة الزمنية وتوحيد العملة لكل متجر",
      "Invalid time zone or conflicting store settings",
    ),
    duplicate: t("سطر طلب مكرر", "Duplicate order line"),
    order: t(
      "تعارض في تاريخ الطلب أو العميل",
      "Order date or customer conflict",
    ),
    number: t("رقم ناقص أو خارج الحدود", "Missing or out-of-range value"),
    returned: t("المرتجع أكبر من المباع", "Returns exceed sales"),
    inventory: t("بيانات المخزون غير متطابقة", "Inconsistent inventory"),
    size: t("المطلوب من 1 إلى 30 ألف بند", "Expected 1–30,000 lines"),
  };
  return (
    <section>
      <h2>
        <FileSpreadsheet />
        {t("استيراد ملف محلي", "Import a local file")}
      </h2>
      <p>
        {t(
          "يبقى الملف على جهازك. استخدم معرّفات مجهولة فقط.",
          "Files stay on this device. Use anonymous IDs only.",
        )}{" "}
        CSV · UTF-8 · 5 MB · 30,000
      </p>
      <div className="row">
        <label className="button primary file">
          <Upload />
          {t("اختيار ملف", "Choose CSV")}
          <input
            type="file"
            accept=".csv"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) preview(Promise.resolve({ file, demo: false }));
              e.target.value = "";
            }}
          />
        </label>
        <button onClick={() => preview(sample())}>
          {t("تحميل العينة", "Load sample")}
        </button>
        <a href="/sample.csv" download>
          <Download />
          {t("تنزيل العينة", "Download sample")}
        </a>
        <a download href="/errors.csv">
          {t("مثال أخطاء", "Error sample")}
        </a>
      </div>
      {batch && (
        <>
          <hr />
          <h2>
            {t("معاينة قبل الاستبدال", "Preview replacement")} ·{" "}
            {batch.lines.length}
          </h2>
          <p>
            {t(
              "سيحل الملف محل جميع السجلات الحالية دون دمج.",
              "This file replaces all existing records without merging.",
            )}
          </p>
          <Grid
            label={t("معاينة الملف", "File preview")}
            t={t}
            head={batch.headers}
            rows={batch.preview}
          />
          <details open={batch.map.includes(-1)}>
            <summary>{t("ربط الأعمدة", "Column mapping")}</summary>
            <div className="row">
              {fields.map((f, i) => (
                <label key={f}>
                  {f}
                  <select
                    value={batch.map[i]}
                    onChange={(e) =>
                      preview(
                        Promise.resolve({
                          ...batch.source,
                          map: batch.map.map((v, j) =>
                            i === j ? +e.target.value : v,
                          ),
                        }),
                      )
                    }
                  >
                    <option value={-1}>—</option>
                    {batch.headers.map((h, j) => (
                      <option key={j} value={j}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </details>
          {batch.errors.length ? (
            <Grid
              label={t("أخطاء الاستيراد", "Import errors")}
              t={t}
              head={[t("السجل", "Record"), t("السبب", "Reason")]}
              rows={batch.errors.map(([n, key]) => [n, reason[key]])}
            />
          ) : (
            <button className="primary" onClick={confirm}>
              {t("تأكيد الاستيراد", "Confirm import")}
            </button>
          )}
        </>
      )}
      <hr />
      <details>
        <summary>{t("دليل تنسيق الأعمدة", "CSV field guide")}</summary>
        <p>
          {t(
            "أعمدة اختيارية تُقرأ بالاسم وتثبت لكل منتج في المتجر",
            "Optional exact headers, consistent per store and SKU",
          )}{" "}
          <bdi>name, category, variant, supplier</bdi>
        </p>
        <a href="/sample-v2.csv" download>
          {t("عينة الإصدار السابق", "Previous sample")}
        </a>
        <Grid
          label={t("دليل الأعمدة", "Column guide")}
          t={t}
          head={["CSV", t("المعنى", "Meaning")]}
          rows={fields.map((f, i) => [
            f,
            [
              t("معرّف المتجر", "Store ID"),
              "SAR / AED / USD / EUR / EGP / QAR / GBP",
              "IANA · Asia/Riyadh",
              t("رقم الطلب", "Order ID"),
              t("رقم السطر ضمن الطلب", "Line ID within order"),
              "YYYY-MM-DD",
              t("رمز المنتج", "Product code"),
              t("الكمية 1–1000", "Quantity 1–1000"),
              t(
                "سعر الوحدة قبل الخصم دون شحن وضريبة",
                "Price excluding discount, shipping and taxes",
              ),
              t("تكلفة الوحدة أو فراغ", "Unit cost or blank"),
              t("الخصم المتبقي بعد الرد", "Remaining discount"),
              t("الكمية المرتجعة", "Units returned"),
              "paid / cancelled",
              t("معرّف عميل مجهول", "Anonymous customer ID"),
              t("المتاح الآن", "On hand"),
              t("مهلة التوريد بالأيام", "Lead time in days"),
              t("مخزون الأمان", "Safety stock"),
            ][i],
          ])}
        />
      </details>
      <p>
        {t(
          "موصلات سلة وShopify مخطط لها لاحقًا.",
          "Salla and Shopify connectors are planned.",
        )}
      </p>
      <button className="danger" onClick={clear}>
        {t("حذف البيانات المحلية", "Delete local data")}
      </button>
    </section>
  );
}
export function Chart({
  currency,
  dates,
  current,
  previous,
  prior,
  day,
  setDay,
  t,
  fmt,
  short,
  first,
  apply,
}: {
  currency: string;
  dates: string[];
  current: number[];
  previous: number[];
  prior: string[];
  day: string;
  setDay: (d: string) => void;
  t: T;
  fmt: (n: number) => string;
  short: (d: string) => string;
  first: string;
  apply: (a: string, b: string) => void;
}) {
  const [hover, focus] = useState(-1),
    [anchor, drag] = useState(-1),
    [compare, toggle] = useState(
      () => !matchMedia("(max-width:760px)").matches,
    );
  const last = dates.length - 1;
  const index =
    hover >= 0 && hover <= last
      ? hover
      : day
        ? Math.max(0, dates.indexOf(day))
        : last;
  const from = Math.min(index, anchor),
    to = Math.max(index, anchor);
  const available = prior.findIndex((d) => d >= first);
  const show = compare && available >= 0;
  const visible = show ? previous.slice(available) : [];
  // Round the axis in minor currency units, never the inspected amounts.
  const high = Math.max(100, ...current, ...visible),
    low = Math.min(0, ...current, ...visible);
  const rawStep = (high - low) / 4;
  const scale = 10 ** Math.floor(Math.log10(rawStep));
  const step = Math.ceil(scale * ([1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
    .find((n) => n * scale >= rawStep) ?? 10));
  const max = Math.ceil(high / step) * step, min = Math.floor(low / step) * step;
  const ticks = Array.from({ length: (max - min) / step + 1 }, (_, i) => max - i * step);
  const x = (i: number) => (last ? (i * 1000) / last : 500),
    y = (n: number) => 156 - (150 * (n - min)) / (max - min);
  const path = (a: number[], offset = 0) =>
    a.map((n, i) => (i ? "L" : "M") + x(i + offset) + " " + y(n)).join(" ");
  const inspect = (e: React.PointerEvent<SVGSVGElement>) =>
    Math.round(
      Math.max(
        0,
        Math.min(
          1,
          (e.clientX - e.currentTarget.getBoundingClientRect().left) /
            e.currentTarget.clientWidth,
        ),
      ) * last,
    );
  const inspectDay = (i: number) => {
    focus(i);
    setDay(day === dates[i] ? "" : dates[i]);
  };
  const diff = (i: number) =>
    prior[i] < first
      ? "—"
      : (current[i] > previous[i] ? "+" : "") + fmt(current[i] - previous[i]);
  const info = short(dates[index]) + " · " + fmt(current[index]) + " " + currency;
  return (
    <section className="plot">
      <div className="row between">
        <h2>{t("صافي المبيعات اليومي", "Daily net sales")} <bdi>{currency}</bdi></h2>
        <label className="comparison">
          <input
            type="checkbox"
            checked={compare}
            onChange={(e) => toggle(e.target.checked)}
          />
          {t("مقارنة بالسابق", "Compare prior")}
        </label>
      </div>
      <div className="readout" aria-live="polite">
        <span>
          <small>{short(dates[index])}</small>
          <b>{fmt(current[index])}</b>
        </span>
        {compare && (
          <>
            <span>
              <small>{short(prior[index])}</small>
              <b>{prior[index] < first ? "—" : fmt(previous[index])}</b>
            </span>
            <span>
              <small>{t("الفرق", "Change")}</small>
              <b
                dir="ltr"
                className={
                  prior[index] < first
                    ? ""
                    : current[index] < previous[index]
                      ? "bad"
                      : "good"
                }
              >
                {diff(index)}
              </b>
            </span>
          </>
        )}
        {anchor >= 0 && (
          <small>
            {short(dates[from])} – {short(dates[to])}
          </small>
        )}
      </div>
      <div className="graph" dir="ltr">
        {ticks.map((value) => (
          <div key={value} className="gridline" style={{ top: y(value) }}>
            <small>{fmt(value)}</small>
          </div>
        ))}
        <svg
          role="slider"
          tabIndex={0}
          aria-label={t(
            "فحص الأيام بالأسهم واختيار اليوم بمفتاح الإدخال",
            "Inspect dates with arrows, Enter to select",
          )}
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={index}
          aria-valuetext={info + (compare ? prior[index] < first
            ? t("، السابق غير متاح", ", prior unavailable")
            : " / " + short(prior[index]) + " · " + fmt(previous[index]) +
              t("، الفرق ", ", change ") + diff(index) : "")}
          viewBox="0 0 1000 164"
          preserveAspectRatio="none"
          onKeyDown={(e) => {
            const pos: Record<string, number> = {
              ArrowLeft: index - 1,
              ArrowRight: index + 1,
              ArrowUp: index + 1,
              ArrowDown: index - 1,
              Home: 0,
              End: last,
            };
            if (e.key in pos) {
              e.preventDefault();
              focus(Math.min(last, Math.max(0, pos[e.key])));
            }
            if (e.key === "Enter") inspectDay(index);
            if (e.key === "Escape") {
              drag(-1);
              setDay("");
            }
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag(inspect(e));
            focus(inspect(e));
          }}
          onPointerMove={(e) => focus(inspect(e))}
          onPointerCancel={() => drag(-1)}
          onPointerUp={(e) => {
            const i = inspect(e);
            if (anchor < 0) return;
            drag(-1);
            if (anchor === i) inspectDay(i);
            else {
              apply(dates[Math.min(anchor, i)], dates[Math.max(anchor, i)]);
              focus(-1);
            }
          }}
        >
          <defs>
            <linearGradient id="fill" x2="0" y2="1">
              <stop stopColor="#006be5" stopOpacity=".17" />
              <stop offset="1" stopColor="#006be5" stopOpacity=".01" />
            </linearGradient>
          </defs>
          {last > 0 && (
            <path d={path(current) + " L1000 156 L0 156Z"} fill="url(#fill)" />
          )}
          {show && (
            <path
              d={path(visible, available)}
              stroke="#647994"
              strokeDasharray="5 5"
              strokeWidth="1.7"
              fill="none"
            />
          )}
          <path
            d={path(current)}
            fill="none"
            stroke="#005bc4"
            strokeWidth="2.7"
            strokeLinejoin="round"
          />
          {anchor >= 0 && (
            <rect
              x={x(from)}
              width={x(to) - x(from)}
              height="164"
              fill="#005bc422"
            />
          )}
        </svg>
        {Array.from(
          new Set(
            Array.from({ length: Math.min(5, last + 1) }, (_, i) =>
              Math.round((i * last) / Math.max(1, Math.min(4, last))),
            ),
          ),
        ).map((i) => (
          <small className="tick" key={i} style={{ left: x(i) / 10 + "%" }}>
            {short(dates[i])}
          </small>
        ))}
        <div className="marker" style={{ left: x(index) / 10 + "%" }}>
          <i style={{ top: y(current[index]) }} />
          {show && prior[index] >= first && (
            <i style={{ top: y(previous[index]), background: "#647994" }} />
          )}
        </div>
      </div>
      <small>
        {t(
          "اسحب لتحديد فترة أو انقر لتصفية يوم. استخدم الأسهم للفحص وEnter للاختيار.",
          "Drag a range or tap a day. Use arrows to inspect and Enter to select.",
        )}
      </small>
      <details>
        <summary>
          <Table2 />
          {t("جدول الأيام وتحديد يوم", "Daily table and day selection")}
        </summary>
        <Grid
          label={t("مقارنة المبيعات اليومية", "Daily sales comparison")}
          t={t}
          head={[
            t("اليوم", "Date"),
            t("المبيعات", "Sales"),
            t("السابق", "Previous"),
            t("المبيعات", "Sales"),
            t("الفرق", "Change"),
          ]}
          rows={dates.map((d, i) => [
            <button onClick={() => inspectDay(i)}>{d}</button>,
            fmt(current[i]),
            prior[i],
            prior[i] < first ? "—" : fmt(previous[i]),
            diff(i),
          ])}
        />
      </details>
    </section>
  );
}
