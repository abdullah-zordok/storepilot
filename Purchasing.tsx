import { useState } from "react";
import { Download, ArrowLeftRight, Truck, PackageCheck } from "lucide-react";
import {
  received,
  forecast,
  validVendor,
  type Book,
  type Command,
  type Order,
  type Proposal,
} from "./supply";
import { receiptCode } from "./supply";
import { local, type Stock } from "./Catalog";
import type { T } from "./ui";
import { Grid } from "./ui";
type Common = {
  onReturn?: (batch: string) => void;
  onCount?: (ref: string) => void;
  stocks: Stock[];
  t: T;
  fmt: (n: number | null) => string;
  currency: string;
  download: (rows: (string | number | null)[][]) => void;
  book: Book;
  dispatch: (c: Command) => Promise<boolean>;
  blocked: boolean;
};
export function Draft({
  rows,
  t,
  fmt,
  currency,
  dispatch,
  blocked,
  finish,
  demo,
}: { demo: boolean; rows: Stock[]; finish: () => void } & Omit<
  Common,
  "download" | "book" | "stocks"
>) {
  const [items, update] = useState(() =>
    rows.map(({ l, ref, qty, cost }) => ({
      ref,
      vendor: l.supplier ?? "",
      qty,
      cost,
      lead: l.leadDays,
    })),
  );
  const patch = (ref: string, p: Partial<Proposal>) =>
    update(items.map((i) => (i.ref === ref ? { ...i, ...p } : i)));

  const [preview, review] = useState(false);
  const valid =
    items.length &&
    items.every(
      (i) =>
        validVendor(i.vendor) &&
        Number.isInteger(i.qty) &&
        i.qty > 0 &&
        i.qty <= 9999999,
    );
  const cost = (v: Proposal[]) =>
    v.some((i) => i.cost === null)
      ? null
      : v.reduce((s, i) => s + i.qty * i.cost!, 0);
  return (
    <section className="draft">
      <div className="row between">
        <h2>
          <Truck />
          {preview
            ? t("معاينة أوامر التوريد", "Purchase preview")
            : t("تجهيز التوريد", "Prepare purchase")}
        </h2>
        <bdi>
          {fmt(cost(items))} {currency}
        </bdi>
      </div>
      <p>
        {t(
          "ينشأ أمر لكل مورد. التقدير بآخر تكلفة مسجلة لكل صنف، دون محاكاة أو إرسال.",
          "One order per supplier. Estimate uses last recorded costs. No simulation or sending.",
        )}
      </p>
      {!preview ? (
        items.map((i) => (
          <div className="purchaseLine" key={i.ref}>
            <bdi>{rows.find((r) => r.ref === i.ref)?.k}</bdi>
            <label>
              {t("المورد", "Supplier")}
              <input
                value={i.vendor}
                maxLength={64}
                onChange={(e) => patch(i.ref, { vendor: e.target.value })}
              />
            </label>
            <label>
              {t("الكمية", "Quantity")}
              <input
                type="number"
                min="1"
                max="9999999"
                value={i.qty || ""}
                onChange={(e) => patch(i.ref, { qty: +e.target.value })}
              />
            </label>
            <bdi>
              {fmt(cost([i]))} {currency}
            </bdi>
          </div>
        ))
      ) : (
        <SupplierPreview {...{ items, rows, demo, t, fmt, currency }} />
      )}
      {!valid && (
        <p role="alert">
          {t(
            "أدخل موردًا آمنًا وكمية صحيحة موجبة لكل صنف.",
            "Enter a safe supplier name and positive whole quantity for each item.",
          )}
        </p>
      )}
      <div className="row foot">
        {preview && (
          <button onClick={() => review(false)}>{t("تعديل", "Edit")}</button>
        )}
        <button
          className="primary"
          disabled={!valid || blocked}
          onClick={async () => {
            if (!preview) {
              review(true);
              window.scrollTo(0, 0);
            } else if (await dispatch({ op: "draft", items })) finish();
          }}
        >
          {preview
            ? t("حفظ المسودات", "Save drafts")
            : t("معاينة حسب المورد", "Preview by supplier")}
        </button>
      </div>
    </section>
  );
}
function OrderPanel({
  onCount,
  o,
  stocks,
  t,
  fmt,
  download,
  currency,
  dispatch,
  blocked,
}: Common & { o: Order }) {
  const [counts, set] = useState<Record<string, string>>({});
  const [message, notice] = useState("");
  const sku = (ref: string) => stocks.find((s) => s.ref === ref)?.k ?? "—";
  const entries = Object.entries(counts).filter(([, v]) => v !== "");
  const valid =
    entries.length &&
    entries.every(
      ([ref, v]) =>
        Number.isInteger(+v) &&
        +v > received(o, ref) &&
        +v <= o.items.find((i) => i.ref === ref)!.qty,
    );
  const active = o.status === "open";
  const total = o.items.reduce((s, i) => s + i.qty, 0),
    done = o.moves.reduce((s, m) => s + m.qty, 0);
  const amount = o.items.some((i) => i.cost === null)
    ? null
    : o.items.reduce((s, i) => s + i.cost! * i.qty, 0);
  const state =
    o.status === "draft"
      ? t("مسودة", "Draft")
      : o.status === "cancelled"
        ? t("ملغى", "Cancelled")
        : o.status === "done"
          ? t("مكتمل", "Complete")
          : done
            ? t("استلام جزئي", "Partial")
            : t("قادم", "Incoming");
  return (
    <section className="order" data-id={o.id}>
      <div className="row between">
        <div className="row">
          <h2>
            <bdi>{o.vendor}</bdi>
          </h2>
          <bdi>{o.id}</bdi>
          <b className="badge">{state}</b>
        </div>
        <strong dir="ltr">
          {fmt(amount)} {currency}
        </strong>
      </div>
      {o.goal && (
        <p className="goalSource">
          {t("هدف الباقات", "Bundle target")} · {o.goal.target}{" "}
          {o.goal.due && <bdi> · {o.goal.due}</bdi>}
        </p>
      )}
      <div className="progress">
        <i style={{ width: (100 * done) / total + "%" }} />
      </div>
      <small>
        {t("تم استلام ", "Received ")}
        <bdi dir="ltr">
          {done} / {total}
        </bdi>
      </small>
      {active && (
        <p>
          {t(
            "أدخل الإجمالي المستلم حتى الآن لكل صنف. تُضاف الزيادة فقط.",
            "Enter the cumulative count received for each item. Only the difference is added.",
          )}
        </p>
      )}
      {o.items.map((i) => {
        const n = received(o, i.ref);
        return (
          <div className="purchaseLine" key={i.ref}>
            <bdi>{sku(i.ref)}</bdi>
            {n > 0 && onCount && (
              <button className="countLink" onClick={() => onCount(i.ref)}>
                {t("جرد الصنف", "Count item")}
              </button>
            )}
            <span>
              {t("المستلم", "Received")}{" "}
              <bdi dir="ltr">
                {n} / {i.qty}
              </bdi>
            </span>
            <span>
              {t("المهلة", "Lead days")} {i.lead}
            </span>
            {active && n < i.qty ? (
              <label>
                {t("الإجمالي", "Total")}
                <input
                  type="number"
                  min={n + 1}
                  max={i.qty}
                  value={counts[i.ref] ?? ""}
                  onChange={(e) => set({ ...counts, [i.ref]: e.target.value })}
                />
              </label>
            ) : (
              <span dir="ltr">
                {i.qty} × {fmt(i.cost)}
              </span>
            )}
          </div>
        );
      })}
      {active && !!entries.length && !valid && (
        <p role="alert">
          {t(
            "يجب أن يزيد الإجمالي عن المستلم وألا يتجاوز المطلوب.",
            "Total must exceed receipts and stay within the order.",
          )}
        </p>
      )}
      <div className="row foot">
        {o.status === "draft" && (
          <button
            disabled={blocked}
            className="primary"
            onClick={() => dispatch({ op: "issue", id: o.id })}
          >
            <Truck />
            {t("اعتماد محلي", "Confirm locally")}
          </button>
        )}
        {active && (
          <>
            <button
              className="primary"
              disabled={!valid || blocked}
              onClick={async () => {
                if (
                  await dispatch({
                    op: "receive",
                    id: o.id,
                    totals: Object.fromEntries(
                      entries.map(([r, v]) => [r, +v]),
                    ),
                  })
                ) {
                  set({});
                  notice("ok");
                }
              }}
            >
              <PackageCheck />
              {t("تسجيل الاستلام", "Record receipt")}
            </button>
            <button
              onClick={() =>
                set(
                  Object.fromEntries(
                    o.items
                      .filter((i) => received(o, i.ref) < i.qty)
                      .map((i) => [i.ref, String(i.qty)]),
                  ),
                )
              }
            >
              {t("تعبئة المتبقي", "Fill remaining")}
            </button>
          </>
        )}
        <button
          onClick={() =>
            download([
              [
                "order",
                "supplier",
                "currency",
                "sku",
                "quantity",
                "unitCost",
                "received",
                "status",
              ],
              ...o.items.map((i) => [
                o.id,
                o.vendor,
                currency,
                sku(i.ref),
                i.qty,
                i.cost === null ? null : i.cost / 100,
                received(o, i.ref),
                o.status,
              ]),
            ])
          }
        >
          <Download />
          CSV
        </button>
        {(active || o.status === "draft") && (
          <button
            className="danger"
            disabled={blocked}
            onClick={() => {
              if (
                confirm(
                  t(
                    "إلغاء المتبقي مع الاحتفاظ بما استُلم؟",
                    "Cancel remainder and keep receipts?",
                  ),
                )
              )
                dispatch({ op: "cancel", id: o.id });
            }}
          >
            {t("إلغاء المتبقي", "Cancel remainder")}
          </button>
        )}
      </div>
      {message && (
        <p role="status" className="good">
          {t("تم تحديث الرصيد المحلي.", "Local stock updated.")}
        </p>
      )}
    </section>
  );
}
export function Orders(props: Common) {
  const { book, t, stocks, download } = props;
  const [chosen, choose] = useState("");
  const selected =
    book.orders.find((o) => o.id === chosen) ?? book.orders.at(-1);
  const moves = book.orders
    .flatMap((o) =>
      o.moves.map((m, i) => [
        new Date(m.time).toISOString(),
        o.id,
        stocks.find((s) => s.ref === m.ref)?.k ?? "",
        m.qty,
        receiptCode(o.id, i),
      ]),
    )
    .sort((a, b) => String(b[0]).localeCompare(String(a[0])));
  return (
    <>
      {!selected ? (
        <section>
          {t(
            "اختر منتجات من قائمة إعادة الطلب لإنشاء أول مسودة.",
            "Select products from the reorder list to create a draft.",
          )}
        </section>
      ) : (
        <div className="orders">
          <section>
            <h2>
              {t("أوامر التوريد", "Purchase orders")}{" "}
              <small>{book.orders.length}</small>
            </h2>
            {book.orders
              .slice()
              .reverse()
              .map((o) => (
                <button
                  key={o.id}
                  onClick={() => choose(o.id)}
                  className={selected === o ? "chip" : ""}
                >
                  <bdi>{o.vendor}</bdi>
                  <small>{o.id}</small>
                </button>
              ))}
          </section>
          <OrderPanel key={selected.id} {...props} o={selected} />
        </div>
      )}
      <section>
        <div className="row between">
          <h2>
            <ArrowLeftRight />
            {t("سجل حركات الاستلام", "Receipt ledger")}
          </h2>
          <button
            disabled={!moves.length}
            onClick={() =>
              download([
                ["UTC", "order", "sku", "received", "receipt"],
                ...moves,
              ])
            }
          >
            <Download />
            {t("تصدير الحركات", "Export movements")}
          </button>
        </div>
        {moves.length ? (
          <Grid
            t={t}
            rows={moves.map((row) => [
              ...row,
              <button
                className="batchReturn"
                onClick={() => props.onReturn?.(String(row[4]))}
              >
                {t("إرجاع للمورد", "Return to supplier")}
              </button>,
            ])}
            head={[
              "UTC",
              t("الأمر", "Order"),
              "SKU",
              t("الوارد", "Received"),
              t("الإيصال", "Receipt"),
              t("الإجراء", "Action"),
            ]}
          />
        ) : (
          <p>{t("لا حركات حتى الآن", "No receipts yet")}</p>
        )}
      </section>
    </>
  );
}
export function Timeline({
  stocks,
  t,
  demo,
}: {
  demo: boolean;
  stocks: Stock[];
  t: T;
}) {
  const [ref, choose] = useState("");
  const s =
    stocks.find((s) => s.ref === ref) ??
    stocks.find((s) => s.incoming) ??
    stocks[0];
  if (!s) return null;
  const data = forecast(s.l.onHand, s.demand, s.arrivals);
  const max = Math.max(1, ...data.map((d) => d.units));
  const gap = data.filter((d) => d.gap).length;
  return (
    <section className="timeline">
      <div className="row between">
        <h2>{t("مخاطر النفاد خلال 14 يومًا", "14-day stock risk")}</h2>
        <select
          aria-label={t("المنتج", "Product")}
          value={s.ref}
          onChange={(e) => choose(e.target.value)}
        >
          {stocks.map((r) => (
            <option key={r.k} value={r.ref}>
              {r.k} · {demo ? local(r.l.name, t) : r.l.name || "—"}
            </option>
          ))}
        </select>
      </div>
      <div className="balances">
        {[
          [t("المتاح الآن", "On hand"), s.l.onHand],
          [t("قادم مؤكد محليًا", "Confirmed inbound"), s.incoming],
          [t("الطلب اليومي", "Daily demand"), +s.demand.toFixed(2)],
          [t("أيام العجز", "Shortfall days"), gap],
        ].map(([title, value], i) => (
          <div key={i}>
            <small>{title}</small>
            <strong className={i === 3 && gap ? "bad" : ""}>{value}</strong>
          </div>
        ))}
      </div>
      {s.pending > 0 && (
        <p>
          {t(
            "بدائل قادمة بلا موعد، مستبعدة من توقع الرصيد اليومي",
            "Pending replacements without an ETA, excluded from daily projections",
          )}{" "}
          · {s.pending}
        </p>
      )}
      {gap > 0 && (
        <p className="shortfall">
          {t("أول عجز متوقع في اليوم ", "First expected shortfall on day ")}
          {data.find((d) => d.gap)?.day}
          {s.incoming > 0 &&
            t(" حتى مع احتساب الشحنات القادمة.", " even with inbound stock.")}
        </p>
      )}
      <div className="forecast" dir="ltr" aria-hidden="true">
        {data.map((d) => (
          <div key={d.day} className={d.gap ? "gap" : ""}>
            <span>{d.inbound ? "+" + d.inbound : ""}</span>
            <div>
              <i style={{ height: Math.max(2, (d.units * 100) / max) + "%" }} />
            </div>
            <small>{d.day}</small>
          </div>
        ))}
      </div>
      <div className="row legend">
        <b>{t("الرصيد المتوقع", "Projected stock")}</b>
        <b className="good">+ {t("وصول متوقع", "Expected arrival")}</b>
        <b className="bad">{t("عجز قبل الوصول", "Shortfall before arrival")}</b>
      </div>
      <p>
        {t(
          "اليوم 0 هو اليوم الحالي. يُطرح متوسط طلب الفترة قبل وصول شحنة نهاية اليوم. لا يُرحّل العجز ولا تُسجَّل حركة تلقائيًا.",
          "Day 0 is today. Demand is deducted before end-of-day arrivals. No backorders or automatic receipts.",
        )}
      </p>
      <details>
        <summary>{t("الجدول اليومي", "Daily table")}</summary>
        <Grid
          t={t}
          head={[
            t("اليوم", "Day"),
            t("قادم", "Inbound"),
            t("الرصيد", "Balance"),
            t("عجز", "Shortfall"),
          ]}
          rows={data.map((d) => [
            d.day,
            d.inbound,
            d.units,
            d.gap ? t("نعم", "Yes") : "—",
          ])}
        />
      </details>
    </section>
  );
}

export function SupplierPreview({
  items,
  rows,
  demo,
  t,
  fmt,
  currency,
}: {
  items: Proposal[];
  rows: Stock[];
  demo: boolean;
  t: T;
  fmt: (n: number | null) => string;
  currency: string;
}) {
  const vendors = [...new Set(items.map((i) => i.vendor.trim()))];
  const cost = (v: Proposal[]) =>
    v.some((i) => i.cost === null)
      ? null
      : v.reduce((s, i) => s + i.qty * i.cost!, 0);
  return (
    <div className="suppliers">
      {vendors.map((v) => {
        const group = items.filter((i) => i.vendor.trim() === v);
        const headers = [
          t("المنتج", "Product"),
          t("الكمية", "Qty"),
          t("سعر الوحدة", "Unit price"),
          t("المهلة", "Lead time"),
          t("الإجمالي", "Total"),
        ];
        const price = (n: number | null) =>
          n === null ? (
            <b className="bad">{t("غير متاح", "Unavailable")}</b>
          ) : (
            <bdi>{fmt(n)}</bdi>
          );
        return (
          <div className="supplier" key={v}>
            <div className="vendorHead">
              <div>
                <small>{t("المورد", "Supplier")}</small>
                <h2>
                  <bdi>{v}</bdi>
                </h2>
              </div>
              <div>
                <small>{t("المجموع الفرعي", "Subtotal")}</small>
                <strong>
                  <bdi>
                    {fmt(cost(group))} {currency}
                  </bdi>
                </strong>
              </div>
            </div>
            <table className="previewTable">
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
                {group.map((i) => {
                  const row = rows.find((r) => r.ref === i.ref)!;
                  return (
                    <tr key={i.ref}>
                      <th scope="row">
                        <bdi>
                          {row.l.name
                            ? demo
                              ? local(row.l.name, t)
                              : row.l.name
                            : row.k}
                        </bdi>
                        {row.l.name && (
                          <small>
                            <bdi>{row.k}</bdi>
                            {row.l.variant && (
                              <>
                                {" "}
                                ·{" "}
                                {demo ? local(row.l.variant, t) : row.l.variant}
                              </>
                            )}
                          </small>
                        )}
                      </th>
                      <td data-label={headers[1]}>{i.qty}</td>
                      <td data-label={headers[2]}>{price(i.cost)}</td>
                      <td data-label={headers[3]}>
                        {i.lead} {t("يوم", "days")}
                      </td>
                      <td data-label={headers[4]}>{price(cost([i]))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
