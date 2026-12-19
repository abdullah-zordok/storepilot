import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Undo2 } from "lucide-react";
import type { Line } from "./domain";
import type { Book } from "./supply";
import type { T } from "./ui";
import {
  indexSales,
  available,
  analyze,
  windows,
  reviewCsv,
  type WindowDays,
  type Status,
} from "./slowStock";
import { reviewStore } from "./reviewStore";
import { local } from "./catalogNames";
import "./slowStock.css";

type Props = {
  all: Line[];
  store: string;
  currency: string;
  last: string;
  scope: string;
  demo: boolean;
  book: Book;
  refs: Map<string, string>;
  t: T;
  fmt: (n: number | null) => string;
  download: (rows: ReturnType<typeof reviewCsv>, label: string) => void;
};
type Filter = "all" | "review" | Status;
const pageSize = 40;
export function SlowStock({
  all,
  store,
  currency,
  last,
  scope,
  demo,
  book,
  refs,
  t,
  fmt,
  download,
}: Props) {
  const [days, windowSize] = useState<WindowDays>(() => {
    const saved = history.state?.slowStock;
    return saved?.scope === scope && windows.includes(saved.days)
      ? saved.days
      : 30;
  });
  const [filter, setFilter] = useState<Filter>("all"),
    [sort, order] = useState("age"),
    [search, find] = useState("");
  const [limit, show] = useState(pageSize);
  const [review, setReview] =
    useState<Awaited<ReturnType<typeof reviewStore>>>();
  const [undo, remember] = useState<string[]>();
  const [error, fail] = useState(false),
    [busy, saving] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    let active = true;
    reviewStore(scope)
      .then((r) => {
        if (active) setReview(r);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [scope]);
  async function change(next: string[], revert = false) {
    if (lock.current || !review || error) return;
    lock.current = true;
    saving(true);
    try {
      const result = await reviewStore(scope, { rev: review.rev, refs: next });
      setReview(result);
      remember(revert ? undefined : review.refs);
    } catch {
      fail(true);
    } finally {
      lock.current = false;
      saving(false);
    }
  }
  const index = useMemo(
    () => indexSales(all, store, currency, last),
    [all, store, currency, last],
  );
  const items = useMemo(
    () => available(index, book, refs),
    [index, book, refs],
  );
  const { rows, counts, start, missing, units, value, unknown } = useMemo(
    () => analyze(index, items, days),
    [index, items, days],
  );
  const picked = useMemo(() => new Set(review?.refs), [review]);
  const selected = useMemo(
    () => rows.filter((r) => picked.has(r.ref)),
    [rows, picked],
  );
  const ordered = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const diff =
          sort === "value"
            ? (b.value ?? -1) - (a.value ?? -1)
            : sort === "qty"
              ? b.qty - a.qty
              : (a.sale ?? "").localeCompare(b.sale ?? "");
        return diff || a.sku.localeCompare(b.sku);
      }),
    [rows, sort],
  );
  const term = search.trim().toLowerCase();
  const display = (value: string) => (demo ? local(value, t) : value);
  const visible = ordered.filter(
    (r) =>
      (filter === "all" ||
        (filter === "review" ? picked.has(r.ref) : filter === r.status)) &&
      (r.search.includes(term) ||
        (demo &&
          [r.name, r.variant].some(
            (v) => v && display(v).toLowerCase().includes(term),
          ))),
  );
  const titles = {
    all: t("كل المتاح", "In stock"),
    slow: t("راكد", "Slow"),
    active: t("نشط", "Active"),
    short: t("سجل غير كافٍ", "Short history"),
    review: t("للمراجعة", "Review"),
  };
  const num = useMemo(() => new Intl.NumberFormat("en"), []);
  const blocked = busy || !review || error;
  const missingCost = t("تكلفة ناقصة", "Missing cost");
  const labels = [
    t("المنتج", "Product"),
    t("آخر بيع صافٍ", "Last net sale"),
    t("وحدات مبيعة", "Net units"),
    t("المتاح", "Available"),
    t("التكلفة", "Stock cost") + " · " + currency,
    t("الحالة", "Status"),
  ];
  const reset = () => {
    find("");
    setFilter("all");
    show(pageSize);
  };
  return (
    <div className="slowStock" data-testid="slow-stock-results">
      <section className="ssHead">
        <div className="row between">
          <div>
            <h2>{t("تحليل المخزون الراكد", "Slow stock analysis")}</h2>
            <small>
              <bdi dir="ltr">
                {start} → {last}
              </bdi>{" "}
              · {t("حتى آخر سجل للمتجر", "Latest store data")}
            </small>
          </div>
          <label>
            {t("بلا مبيعات خلال", "No sales in")}
            <select
              data-testid="slow-window"
              value={days}
              onChange={(e) => {
                const days = +e.target.value as WindowDays;
                windowSize(days);
                history.replaceState(
                  { ...history.state, slowStock: { scope, days } },
                  "",
                );
                show(pageSize);
              }}
            >
              {windows.map((d) => (
                <option key={d} value={d}>
                  {d} {t(d === 7 ? "أيام" : "يومًا", "days")}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="ssNumbers" aria-live="polite">
          <div>
            {t("أصناف راكدة", "Slow SKUs")}
            <strong>
              {counts.slow}{" "}
              <small>
                {t("من", "of")} {rows.length}
              </small>
            </strong>
          </div>
          <div>
            {t("وحدات راكدة", "Idle units")}
            <strong>{num.format(units)}</strong>
          </div>
          <div>
            {t("قيمة الراكد بالتكلفة", "Slow stock at cost")}
            <strong>
              <bdi>
                {unknown && unknown === counts.slow ? "—" : fmt(value)}{" "}
                {currency}
              </bdi>
            </strong>
            {!!unknown && (
              <small>
                {missingCost} · {unknown}
              </small>
            )}
          </div>
        </div>
        {!!missing && (
          <p>
            {t("أيام بلا سجلات للمتجر", "Days without store records")} ·{" "}
            {missing}.{" "}
            {t(
              "تعذّر تأكيد الركود لهذه الفترة.",
              "Inactivity cannot be confirmed for this window.",
            )}
          </p>
        )}
        <details>
          <summary>
            {t("كيف نحدّد الركود؟", "How is slow stock identified?")}
          </summary>
          <p>
            {t(
              "نحلّل الرصيد الموجب بعد الحركات المحلية، دون الوارد المنتظر. آخر بيع هو طلب مدفوع بقيت منه وحدات بعد المرتجعات. نستبعد الإلغاء والمرتجع بالكامل، وننسب المرتجع إلى يوم الطلب.",
              "Positive balances include local movements and exclude expected deliveries. Sales are paid units kept after returns, attributed to the order date. Cancelled and fully returned lines do not count.",
            )}
          </p>
          <p>
            {t(
              "الصنف راكد إذا غاب البيع طوال النافذة وكان الصنف مسجلًا منذ بدايتها وللمتجر سجل كل يوم. وإلا فالسجل غير كافٍ لإثبات الركود. القيمة تساوي المتاح × تكلفة الوحدة بأحدث بند مدفوع. نستبعد التكلفة المفقودة من المجموع.",
              "No sales counts as slow only if the SKU was recorded by the window start and every day has a store record. Otherwise the history is too short to confirm inactivity. Value uses available units × latest paid line cost. Unknown costs are excluded.",
            )}
          </p>
        </details>
      </section>
      <section className="ssList">
        <div className="ssFilters">
          {(Object.keys(titles) as Filter[]).map((key) => (
            <button
              key={key}
              data-filter={key}
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                show(pageSize);
              }}
            >
              {titles[key]}{" "}
              <strong>
                {key === "review"
                  ? selected.length
                  : key === "all"
                    ? rows.length
                    : counts[key]}
              </strong>
            </button>
          ))}
        </div>
        <div className="ssTools">
          <input
            type="search"
            aria-label={t("البحث في الأصناف", "Search products")}
            placeholder={t("اسم المنتج أو الرمز", "Product name or SKU")}
            value={search}
            onChange={(e) => {
              find(e.target.value);
              show(pageSize);
            }}
          />
          <select
            aria-label={t("ترتيب", "Sort")}
            value={sort}
            onChange={(e) => {
              order(e.target.value);
              show(pageSize);
            }}
          >
            <option value="age">{t("الأقدم بيعًا", "Oldest sale")}</option>
            <option value="value">{t("الأعلى تكلفة", "Highest value")}</option>
            <option value="qty">{t("الأكثر توفرًا", "Most units")}</option>
          </select>
          <button
            disabled={blocked || !undo}
            onClick={() => undo && change(undo, true)}
          >
            <Undo2 />
            {t("تراجع", "Undo")}
          </button>
          <button disabled={blocked || !picked.size} onClick={() => change([])}>
            {t("مسح القائمة", "Clear list")}
          </button>
          <button
            className="primary"
            disabled={blocked || !selected.length}
            onClick={() =>
              download(
                reviewCsv(selected, store, currency, start, last),
                "slow-stock",
              )
            }
          >
            <Download /> CSV ({selected.length})
          </button>
        </div>
        <small role="status">
          {t("النتائج", "Results")} · {visible.length} —{" "}
          {busy
            ? t("جارٍ الحفظ…", "Saving…")
            : t(
                "قائمة محلية فقط. التصدير يشمل كل المحدد المتاح، حتى المخفي بالفلاتر.",
                "Local review only. CSV includes all selected in-stock items across filters.",
              )}
        </small>
        {picked.size > selected.length && (
          <p>
            {t(
              "تُستبعد الأصناف التي نفدت حاليًا",
              "Currently out of stock and excluded",
            )}{" "}
            · {picked.size - selected.length}
          </p>
        )}
        {error && (
          <div role="alert">
            {t(
              "تعذّر التحقق من القائمة أو تغيّرت في تبويب آخر. أعد التحميل قبل المتابعة.",
              "List unavailable or changed in another tab. Reload before continuing.",
            )}
            <button onClick={() => location.reload()}>
              {t("إعادة التحميل", "Reload")}
            </button>
          </div>
        )}

        {visible.length ? (
          <table>
            <thead>
              <tr>
                {labels.map((l) => (
                  <th scope="col" key={l}>
                    {l}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.slice(0, limit).map((r) => (
                <tr
                  key={r.ref}
                  data-status={r.status}
                  className={picked.has(r.ref) ? "ssPicked" : ""}
                >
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
                        <bdi>{r.name ? display(r.name) : r.sku}</bdi>
                        <small>
                          {r.name && <bdi>{r.sku}</bdi>}{" "}
                          {r.variant && <bdi>{display(r.variant)}</bdi>}
                        </small>
                      </span>
                    </label>
                  </td>
                  <td data-label={labels[1]}>
                    <span>
                      {r.sale ? (
                        <>
                          <bdi>{r.sale}</bdi>
                          <small>
                            {r.age === 0
                              ? t("آخر يوم", "Final day")
                              : t(
                                  "منذ " + r.age + " يوم",
                                  r.age +
                                    (r.age === 1 ? " day ago" : " days ago"),
                                )}
                          </small>
                        </>
                      ) : (
                        t("لا بيع مسجّل", "None recorded")
                      )}
                    </span>
                  </td>
                  <td data-label={labels[2]}>{num.format(r.sold)}</td>
                  <td data-label={labels[3]}>{num.format(r.qty)}</td>
                  <td data-label={labels[4]}>
                    <strong>
                      {r.value === null ? missingCost : fmt(r.value)}
                    </strong>
                  </td>
                  <td>
                    <span className="ssTag">{titles[r.status]}</span>
                    {r.status === "short" && (
                      <small>
                        {r.reason === "gap"
                          ? t("أيام غائبة", "Missing days")
                          : t("صنف حديث", "New SKU")}
                      </small>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="ssEmpty">
            <p>
              {!rows.length
                ? t(
                    "لا توجد أرصدة موجبة في هذا المتجر.",
                    "No positive balances for this store.",
                  )
                : term
                  ? t("لا توجد نتائج مطابقة.", "No matching results.")
                  : filter === "review"
                    ? t(
                        "حدّد الأصناف من قائمة المتاح.",
                        "Select products from In stock.",
                      )
                    : filter === "slow"
                      ? t(
                          "لا أصناف مؤكدة الركود. جرّب نافذة أخرى.",
                          "No confirmed slow stock. Try another window.",
                        )
                      : t(
                          "لا أصناف بهذا التصنيف.",
                          "No products in this group.",
                        )}
            </p>
            {!!rows.length && (
              <button onClick={reset}>
                {t("عرض كل المتاح", "Show all in stock")}
              </button>
            )}
          </div>
        )}
        {visible.length > limit && (
          <button onClick={() => show(limit + pageSize)}>
            {t("عرض المزيد", "Show more")}
          </button>
        )}
      </section>
    </div>
  );
}
