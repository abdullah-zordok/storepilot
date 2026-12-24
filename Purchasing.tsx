import { ProductLabel, useOptionLabel, useTitle } from "./productNames";
import { useEffect, useRef, useState } from "react";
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
// Leave room for the correction below the field after the keyboard opens.
function usePurchaseFocus() {
  useEffect(() => {
    let frame = 0;
    const reveal = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const field = document.activeElement;
        if (
          !(field instanceof HTMLInputElement) ||
          !field.closest(".purchaseLine")
        )
          return;
        const view = window.visualViewport;
        const top = view?.offsetTop ?? 0;
        const bottom = top + (view?.height ?? window.innerHeight);
        const rect = field.getBoundingClientRect();
        if (rect.top < top + 16 || rect.bottom > bottom - 88)
          field.scrollIntoView({ block: "center", inline: "nearest" });
      });
    };
    document.addEventListener("focusin", reveal);
    window.addEventListener("resize", reveal);
    window.visualViewport?.addEventListener("resize", reveal);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", reveal);
      window.removeEventListener("resize", reveal);
      window.visualViewport?.removeEventListener("resize", reveal);
    };
  }, []);
}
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
  const productTitle = useTitle();
  usePurchaseFocus();
  const [items, update] = useState(() =>
    rows.map(({ l, ref, qty, cost }) => ({
      ref,
      vendor: l.supplier ?? "",
      qty,
      cost,
      lead: l.leadDays,
    })),
  );
  const panel = useRef<HTMLElement>(null);
  const lastEdit = useRef(0);
  function switchView(next: boolean) {
    review(next);
    requestAnimationFrame(() => {
      const root = panel.current;
      if (!root) return;
      const target = next
        ? root.querySelector("h2")
        : root.querySelectorAll<HTMLInputElement>(".purchaseLine input")[
            lastEdit.current
          ];
      target?.focus({ preventScroll: true });
      if (next) window.scrollTo(0, 0);
      else target?.scrollIntoView({ block: "center" });
    });
  }
  const patch = (ref: string, p: Partial<Proposal>) =>
    update(items.map((i) => (i.ref === ref ? { ...i, ...p } : i)));

  const [preview, review] = useState(false);
  const goodQty = (n: number) => Number.isInteger(n) && n > 0 && n <= 9999999;
  const suppliers = new Set(items.map((i) => i.vendor.trim())).size;
  const valid =
    items.length && items.every((i) => validVendor(i.vendor) && goodQty(i.qty));
  const cost = (v: Proposal[]) =>
    v.some((i) => i.cost === null || !goodQty(i.qty))
      ? null
      : v.reduce((s, i) => s + i.qty * i.cost!, 0);
  return (
    <section className="draft" ref={panel}>
      <div className="row between">
        <h2 tabIndex={-1}>
          <Truck />
          {preview
            ? t("معاينة أوامر التوريد", "Purchase preview")
            : t("تجهيز التوريد", "Prepare purchase")}
        </h2>
        <bdi>
          {items.every((i) => goodQty(i.qty)) ? (
            <>
              {fmt(cost(items))} {currency}
            </>
          ) : (
            "—"
          )}
        </bdi>
      </div>
      <p>
        {t(
          "ينشأ أمر لكل مورد. التقدير بآخر تكلفة مسجلة لكل صنف، دون محاكاة أو إرسال.",
          "One order per supplier. Estimate uses last recorded costs. No simulation or sending.",
        )}
      </p>
      <div className="draftFeedback" role="status">
        {valid ? (
          <>
            {t("عدد الموردين", "Suppliers")} · {suppliers}　
            {t("الأصناف", "Items")} · {items.length}
          </>
        ) : (
          t(
            "راجع الحقول المحددة قبل المعاينة.",
            "Check the highlighted fields before previewing.",
          )
        )}
      </div>
      {!preview ? (
        items.map((i, index) => (
          <div className="purchaseLine" key={i.ref}>
            <ProductLabel sku={rows.find((r) => r.ref === i.ref)?.k} />
            <label>
              {t("المورد", "Supplier")}
              <input
                aria-label={t("المورد", "Supplier") + " · " + productTitle(rows[index]?.k ?? "")}
                aria-invalid={!validVendor(i.vendor)}
                aria-describedby={
                  !validVendor(i.vendor) ? "vendor-" + index : undefined
                }
                onFocus={() => (lastEdit.current = index * 2)}
                dir="auto"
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
                inputMode="numeric"
                aria-label={t("الكمية", "Quantity") + " · " + productTitle(rows[index]?.k ?? "")}
                aria-invalid={!goodQty(i.qty)}
                aria-describedby={!goodQty(i.qty) ? "qty-" + index : undefined}
                onFocus={() => (lastEdit.current = index * 2 + 1)}
                value={i.qty || ""}
                onChange={(e) => patch(i.ref, { qty: +e.target.value })}
              />
            </label>
            <bdi>
              {goodQty(i.qty) ? (
                <>
                  {fmt(cost([i]))} {currency}
                </>
              ) : (
                "—"
              )}
            </bdi>
            {(!validVendor(i.vendor) || !goodQty(i.qty)) && (
              <div className="lineIssues" role="alert">
                {!validVendor(i.vendor) && (
                  <span id={"vendor-" + index}>
                    {t(
                      "أدخل اسم المورد وتجنّب بدء الاسم برمز مثل = أو +.",
                      "Enter a supplier name without a leading formula sign.",
                    )}
                  </span>
                )}
                {!goodQty(i.qty) && (
                  <span id={"qty-" + index}>
                    {t(
                      "الكمية عدد صحيح من 1 إلى 9,999,999.",
                      "Enter a whole quantity from 1 to 9,999,999.",
                    )}
                  </span>
                )}
              </div>
            )}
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
          <button onClick={() => switchView(false)}>
            {t("تعديل", "Edit")}
          </button>
        )}
        <button
          className="primary"
          disabled={!valid || blocked}
          onClick={async () => {
            if (!preview) {
              switchView(true);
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
  const productTitle = useTitle();
  usePurchaseFocus();
  const [counts, set] = useState<Record<string, string>>({});
  const [message, notice] = useState<{ units: number; total: number } | null>(
    null,
  );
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
  const added = valid
    ? entries.reduce((n, [ref, v]) => n + Number(v) - received(o, ref), 0)
    : 0;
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
        const v = counts[i.ref];
        const invalid = !!v && (!Number.isInteger(+v) || +v <= n || +v > i.qty);
        return (
          <div className="purchaseLine" key={i.ref}>
            <ProductLabel sku={sku(i.ref)} />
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
                  inputMode="numeric"
                  aria-label={
                    t("الإجمالي المستلم", "Total received") + " · " + productTitle(sku(i.ref))
                  }
                  aria-invalid={invalid}
                  aria-describedby={invalid ? "bounds-" + i.ref : undefined}
                  value={counts[i.ref] ?? ""}
                  onChange={(e) => {
                    notice(null);
                    set({ ...counts, [i.ref]: e.target.value });
                  }}
                />
              </label>
            ) : (
              <span dir="ltr">
                {i.qty} × {fmt(i.cost)}
              </span>
            )}
            {active && invalid && (
              <div className="lineIssues" role="alert" id={"bounds-" + i.ref}>
                {t(
                  "أدخل إجماليًا صحيحًا ضمن النطاق",
                  "Enter a whole cumulative total in range",
                )}{" "}
                <bdi dir="ltr">
                  {n + 1} – {i.qty}
                </bdi>
              </div>
            )}
          </div>
        );
      })}
      {!!added && (
        <p className="receiveNote" role="status">
          {t("ستُضاف للرصيد", "To add to stock")} <bdi dir="ltr">+{added}</bdi> ·{" "}
          {t("المستلم بعد التأكيد", "Received after confirmation")}{" "}
          <bdi dir="ltr">
            {done + added} / {total}
          </bdi>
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
                  notice({ units: added, total: done + added });
                }
              }}
            >
              <PackageCheck />
              {t("تسجيل الاستلام", "Record receipt")}
            </button>
            <button
              onClick={() => {
                notice(null);
                set(
                  Object.fromEntries(
                    o.items
                      .filter((i) => received(o, i.ref) < i.qty)
                      .map((i) => [i.ref, String(i.qty)]),
                  ),
                );
              }}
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
      {message && message.total === done && o.status !== "cancelled" && (
        <p role="status" className="good receiveNote">
          <PackageCheck aria-hidden="true" />{" "}
          {t("تم تحديث الرصيد المحلي.", "Local stock updated.")}{" "}
          <bdi dir="ltr">+{message.units}</bdi> · <bdi>{o.id}</bdi> ·{" "}
          <bdi dir="ltr">
            {done} / {total}
          </bdi>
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
        <section className="supplyEmpty">
          <Truck aria-hidden="true" />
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
                  aria-pressed={selected === o}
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
      <section className="receiptLedger">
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
            label={t("سجل حركات الاستلام", "Receipt ledger")}
            t={t}
            labelCells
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
  const option = useOptionLabel();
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
              {option(r.k)}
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
          label={t("تغطية المخزون اليومية", "Daily stock coverage")}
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
