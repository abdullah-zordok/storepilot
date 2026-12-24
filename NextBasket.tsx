import { ProductLabel, useOptionLabel } from "./productNames";
import { useMemo, useState, useRef, useEffect } from "react";
import type { T } from "./ui";
import {
  choices,
  secondBasket,
  states,
  type People,
  type Outcome,
} from "./nextOrder";
import { ChevronDown } from "lucide-react";
import "./nextBasket.css";
type Props = { people: People; t: T; days: number };
export function NextBasket({ people, t, days }: Props) {
  const options = useMemo(() => choices(people), [people]);
  const option = useOptionLabel();
  const [choice, select] = useState("");
  const sku = choice || options[0]?.sku;
  if (!sku)
    return (
      <p>
        {t(
          "لا يوجد طلب أول مدفوع في الفترة.",
          "No paid first order in this period.",
        )}
      </p>
    );
  return (
    <div className="nb">
      <label className="nbSelect">
        {t("صنف الطلب الأول (عدد العملاء)", "First order item (customers)")}
        <select value={sku} onChange={(e) => select(e.target.value)}>
          {options.map((o) => (
            <option key={o.sku} value={o.sku}>
              {option(o.sku)} · {o.count}
            </option>
          ))}
        </select>
      </label>
      <Results
        key={JSON.stringify([sku, days])}
        {...{ people, sku, t, days }}
      />
    </div>
  );
}
function Results({ people, sku, t, days }: Props & { sku: string }) {
  const [fresh, toggle] = useState(false),
    [focus, setFocus] = useState(""),
    [limit, show] = useState(5),
    [page, move] = useState(0);
  const { counts, products, records, kept, eligible } = useMemo(
    () => secondBasket(people, sku, fresh),
    [people, sku, fresh],
  );
  const labels: Record<Outcome, string> = {
    same: t("الصنف نفسه", "Bought it again"),
    other: t("أصناف أخرى فقط", "Other items only"),
    returned: t("أعادوا الطلب الثاني بالكامل", "Second order fully returned"),
    miss: t("لم يعودوا خلال المهلة", "No order in time"),
    pending: t("لم تكتمل المتابعة", "Still in follow-up"),
    excluded: t("أعادوا الصنف الأول بالكامل", "First item fully returned"),
  };
  const rows = records.filter(
    (r) =>
      focus === "all" ||
      r.state === focus ||
      (r.hits.includes(focus.slice(1)) && focus.startsWith("#")),
  );
  const trigger = useRef<HTMLElement | null>(null),
    trace = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus) {
      trace.current?.focus({ preventScroll: true });
      trace.current?.scrollIntoView({ block: "start" });
    }
  }, [focus, page]);
  const inspect = (key: string) => {
    if (key === focus) {
      setFocus("");
      trigger.current?.focus();
      return;
    }
    trigger.current = document.activeElement as HTMLElement;
    setFocus(key);
    move(0);
  };
  const percent = (x: number) =>
    kept ? Number(((100 * x) / kept).toFixed(1)) + "%" : "—";
  const title =
    focus === "all"
      ? t("جميع العملاء", "All customers")
      : focus.startsWith("#")
        ? focus.slice(1)
        : labels[focus as Outcome];
  return (
    <>
      <div className="nbTotals" aria-live="polite">
        <strong>
          {t("المؤهلون بعد", "Eligible after")} {days}{" "}
          {t(days === 7 ? "أيام" : "يومًا", "days")} · {eligible}
        </strong>
        <span>
          {t("احتفظوا بوحدات من الطلب الثاني", "Kept items from order two")} ·{" "}
          {kept}
        </span>
      </div>
      <div className="nbGrid">
        <div>
          <h3>{t("هل كرّروا شراء الصنف؟", "Did they buy it again?")}</h3>
          <p>
            {kept
              ? t(
                  "النسب من العملاء الذين احتفظوا بوحدة على الأقل من الطلب الثاني خلال المهلة.",
                  "Shares use customers who kept at least one item from the second order within the window.",
                )
              : t(
                  "لا يوجد طلب ثانٍ مؤهل بوحدات محتفظ بها.",
                  "No eligible second order with retained items.",
                )}
          </p>
          <div className="nbOutcomes">
            {states.map((s, i) => (
              <button
                key={s}
                data-state={s}
                disabled={!counts[s]}
                aria-expanded={focus === s}
                onClick={() => inspect(s)}
              >
                <span>{labels[s]}</span>
                <bdi>{counts[s]}</bdi>
                {i < 2 && <strong dir="ltr">{percent(counts[s])}</strong>}
                <ChevronDown />
              </button>
            ))}
          </div>
          <p>
            {t(
              "يُستبعد من أعاد الصنف الأول بالكامل، ثم من لم تكتمل متابعته.",
              "We exclude full first-item returns, then incomplete follow-ups.",
            )}
          </p>
        </div>
        <div>
          <h3>{t("ماذا احتفظوا به؟", "What did they keep?")}</h3>
          <p>
            {t(
              "عدد العملاء الفريدين لكل صنف في الطلب الثاني. قد يظهر العميل في أكثر من صف.",
              "Unique customers per second-order item. A customer may appear in several rows.",
            )}
          </p>
          <label className="nbCheck">
            <input
              type="checkbox"
              checked={fresh}
              onChange={(e) => {
                toggle(e.target.checked);
                setFocus("");
                show(5);
              }}
            />
            {t(
              "فقط ما لم يحتفظوا به في الطلب الأول",
              "Only items not kept in order one",
            )}
          </label>
          {products.slice(0, limit).map((row) => (
            <button
              key={row.sku}
              className="nbRank"
              aria-expanded={focus === "#" + row.sku}
              onClick={() => inspect("#" + row.sku)}
            >
              <span>
                <ProductLabel sku={row.sku} />
              </span>
              <i>
                <i style={{ width: (row.count / kept) * 100 + "%" }} />
              </i>
              <bdi dir="ltr">
                {row.count} / {kept}
              </bdi>
              <ChevronDown />
            </button>
          ))}
          {!products.length && (
            <p role="status">
              {t(
                "لا أصناف مطابقة. راجع المهلة أو التصفية.",
                "No matching items. Check the window or filter.",
              )}
            </p>
          )}
          {products.length > limit && (
            <button onClick={() => show(limit + 10)}>
              {t("المزيد", "Show more")}
            </button>
          )}
          <button
            className="nbAll"
            aria-expanded={focus === "all"}
            onClick={() => inspect("all")}
          >
            {t("مراجعة كل الطلبات", "Review all orders")} · {records.length}
          </button>
        </div>
      </div>
      {focus && (
        <div
          className="nbTrace"
          role="region"
          aria-label={title}
          ref={trace}
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key === "Escape") inspect(focus);
          }}
        >
          <div>
            <h3>
              <bdi>{title}</bdi> · {rows.length} {t("من العملاء", "customers")}
            </h3>
            <button onClick={() => inspect(focus)}>
              {t("إغلاق", "Close")}
            </button>
          </div>
          {rows.slice(page * 6, page * 6 + 6).map(({ person: p, state }) => (
            <article key={p.alias}>
              <div>
                <strong>{p.alias}</strong>
                <br />
                {labels[state]}
                <br />
                {t("نهاية المهلة", "Due")} <bdi>{p.due}</bdi>
              </div>
              {[p.first, p.next].map((v, i) => (
                <div key={i}>
                  {i ? t("الثاني", "Second") : t("الأول", "First")} ·{" "}
                  <bdi>{v?.id ?? "—"}</bdi> <bdi>{v?.date}</bdi>
                  {i === 1 && v && (
                    <span>
                      {" "}
                      · {t("الفارق بالأيام", "Days apart")} {p.gap}
                    </span>
                  )}
                  {v && (
                    <div>
                      {t("المحتفظ به من المطلوب", "Kept / ordered")}
                      {Array.from(v.items.values(), (item) => (
                        <div key={item.sku}>
                          <ProductLabel sku={item.sku} /> ·{" "}
                          <bdi dir="ltr">
                            {item.kept} / {item.bought}
                          </bdi>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </article>
          ))}
          {rows.length > 6 && (
            <div>
              <button disabled={!page} onClick={() => move(page - 1)}>
                {t("السابق", "Previous")}
              </button>
              <bdi dir="ltr">
                {page + 1} / {Math.ceil(rows.length / 6)}
              </bdi>
              <button
                disabled={(page + 1) * 6 >= rows.length}
                onClick={() => move(page + 1)}
              >
                {t("التالي", "Next")}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
