import { useState } from "react";
import type { T } from "./ui";


export const days = (start: string, end: string) =>
  Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
export function DateRange({
  first,
  last,
  start,
  end,
  apply,
  t,
}: {
  first: string;
  last: string;
  start: string;
  end: string;
  apply: (a: string, b: string) => void;
  t: T;
}) {
  const [a, setA] = useState(start),
    [b, setB] = useState(end);
  const valid = a >= first && b <= last && a <= b && days(a, b) <= 366;
  return (
    <form
      className="row dateRange"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) apply(a, b);
      }}
    >
      <label>
        {t("من", "From")}
        <input
          aria-label={t("من", "From")}
          type="date"
          value={a}
          min={first}
          max={last}
          required
          onChange={(e) => setA(e.target.value)}
        />
      </label>
      <label>
        {t("إلى", "To")}
        <input
          aria-label={t("إلى", "To")}
          type="date"
          value={b}
          min={first}
          max={last}
          required
          onChange={(e) => setB(e.target.value)}
        />
      </label>
      <button className="primary" disabled={!valid}>
        {t("تطبيق الفترة", "Apply dates")}
      </button>
      {!valid && (
        <small role="alert">
          {t(
            "اختر فترة مرتبة ضمن الملف حتى 366 يومًا",
            "Choose ordered dates within the file, up to 366 days",
          )}
        </small>
      )}
    </form>
  );
}
export function Impact({
  before,
  after,
  fmt,
  t,
  currency,
}: {
  before: number | null;
  after: number | null;
  fmt: (n: number | null) => string;
  t: T;
  currency: string;
}) {
  const delta = before === null || after === null ? null : after - before;
  const low = Math.min(0, before ?? 0, after ?? 0),
    high = Math.max(0, before ?? 0, after ?? 0);
  const scale = (v: number) => (100 * v) / (high - low || 1);
  return (
    <aside className="impact" aria-live="polite">
      <div className="row between">
        {t("فرق مجمل الربح", "Gross profit change")}
        <strong
          dir="ltr"
          className={!delta ? "" : delta > 0 ? "good" : "bad"}
        >
          {delta === null
            ? "—"
            : (delta > 0 ? "+" : "") + fmt(delta) + " " + currency}
        </strong>
      </div>
      {[before, after].map((v, i) => (
        <div key={i} className="barRow">
          <small>{i ? t("بعد", "After") : t("قبل", "Before")}</small>
          <div dir="ltr">
            <i
              style={{
                left: scale(Math.min(0, v ?? 0) - low) + "%",
                width: scale(Math.abs(v ?? 0)) + "%",
              }}
            />
          </div>
          <b dir="ltr">{fmt(v)}</b>
        </div>
      ))}
    </aside>
  );
}
export const initial = {
  store: 0,
  period: 30,
  threshold: 20,
  weak: false,
  day: "",
    sort: "sales",
  cut: 5,
  until: "",
};
export function clearSettings() {
  try {
    for (const key of ["views2", "rules2", "salt", "view"])
      localStorage.removeItem("sp1" + key);
  } catch {}
}
