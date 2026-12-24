import { ProductLabel, useOptionLabel } from "./productNames";
import "./count.css";
import "./returns.css";
import { useState, useRef } from "react";
import {
  Undo2,
  Download,
  PackageCheck,
  History,
  CheckCircle2,
} from "lucide-react";
import { Drawing, local, type Stock } from "./Catalog";
import {
  lots,
  replaced,
  returnReasons,
  vendorEvents,
  type ReturnReason,
  type Book,
  type Command,
} from "./supply";
import type { Line } from "./domain";
import type { T } from "./ui";

type Props = {
  stocks: Stock[];
  inventory: Map<string, Line[]>;
  book: Book;
  blocked: boolean;
  dispatch: (cmd: Command) => Promise<boolean>;
  t: T;
  demo: boolean;
  currency: string;
  store: string;
  initial?: string;
  orders: () => void;
  download: (rows: (string | number | null)[][]) => void;
};
export function SupplierReturns({
  stocks,
  inventory,
  book,
  blocked,
  dispatch,
  t,
  demo,
  currency,
  store,
  initial,
  orders,
  download,
}: Props) {
  const batches = lots(book),
    byRef = new Map(stocks.map((s) => [s.ref, s]));
  const [batch, select] = useState(initial ?? batches[0]?.batch);
  const [parent, receive] = useState(""),
    [value, input] = useState(""),
    [reason, choose] = useState<ReturnReason | "">(""),
    [exchange, toggle] = useState(false);
  const [rev, pin] = useState<number | null>(null),
    [preview, review] = useState(false),
    [failed, fail] = useState(false),
    [saved, success] = useState(0);
  const [filter, show] = useState(""),
    [kind, type] = useState(""),
    [limit, more] = useState(30);
  const option = useOptionLabel();
  const lock = useRef(false),
    panel = useRef<HTMLElement>(null);
  const lot = batches.find((b) => b.batch === batch),
    stock = lot && byRef.get(lot.ref);
  const heading = t("الإرجاع للمورّد", "Supplier returns");
  if (!lot || !stock)
    return (
      <section className="rt">
        <h2>
          <Undo2 />
          {heading}
        </h2>
        <p>
          {batches.length
            ? t(
                "الإيصال غير متاح في هذا المتجر.",
                "Receipt unavailable in this store.",
              )
            : t(
                "سجّل استلامًا في أمر توريد أولًا. ستظهر الدفعات هنا.",
                "Record a purchase receipt first. Received batches will appear here.",
              )}
        </p>
        <button onClick={orders}>
          {t("عرض أوامر التوريد", "View purchases")}
        </button>
      </section>
    );
  const labels: Record<ReturnReason, string> = {
    defect: t("عيب في المنتج", "Product defect"),
    wrong: t("صنف غير مطابق", "Wrong item"),
    transit: t("تلف أثناء النقل", "Transit damage"),
    surplus: t("كمية زائدة", "Excess stock"),
  };
  const { l, k, ref, demand, pending } = stock;
  const all = book.returns ?? [],
    open = all.filter((r) => r.replace && replaced(r) < r.qty);
  const target = all.find((r) => r.id === parent),
    isIn = !!target;
  const stale = failed || (rev !== null && rev !== book.rev);
  const max = target
    ? target.qty - replaced(target)
    : Math.min(lot.remaining, l.onHand);
  const qty = Number(value),
    valid =
      /^\d+$/.test(value) &&
      Number.isSafeInteger(qty) &&
      qty > 0 &&
      qty <= max &&
      !stale;
  const before = l.onHand - saved;
  const delta = valid ? (isIn ? qty : -qty) : 0,
    after = l.onHand + delta;
  const days = (n: number) => (demand > 0 ? (n / demand).toFixed(1) : "—");
  const date = (time: number) =>
    new Date(time).toLocaleString(t("ar-EG-u-nu-latn", "en-GB"), {
      dateStyle: "medium",
      timeStyle: "short",
    });
  const events = vendorEvents(book).filter(
    (m) =>
      (!filter || filter === m.batch) &&
      (!kind || (kind === "in") === m.delta > 0),
  );
  const action = t("استلام بديل", "Receive replacement");
  const out = t("إرجاع", "Return"),
    incoming = t("بديل مستلم", "Replacement received");
  function reset(code = batch, id = "") {
    select(code);
    receive(id);
    input("");
    choose("");
    toggle(false);
    pin(id ? book.rev : null);
    review(false);
    fail(false);
    success(0);
  }
  function start() {
    pin(rev ?? book.rev);
  }
  async function submit() {
    if (
      blocked ||
      lock.current ||
      !valid ||
      !preview ||
      rev === null ||
      (!target && !reason)
    )
      return;
    lock.current = true;
    try {
      const id = crypto.randomUUID();
      const ok = await dispatch(
        target
          ? {
              op: "replace",
              parent: target.id,
              total: replaced(target) + qty,
              id,
              revision: rev,
            }
          : {
              op: "sendBack",
              batch: lot!.batch,
              ref,
              id,
              qty,
              replace: exchange,
              reason: reason as ReturnReason,
              base: inventory.get(k)![0].onHand,
              expected: l.onHand,
              revision: rev,
            },
      );
      if (ok) {
        reset();
        success(delta);
        show("");
        type("");
      } else fail(true);
    } catch {
      fail(true);
    } finally {
      lock.current = false;
    }
  }
  const options = batches.map((b) => (
    <option key={b.batch} value={b.batch}>
      {b.batch} · {option(byRef.get(b.ref)?.k ?? "")} ·{" "}
      {new Date(b.time).toLocaleString("sv-SE").slice(0, 16)}
    </option>
  ));
  function exportLog() {
    const receipts = new Map(batches.map((b) => [b.batch, b]));
    const links = new Map(all.map((r) => [r.id, r]));
    download([
      [
        "UTC",
        "store",
        "currency",
        "supplier",
        "order",
        "receipt",
        "sku",
        "movement",
        "delta",
        "reason",
        "replacementRequested",
        "returnId",
        "movementId",
      ],
      ...events.map((m) => [
        new Date(m.time).toISOString(),
        store,
        currency,
        receipts.get(m.batch)!.vendor,
        receipts.get(m.batch)!.order,
        m.batch,
        byRef.get(m.ref)!.k,
        m.delta > 0 ? "replacement" : "return",
        m.delta,
        m.reason,
        links.get(m.parent)?.replace ? "yes" : "no",
        m.parent,
        m.id,
      ]),
    ]);
  }
  return (
    <div className="rt">
      <section tabIndex={-1} ref={panel}>
        <div className="rtHead">
          <h2>
            <Undo2 />
            {heading}
          </h2>
          <label>
            {t("الإيصال", "Receipt")}
            <select
              data-testid="batch"
              dir="ltr"
              disabled={blocked || preview || isIn}
              value={batch}
              onChange={(e) => reset(e.target.value)}
            >
              {options}
            </select>
          </label>
        </div>
        <div className="rtGrid">
          <div className="rtProduct">
            <div className="countItem">
              <div className="countImage">
                <Drawing l={demo ? l : { ...l, name: undefined }} />
              </div>
              <div>
                <h2>{demo ? local(l.name, t) : l.name || k}</h2>
                <bdi>{k}</bdi> · <bdi>{lot.vendor}</bdi>
              </div>
            </div>
            <div className="rtNumbers">
              {[
                [t("المستلم", "Received"), lot.qty],
                [t("المُرجع", "Returned"), lot.qty - lot.remaining],
                [t("متبقي الدفعة", "Batch left"), lot.remaining],
              ].map(([name, n]) => (
                <div key={name}>
                  {name}
                  <strong>{n}</strong>
                </div>
              ))}
            </div>
            <div className="rtChart" aria-live="polite">
              <div>
                <span>{t("المتاح", "On hand")}</span>
                <span>{t("أيام التغطية", "Days of cover")}</span>
              </div>
              {[before, after].map((n, i) => (
                <div key={i}>
                  <span>
                    {i
                      ? t("بعد", "After")
                      : saved
                        ? t("قبل", "Before")
                        : t("الآن", "Now")}{" "}
                    <strong
                      data-testid={i ? "after" : saved ? "prior" : "before"}
                    >
                      {n}
                    </strong>
                  </span>
                  <i>
                    <i
                      style={{
                        width: (100 * n) / Math.max(1, after, before) + "%",
                      }}
                    />
                  </i>
                  <strong>{days(n)}</strong>
                </div>
              ))}
            </div>
            <small>
              {demand > 0
                ? t("متوسط الطلب اليومي", "Daily demand") +
                  " · " +
                  demand.toFixed(2)
                : t(
                    "لا طلب في الفترة لحساب التغطية",
                    "No demand in this period to estimate cover",
                  )}
            </small>
          </div>
          <div className="rtAction">
            {stale ? (
              <div role="alert">
                <h2>{t("لم تُسجل الحركة", "Movement not saved")}</h2>
                <p>
                  {t(
                    "قد يكون الرصيد تغيّر. حدّث الإيصالات ثم راجع الكمية.",
                    "Stock may have changed. Refresh receipts and review the quantity.",
                  )}
                </p>
                <button onClick={() => (failed ? location.reload() : reset())}>
                  {t("تحديث الإيصالات", "Refresh receipts")}
                </button>
              </div>
            ) : saved ? (
              <div role="status" className="rtSaved">
                <h2>
                  <CheckCircle2 />
                  {saved > 0
                    ? incoming
                    : t("تم تسجيل الإرجاع", "Return recorded")}
                </h2>
                <p>
                  <bdi>{lot.batch}</bdi> ·{" "}
                  <strong dir="ltr">
                    {saved > 0 ? "+" : ""}
                    {saved}
                  </strong>
                </p>
                <p>
                  {t("المتاح الآن", "On hand now")}{" "}
                  <span data-testid="before">{l.onHand}</span> ·{" "}
                  {t("بدائل منتظرة للصنف", "Replacements due for item")}{" "}
                  {pending}
                </p>
                <button onClick={() => reset()}>
                  {t("إرجاع جديد", "New return")}
                </button>
              </div>
            ) : (
              <>
                <h2>
                  {preview
                    ? t("مراجعة الحركة", "Review movement")
                    : isIn
                      ? action
                      : t("تفاصيل الإرجاع", "Return details")}
                </h2>
                {preview ? (
                  <div className="rtReview">
                    <strong dir="ltr">
                      {delta > 0 ? "+" : ""}
                      {delta}
                    </strong>
                    <div>
                      {isIn ? incoming : out} ·{" "}
                      {labels[target?.reason || (reason as ReturnReason)]}
                      <br />
                      <bdi>{lot.batch}</bdi>
                    </div>
                  </div>
                ) : max > 0 ? (
                  <div className="rtFields">
                    <label>
                      <span>
                        {isIn
                          ? t("الواصل الآن", "Arrived now")
                          : t("الكمية", "Quantity")}{" "}
                        <bdi dir="ltr">(1–{max})</bdi>
                      </span>
                      <input
                        data-testid="returnQty"
                        inputMode="numeric"
                        value={value}
                        aria-invalid={!!value && !valid}
                        placeholder="0"
                        onChange={(e) => {
                          start();
                          input(
                            e.target.value.replace(/[٠-٩]/g, (d) =>
                              String(d.charCodeAt(0) - 1632),
                            ),
                          );
                        }}
                      />
                    </label>
                    {!isIn && (
                      <label>
                        {t("السبب", "Reason")}
                        <select
                          data-testid="returnReason"
                          value={reason}
                          onChange={(e) => {
                            start();
                            choose(e.target.value as ReturnReason);
                          }}
                        >
                          <option value="">
                            {t("اختر السبب", "Select reason")}
                          </option>
                          {returnReasons.map((r) => (
                            <option key={r} value={r}>
                              {labels[r]}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                ) : (
                  <p>
                    {lot.remaining
                      ? t("لا رصيد متاح لهذا الصنف.", "No stock available.")
                      : t("أُرجعت الدفعة بالكامل.", "Entire batch returned.")}
                  </p>
                )}
                {value && !valid && (
                  <span role="alert">
                    {t(
                      "أدخل عددًا صحيحًا من 1 إلى ",
                      "Enter a whole number from 1 to ",
                    )}
                    {max}
                  </span>
                )}
                {!isIn && !preview && max > 0 && (
                  <label className="rtCheck">
                    <input
                      type="checkbox"
                      checked={exchange}
                      onChange={(e) => {
                        start();
                        toggle(e.target.checked);
                      }}
                    />
                    {t("تتبّع بديل من المورّد", "Track a supplier replacement")}
                  </label>
                )}
                {exchange || isIn ? (
                  <p>
                    {t("بدائل منتظرة للصنف", "Replacements due for item")}{" "}
                    <bdi>
                      {pending} → {pending - delta}
                    </bdi>{" "}
                    ·{" "}
                    {t(
                      "تُضاف للمتاح عند الاستلام فقط.",
                      "Added to stock only upon receipt.",
                    )}
                  </p>
                ) : (
                  <p>
                    {t(
                      "دون بديل. حركة مخزون فقط، بلا استرداد مالي.",
                      "No replacement. Stock only, no financial refund.",
                    )}
                  </p>
                )}
                <div className="row">
                  {preview ? (
                    <>
                      <button
                        className="primary"
                        data-testid="post"
                        disabled={blocked}
                        onClick={submit}
                      >
                        {isIn
                          ? t("تأكيد البديل", "Confirm receipt")
                          : t("تأكيد الإرجاع", "Confirm return")}
                      </button>
                      <button disabled={blocked} onClick={() => review(false)}>
                        {t("تعديل", "Edit")}
                      </button>
                    </>
                  ) : (
                    max > 0 && (
                      <button
                        className="primary"
                        data-testid="review"
                        disabled={!valid || (!isIn && !reason) || blocked}
                        onClick={() => review(true)}
                      >
                        {isIn
                          ? t("معاينة الاستلام", "Review receipt")
                          : t("معاينة الإرجاع", "Review return")}
                      </button>
                    )
                  )}
                  {(isIn || rev !== null) && (
                    <button disabled={blocked} onClick={() => reset()}>
                      {t("إلغاء", "Cancel")}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </section>
      {open.length > 0 && (
        <section className="rtOpen">
          <h2>
            <PackageCheck />
            {t("بدائل بانتظار الاستلام", "Awaiting replacements")} ·{" "}
            {open.length}
          </h2>
          {open.map((r) => (
            <article key={r.id}>
              <div>
                <ProductLabel sku={byRef.get(r.ref)?.k} /> · <bdi>{r.batch}</bdi>
                <small>
                  {labels[r.reason]} · {date(r.time)} · {r.id.slice(0, 6)}
                </small>
              </div>
              <div>
                {t("المستلم", "Received")}{" "}
                <bdi dir="ltr">
                  {replaced(r)} / {r.qty}
                </bdi>
                <progress value={replaced(r)} max={r.qty} />
              </div>
              <button
                disabled={blocked || rev !== null}
                onClick={() => {
                  reset(r.batch, r.id);
                  panel.current?.focus();
                  panel.current?.scrollIntoView({ block: "center" });
                }}
              >
                {action}
              </button>
            </article>
          ))}
        </section>
      )}
      <section className="rtLog">
        <div className="rtHead">
          <h2>
            <History />
            {t("سجل الإرجاع والبدائل", "Returns & replacements")} ·{" "}
            {events.length}
          </h2>
          <div className="row">
            <select
              aria-label={t("نوع الحركة", "Movement type")}
              value={kind}
              onChange={(e) => type(e.target.value)}
            >
              <option value="">{t("كل الحركات", "All movements")}</option>
              <option value="out">{out}</option>
              <option value="in">{incoming}</option>
            </select>
            <select
              aria-label={t("تصفية بالإيصال", "Filter by receipt")}
              value={filter}
              onChange={(e) => show(e.target.value)}
            >
              <option value="">{t("كل الإيصالات", "All receipts")}</option>
              {options}
            </select>
            <button disabled={!events.length} onClick={exportLog}>
              <Download />
              CSV
            </button>
          </div>
        </div>
        {events.slice(0, limit).map((m) => (
          <article key={m.id}>
            <div>
              <ProductLabel sku={byRef.get(m.ref)?.k} /> · <bdi>{m.batch}</bdi>
              <small>
                {date(m.time)} · {m.parent.slice(0, 6)}
              </small>
            </div>
            <div>
              {m.delta > 0 ? incoming : out}
              <small>{labels[m.reason]}</small>
            </div>
            <strong dir="ltr" className={m.delta > 0 ? "plus" : "minus"}>
              {m.delta > 0 ? "+" : ""}
              {m.delta}
            </strong>
          </article>
        ))}
        {!events.length && (
          <p>{t("لا حركات مطابقة حتى الآن.", "No matching movements yet.")}</p>
        )}
        {events.length > limit && (
          <button onClick={() => more(limit + 30)}>
            {t("المزيد", "More")}
          </button>
        )}
      </section>
    </div>
  );
}
