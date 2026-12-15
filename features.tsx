import { useState } from "react";
import type { T } from "./ui";
import { shift } from "./domain";
import { Bookmark, Trash2 } from "lucide-react";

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
          className={delta === null ? "" : delta >= 0 ? "good" : "bad"}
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
  until: "",
};
type Filters = typeof initial;
type Saved = { name: string; scope: string; filters: Filters };
function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem("sp1" + key) ?? "null");
  } catch {
    return null;
  }
}
export function clearSettings() {
  try {
    for (const key of ["views2", "rules2", "salt", "view"])
      localStorage.removeItem("sp1" + key);
  } catch {}
}
export function Views({
  scope,
  filters,
  first,
  last,
  restore,
  t,
}: {
  scope: string;
  filters: Filters;
  first: string;
  last: string;
  restore: (f: Filters) => void;
  t: T;
}) {
  const [views, setViews] = useState<Saved[]>(() => {
    const v = read("views2");
    return Array.isArray(v)
      ? v.filter(
          (i) =>
            typeof i?.scope === "string" &&
            typeof i.name === "string" &&
            i.filters,
        )
      : [];
  });
  const [name, setName] = useState(""),
    [msg, status] = useState("");
  const current = views.filter((v) => v.scope === scope);
  function put(next: Saved[]) {
    try {
      localStorage.setItem("sp1views2", JSON.stringify(next));
      setViews(next);
      status("saved");
      setName("");
    } catch {
      status("error");
    }
  }
  function load(f: Filters) {
    const end = f.until || last;
    if (
      f.store !== filters.store ||
      typeof f.weak !== "boolean" ||
      typeof f.threshold !== "number" ||
      !(f.threshold >= 0 && f.threshold <= 100) ||
      !["margin", "sales"].includes(f.sort) ||
      !Number.isInteger(f.period) ||
      f.period < 1 ||
      f.period > 366 ||
      typeof f.until !== "string" ||
      !Number.isFinite(Date.parse(end)) ||
      end > last ||
      end < first ||
      shift(end, 0) !== end ||
      typeof f.day !== "string" ||
      (f.day &&
        (f.day < shift(end, 1 - f.period) ||
          f.day > end ||
          !Number.isFinite(Date.parse(f.day))))
    ) {
      status("error");
      return;
    }
    restore(f);
    status("restored");
  }
  return (
    <div className="views">
      <h2>{t("مناظير هذا المتجر والملف", "Views for this store and file")}</h2>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          const title =
            name.trim() || t("منظور ", "View ") + (current.length + 1);
          if (current.some((v) => v.name === title)) {
            status("duplicate");
            return;
          }
          put([...views, { scope, name: title, filters }]);
        }}
      >
        <input
          maxLength={48}
          dir="auto"
          aria-label={t("اسم المنظور", "View name")}
          placeholder={t("اسم المنظور", "View name")}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            status("");
          }}
        />
        <button>
          <Bookmark />
          {t("حفظ المنظور", "Save view")}
        </button>
        <small role="status">
          {msg === "error"
            ? t("تعذر حفظ أو قراءة الإعدادات", "Cannot access settings")
            : msg === "duplicate"
              ? t("الاسم مستخدم", "Name already used")
              : msg === "restored"
                ? t("استُعيد المنظور", "View restored")
                : msg === "saved"
                  ? t("تم الحفظ", "Saved")
                  : ""}
        </small>
      </form>
      <div className="row">
        {current.map((v) => (
          <div key={v.name} className="saved">
            <button onClick={() => load(v.filters)}>
              <bdi>{v.name}</bdi>
            </button>
            <button
              aria-label={t("حذف ", "Delete ") + v.name}
              onClick={() => {
                if (confirm(t("حذف المنظور؟", "Delete view?")))
                  put(views.filter((x) => x !== v));
              }}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </div>
      {!current.length && (
        <small>
          {t(
            "لا توجد مناظير محفوظة لهذا المصدر والمتجر.",
            "No saved views for this source and store.",
          )}
        </small>
      )}
      {current.length < views.length && (
        <small>
          {t(
            " مناظير المصادر والمتاجر الأخرى معزولة.",
            " Other stores and files have separate views.",
          )}
        </small>
      )}
    </div>
  );
}
type Signal = {
  k: string;
  margin: number | null;
  qty: number;
  missing: number;
  onHand: number;
};
export function Alerts({
  scope,
  signals,
  t,
  visit,
}: {
  scope: string;
  signals: Signal[];
  t: T;
  visit: (k: string, stock: boolean) => void;
}) {
  const [rules, set] = useState(() => {
    const f = read("rules2")?.[scope];
    return f &&
      Number.isInteger(f.margin) &&
      f.margin >= 0 &&
      f.margin <= 100 &&
      Number.isInteger(f.qty) &&
      f.qty >= 1 &&
      f.qty <= 999999
      ? { margin: Number(f.margin), qty: Number(f.qty) }
      : { margin: 20, qty: 1 };
  });
  const [err, fail] = useState(false);
  function adjust(p: Partial<typeof rules>) {
    const v = { ...rules, ...p };
    set(v);
    try {
      localStorage.setItem(
        "sp1rules2",
        JSON.stringify({ ...read("rules2"), [scope]: v }),
      );
      fail(false);
    } catch {
      fail(true);
    }
  }
  const low = signals
    .filter((s) => (s.margin !== null && s.margin < rules.margin) || s.missing)
    .sort((a, b) => (a.margin ?? -Infinity) - (b.margin ?? -Infinity));
  const stock = signals.filter((s) => s.qty >= rules.qty);
  return (
    <>
      <section>
        <h2>{t("قواعد التنبيه المحلية", "Local alert rules")}</h2>
        <p>
          {t(
            "تُحفظ لهذا الملف والمتجر وتُطبّق على الفترة المختارة. تظهر التكلفة الناقصة دائمًا.",
            "Saved for this file and store, applied to the selected period. Missing costs are always flagged.",
          )}
        </p>
        <div className="row">
          <label>
            {t("هامش أقل من", "Margin below")}
            <input
              type="number"
              min={0}
              max={100}
              value={rules.margin}
              onChange={(e) =>
                adjust({
                  margin: Math.min(
                    100,
                    Math.max(0, Math.trunc(+e.target.value)),
                  ),
                })
              }
            />
            %
          </label>
          <label>
            {t("اقتراح طلب يبدأ من", "Reorder at least")}
            <input
              type="number"
              min={1}
              max={999999}
              value={rules.qty}
              onChange={(e) =>
                adjust({
                  qty: Math.min(
                    999999,
                    Math.max(1, Math.trunc(+e.target.value)),
                  ),
                })
              }
            />
            {t("وحدة", "units")}
          </label>
          <button onClick={() => adjust({ margin: 20, qty: 1 })}>
            {t("القيم الأصلية", "Reset rules")}
          </button>
        </div>
        {err && (
          <small role="alert">
            {t("تغييرات مؤقتة فقط", "Changes are temporary")}
          </small>
        )}
      </section>
      <div className="alerts">
        {[low, stock].map((list, i) => (
          <section key={i}>
            <h2>
              {i
                ? t("إعادة الطلب", "Reorders")
                : t("مراجعة الهامش", "Margin review")}{" "}
              <small>{list.length}</small>
            </h2>
            {!list.length && (
              <p>{t("لا تنبيهات بهذه القاعدة", "No matching alerts")}</p>
            )}
            {list.map((s) => (
              <div className="signal" key={s.k}>
                <bdi>{s.k}</bdi>
                <span className="bad">
                  {i
                    ? (s.onHand ? t("منخفض", "Low") : t("نفد", "Out")) +
                      " · " +
                      s.qty
                    : s.missing
                      ? t("تكلفة ناقصة", "Missing cost")
                      : s.margin?.toFixed(2) + "%"}
                </span>
                <button onClick={() => visit(s.k, !!i)}>
                  {i
                    ? t("فتح الطلب", "Review order")
                    : t("كشف البنود", "Order lines")}
                </button>
              </div>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
