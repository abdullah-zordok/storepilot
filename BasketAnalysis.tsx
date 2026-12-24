import { useOptionLabel } from "./productNames";
import { BundleLab } from "./BundleLab";
import { useRef, useState } from "react";
import {
  Download,
  ShoppingBag,
  Plus,
  ChevronRight,
  ChevronLeft,
  X,
} from "lucide-react";
import { baskets, rank, matches } from "./pairs";
import { Drawing, local, type Stock } from "./Catalog";
import type { Line } from "./domain";
import type { T } from "./ui";
import type { Purchasing } from "./SupplyGoal";
type Props = {
  purchasing: Purchasing;
  fingerprint: string;
  stocks: Stock[];
  lines: Line[];
  t: T;
  store: string;
  currency: string;
  demo: boolean;
  start: string;
  end: string;
  download: (rows: (string | number | null)[][]) => void;
};
export function BasketAnalysis({
  purchasing,
  fingerprint,
  stocks,
  lines,
  t,
  store,
  currency,
  demo,
  start,
  end,
  download,
}: Props) {
  const data = baskets(lines, store, currency);
  const catalog = new Map(stocks.map((s) => [s.k, s]));
  const option = useOptionLabel();
  const options = [...catalog.keys()].sort();
  const [selection, set] = useState(
      () => stocks.find((s) => s.ref === history.state?.pairRef)?.k ?? "",
    ),
    [limit, more] = useState(12),
    [orderLimit, expand] = useState(15);
  const [chosen, open] = useState("");
  const [bundle, showBundle] = useState<[string, string] | null>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const focus =
    selection || (data.large ? (data.counts.keys().next().value ?? "") : "");
  const pairs = rank(data, focus);
  const current = pairs.find((p) => JSON.stringify([p.a, p.b]) === chosen);
  const orders = current ? matches(data, current.a, current.b) : [];
  const rate = (n: number, base: number) =>
    Number(
      ((n * 100) / base).toFixed(
        (n * 100) / base < 0.1 || (n < base && (n * 100) / base > 99.9) ? 4 : 1,
      ),
    );
  const text = (k: string) => {
    const l = catalog.get(k)!.l;
    return (
      [l.name, l.variant]
        .filter(Boolean)
        .map((s) => (demo ? local(s, t) : s))
        .join(" · ") || k
    );
  };
  const stock = t("المتاح", "On hand"),
    due = t("القادم", "Inbound"),
    exportLabel = t("تصدير", "Export");
  function product(k: string, detail = false) {
    const s = catalog.get(k)!;
    return (
      <div className="pairItem">
        <div className="pairPic">
          <Drawing l={demo ? s.l : { ...s.l, name: undefined }} />
        </div>
        <div>
          <strong>
            <bdi>{text(k)}</bdi>
          </strong>
          {text(k) !== k && (
            <small>
              <bdi>{k}</bdi>
            </small>
          )}
          {detail && (
            <span className={s.l.onHand ? "available" : "emptyStock"}>
              {stock} {s.l.onHand} · {due} {s.incoming}
            </span>
          )}
        </div>
      </div>
    );
  }
  function exportPairs() {
    download([
      [
        "store",
        "currency",
        "from",
        "to",
        "skuA",
        "skuB",
        "sharedOrders",
        "ordersWithA",
        "percentWithB",
        "onHandA",
        "onHandB",
        "inboundA",
        "inboundB",
      ],
      ...pairs.map(({ a, b, n, base }) => [
        store,
        currency,
        start,
        end,
        a,
        b,
        n,
        base,
        rate(n, base),
        catalog.get(a)!.l.onHand,
        catalog.get(b)!.l.onHand,
        catalog.get(a)!.incoming,
        catalog.get(b)!.incoming,
      ]),
    ]);
  }
  function exportOrders() {
    if (!current) return;
    const { a, b } = current;
    download([
      [
        "store",
        "currency",
        "order",
        "date",
        "skuA",
        "netUnitsA",
        "skuB",
        "netUnitsB",
      ],
      ...orders.map((o) => [
        store,
        currency,
        o.id,
        o.date,
        a,
        o.units.get(a)!,
        b,
        o.units.get(b)!,
      ]),
    ]);
  }
  const Arrow = t("ar", "en") === "ar" ? ChevronLeft : ChevronRight;
  return (
    <section className="basket">
      <div className="row between">
        <h2>
          <ShoppingBag />
          {t("منتجات تُشترى معًا", "Frequently bought together")}
        </h2>
        <div className="row pairFilters">
          <label>
            {t("الصنف الأول", "First item")}
            <select
              value={focus}
              disabled={!options.length}
              onChange={(e) => {
                history.replaceState(
                  {
                    ...history.state,
                    pairRef: catalog.get(e.target.value)?.ref,
                  },
                  "",
                );
                set(e.target.value);
                more(12);
              }}
            >
              {!data.large && (
                <option value="">{t("كل الأزواج", "All pairs")}</option>
              )}
              {options.map((k) => (
                <option value={k} key={k}>
                  {option(k)}
                </option>
              ))}
            </select>
          </label>
          <button disabled={!pairs.length} onClick={exportPairs}>
            <Download />
            {exportLabel} CSV
          </button>
        </div>
      </div>
      <p>
        {t(
          "مرتّبة بعدد الطلبات المشتركة. النسبة من طلبات الصنف الأول بعد استبعاد الملغى والمرتجع بالكامل.",
          "Ranked by shared orders. Percentages use orders retaining the first item, excluding cancellations and full returns.",
        )}
      </p>
      {data.large && (
        <p role="status">
          {t(
            "السلال كبيرة، اختر صنفًا لعرض أزواجه.",
            "Large baskets. Choose a first item to see its pairs.",
          )}
        </p>
      )}
      <div className="pairScope">
        <strong>
          {focus ? (data.counts.get(focus) ?? 0) : data.orders.size}
        </strong>{" "}
        {focus
          ? t("طلبًا للصنف الأول", "orders with the first item")
          : t("طلبًا بصافي وحدات موجب", "orders with retained items")}{" "}
        <span>·</span> {t("عدد الأزواج", "Pairs")} {pairs.length}{" "}
        <bdi>{currency}</bdi>
      </div>
      {!pairs.length && (
        <p role="status">
          {!data.orders.size || (focus && !data.counts.has(focus))
            ? t(
                "لا توجد وحدات متبقية بعد المرتجعات ضمن هذا الاختيار. جرّب فترة أطول.",
                "No retained purchases. Try a longer period.",
              )
            : t(
                "لم يُشترَ صنفان معًا ضمن هذا الاختيار. غيّر الصنف أو الفترة.",
                "No shared orders here. Change the item or period.",
              )}
        </p>
      )}
      {pairs.slice(0, limit).map(({ a, b, n, base }) => (
        <article key={JSON.stringify([a, b])}>
          {product(a)}
          <Plus />
          {product(b)}
          <div className="pairRate">
            <div>
              <span>{t("طلبات مشتركة", "Shared orders")}</span>
              <strong dir="ltr">{rate(n, base)}%</strong>
            </div>
            <div className="pairTrack">
              <i style={{ width: (n * 100) / base + "%" }} />
            </div>
            <small>
              {n} {t("من", "of")} {base} · <bdi>{a}</bdi>
              {base < 5 && t(" · عينة صغيرة", " · Small sample")}
            </small>
          </div>
          <div className="pairActions">
            <button
              aria-label={
                t("عرض الطلبات", "View orders") + " · " + a + " + " + b
              }
              onClick={() => {
                open(JSON.stringify([a, b]));
                expand(15);
                sheet.current?.showModal();
                if (sheet.current) sheet.current.scrollTop = 0;
              }}
            >
              {t("عرض الطلبات", "View orders")}
              <Arrow />
            </button>
            <button
              className="primary bundleOpen"
              aria-label={
                t("محاكاة باقة", "Simulate bundle") + " · " + a + " + " + b
              }
              onClick={() => {
                const base = {
                  ...history.state,
                  bundle: false,
                  plan: false,
                  pairRef: catalog.get(selection)?.ref,
                };
                history.replaceState(base, "");
                history.pushState({ ...base, bundle: true }, "");
                showBundle(a < b ? [a, b] : [b, a]);
              }}
            >
              {t("محاكاة باقة", "Simulate bundle")}
            </button>
          </div>
        </article>
      ))}
      {limit < pairs.length && (
        <button onClick={() => more(limit + 12)}>
          {t("عرض المزيد", "Show more")}
        </button>
      )}
      {bundle && (
        <BundleLab
          purchasing={purchasing}
          pair={[catalog.get(bundle[0])!, catalog.get(bundle[1])!]}
          orders={matches(data, bundle[0], bundle[1])}
          {...{
            lines,
            fingerprint,
            t,
            store,
            currency,
            start,
            end,
            demo,
            download,
          }}
          close={() => showBundle(null)}
        />
      )}
      <dialog
        className="pairSheet"
        aria-labelledby="pairs-title"
        ref={sheet}
        onClose={() => open("")}
      >
        <div className="row between">
          <h2 id="pairs-title">
            {t("الطلبات المشتركة", "Shared orders")} · {orders.length}
          </h2>
          <button onClick={() => sheet.current?.close()}>
            <X />
            {t("العودة للنتائج", "Back to results")}
          </button>
        </div>
        {current && (
          <>
            <p>
              <bdi>
                {demo
                  ? store === "Dubai"
                    ? t("دبي", "Dubai")
                    : t("الرياض", "Riyadh")
                  : store}
              </bdi>{" "}
              · {currency} ·{" "}
              <bdi dir="ltr">
                {start} – {end}
              </bdi>
            </p>
            <div className="pairBalances">
              {product(current.a, true)}
              {product(current.b, true)}
            </div>
            <div className="row between">
              <h2>{t("صافي الوحدات", "Net units")}</h2>
              <button onClick={exportOrders}>
                <Download />
                {exportLabel} CSV
              </button>
            </div>
            <div className="pairOrder">
              <strong>{t("الطلب", "Order")}</strong>
              <bdi>{current.a}</bdi>
              <bdi>{current.b}</bdi>
            </div>
            {orders.slice(0, orderLimit).map((o) => (
              <div key={o.id} className="pairOrder">
                <div>
                  <bdi>{o.id}</bdi>
                  <small dir="ltr">{o.date}</small>
                </div>
                <strong>{o.units.get(current.a)}</strong>
                <strong>{o.units.get(current.b)}</strong>
              </div>
            ))}
            {orders.length > orderLimit && (
              <button onClick={() => expand(orderLimit + 30)}>
                {t("عرض المزيد", "Show more")}
              </button>
            )}
          </>
        )}
      </dialog>
    </section>
  );
}
