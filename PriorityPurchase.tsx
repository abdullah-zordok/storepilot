import { ProductLabel } from "./productNames";
import { useState, useRef, useLayoutEffect, type ReactNode } from "react";
import { ClipboardList, Truck, CheckCircle2 } from "lucide-react";
import { shift } from "./domain";
import { type Book, type Command, validVendor } from "./supply";
import { type allocate, schedule } from "./priorities";
import type { Stock } from "./Catalog";
import type { T } from "./ui";
import "./review.css";
import { DraftIncrease, draftMatch } from "./DraftIncrease";

type Props = {
  include: boolean;
  protect: boolean;
  plan: ReturnType<typeof allocate>;
  criteria: string;
  catalog: Map<string, Stock>;
  zone: string;
  book: Book;
  dispatch: (c: Command) => Promise<boolean>;
  blocked: boolean;
  t: T;
  ordersPage: () => void;
  fmt: (v: number | null) => string;
  currency: string;
  store: string;
  name: (s: Stock) => string;
  children: ReactNode;
};
type Choice = { qty: string; vendor: string; enabled: boolean };
export function PriorityPurchase({
  include,
  protect,
  plan,
  criteria,
  catalog,
  zone,
  book,
  dispatch,
  blocked,
  t,
  ordersPage,
  fmt,
  currency,
  store,
  name,
  children,
}: Props) {
  const [active, choose] = useState(""),
    [receipt, notice] = useState("");
  const [review, set] = useState<{
    criteria: string;
    rev: number;
    today: string;
    choices: Record<string, Choice>;
  } | null>(null);
  const [saved, done] = useState<string[]>([]),
    [error, fail] = useState(false),
    [busy, wait] = useState(false);
  const lock = useRef(false),
    panel = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef(false);
  const focus = () => {
    pendingFocus.current = true;
  };
  useLayoutEffect(() => {
    if (!pendingFocus.current) return;
    pendingFocus.current = false;
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: "start" });
  });
  const rows = [...plan.bySupplier].flatMap(([vendor, items]) =>
    [...items].map(([ref, r]) => {
      const pool = plan.pools.get(ref)!,
        s = catalog.get(ref)!,
        lead = s.l.leadDays;
      const choice = review?.choices[ref] ?? {
        qty: String(r.qty),
        vendor,
        enabled: !pool.drafts.length,
      };
      const qty = /^\d+$/.test(choice.qty) ? Number(choice.qty) : 0;
      const valid = qty > 0 && qty <= Math.min(9999999, r.qty);
      const eta = shift(plan.today, lead);
      const needs = schedule(r.needs, eta, valid ? qty : 0);
      const subtotal =
        pool.cost === null || !valid || !Number.isSafeInteger(pool.cost * qty)
          ? null
          : pool.cost * qty;
      return {
        s,
        pool,
        choice,
        valid,
        qty,
        eta,
        needs,
        subtotal,
        item: { ref, lead, qty, vendor: choice.vendor.trim(), cost: pool.cost },
      };
    }),
  );
  const selected = rows.filter(
    (r) => r.choice.enabled && !r.pool.drafts.length,
  );
  const groups = new Map<string, typeof rows>();
  for (const r of selected) {
    const k = r.item.vendor;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }
  const stale =
    review &&
    (review.criteria !== criteria ||
      review.rev !== book.rev ||
      review.today !== plan.today);
  const ok =
    review &&
    !busy &&
    !blocked &&
    !stale &&
    !error &&
    selected.length > 0 &&
    selected.every((r) => r.valid && validVendor(r.item.vendor));
  function begin() {
    choose("");
    notice("");
    set({
      criteria,
      rev: book.rev,
      today: plan.today,
      choices: Object.fromEntries(
        rows.map((r) => [
          r.s.ref,
          {
            qty: String(r.pool.short),
            vendor: r.pool.vendor,
            enabled: !r.pool.drafts.length,
          },
        ]),
      ),
    });
    done([]);
    fail(false);
    focus();
  }
  function patch(ref: string, v: Partial<Choice>) {
    if (review)
      set({
        ...review,
        choices: { ...review.choices, [ref]: { ...review.choices[ref], ...v } },
      });
  }
  async function save() {
    if (!ok || !review || lock.current) return;
    lock.current = true;
    wait(true);
    try {
      const success = await dispatch({
        op: "draft",
        review: { rev: review.rev, today: review.today, zone },
        items: selected.map((r) => r.item),
      });
      if (success) {
        done(
          [...groups.keys()].map(
            (_, i) => "PO-" + (1001 + book.orders.length + i),
          ),
        );
        set(null);
      } else fail(true);
    } finally {
      lock.current = false;
      wait(false);
      focus();
    }
  }
  const money = (v: number | null) =>
    v === null || !Number.isSafeInteger(v)
      ? t("غير مكتمل", "Incomplete")
      : fmt(v) + " " + currency;
  const link = (
    <button className="rpOrders" onClick={ordersPage}>
      {t("فتح أوامر التوريد", "Open purchases")}
    </button>
  );
  const row = rows.find((r) => r.s.ref === active);
  const overlaps = rows.filter((r) => r.pool.drafts.length);
  return (
    <div ref={panel} tabIndex={-1} className="rp">
      {!review ? (
        <>
          {saved.length > 0 && (
            <div className="rpHead rpDone" role="status">
              <CheckCircle2 />
              <strong>
                {t("حُفظت محليًا دون اعتماد", "Saved locally without approval")} ·{" "}
                <bdi>{saved.join(" · ")}</bdi>
              </strong>
              {link}
            </div>
          )}
          {!!rows.length && (
            <div className="rpHead">
              <strong>{t("مسودة لكل مورّد", "One draft per supplier")}</strong>
              {overlaps.length > 0 && (
                <span className="rpWarn">
                  {t("أصناف لها مسودات", "Items already drafted")} ·{" "}
                  {overlaps.length}
                </span>
              )}
              <button className="primary rpStart" onClick={begin}>
                <ClipboardList size={17} />
                {t("مراجعة المسودات", "Review drafts")}
              </button>
            </div>
          )}
          {children}
        </>
      ) : (
        <>
          {!row && (
            <div className="rpHead">
              <ClipboardList />
              <h3>{t("مراجعة التوريد", "Purchase review")}</h3>
              <bdi>
                {store} · {currency}
              </bdi>
              <button
                className="rpCancel"
                disabled={busy}
                onClick={() => {
                  set(null);
                  focus();
                }}
              >
                {t("إلغاء", "Cancel")}
              </button>
            </div>
          )}
          {stale || error ? (
            <p role="alert" className="rpWarn">
              {t(
                "تغيّرت البيانات أو تعذر الحفظ. أعد المراجعة قبل المتابعة.",
                "Data changed or save failed. Review again before continuing.",
              )}{" "}
              <button onClick={begin}>
                {t("تحديث المراجعة", "Refresh review")}
              </button>
            </p>
          ) : row ? (
            <DraftIncrease
              key={active}
              {...{
                book,
                plan,
                zone,
                store,
                currency,
                t,
                money,
                include,
                protect,
                blocked,
              }}
              stock={row.s}
              title={name(row.s)}
              back={() => {
                choose("");
                focus();
              }}
              commit={async (c) => {
                if (lock.current || blocked || busy) return;
                lock.current = true;
                wait(true);
                try {
                  if (await dispatch(c)) {
                    set({ ...review, rev: review.rev + 1 });
                    notice(
                      c.id +
                        " · " +
                        (name(row.s) || row.s.k) +
                        " · " +
                        c.prior +
                        " + " +
                        c.delta +
                        " = " +
                        (c.prior + c.delta),
                    );
                    choose("");
                  } else fail(true);
                } finally {
                  wait(false);
                  lock.current = false;
                  focus();
                }
              }}
            />
          ) : (
            <>
              {receipt && (
                <div role="status" className="rpHead rpDone incReceipt">
                  <CheckCircle2 />
                  {t("حُدّثت المسودة فقط", "Draft updated only")}{" "}
                  <bdi dir="ltr">{receipt}</bdi>
                </div>
              )}
              <p>
                {t(
                  "السعر من آخر بند مدفوع متبقٍ في الفترة. الوصول تقديري عند الاعتماد اليوم، وتوزّع الكمية على أقرب المواعيد أولًا.",
                  "Latest retained paid cost in the period. Arrival assumes approval today. Reduced quantities cover earliest dates first.",
                )}
              </p>
              {overlaps.length > 0 && (
                <div className="rpHead incHelp">
                  {t(
                    "يمكن زيادة الكمية في مسودة متوافقة. المسودات لا تُحسب واردًا.",
                    "Increase a matching draft separately. Drafts do not count as incoming.",
                  )}
                  {link}
                </div>
              )}
              {rows.map(
                ({ pool: p, s, choice: c, valid, eta, needs, subtotal }) => {
                  const disabled = !!p.drafts.length;
                  const match = draftMatch(book, p.ref, p.vendor, p.short, t);
                  return (
                    <article className="rpLine" key={p.ref}>
                      <div className="rpTitle">
                        <label>
                          <input
                            type="checkbox"
                            disabled={busy || disabled}
                            checked={!disabled && c.enabled}
                            onChange={(e) =>
                              patch(p.ref, { enabled: e.target.checked })
                            }
                          />
                          <ProductLabel sku={s.k} />
                        </label>
                        
                        <bdi>
                          {validVendor(c.vendor)
                            ? c.vendor.trim()
                            : t("مورد غير محدد", "No supplier")}
                        </bdi>
                      </div>
                      <div className="rpFlow">
                        {[
                          [t("المطلوب", "Demand"), p.demand],
                          [
                            t("من المخزون", "From stock"),
                            p.demand - p.short - p.used,
                          ],
                          [t("من الوارد", "From inbound"), p.used],
                          [t("العجز", "Shortage"), p.short],
                        ].map(([k, v]) => (
                          <span key={k}>
                            {k}
                            <b>{v}</b>
                          </span>
                        ))}
                      </div>
                      {p.lots.map((l) => (
                        <small key={l.id}>
                          <bdi>
                            {l.id} · {l.date}
                          </bdi>{" "}
                          · {t("احتُسب", "Counted")} {l.qty - l.left} / {l.qty}
                        </small>
                      ))}
                      {!!(p.overdue + p.pending) && (
                        <small>
                          {t(
                            "متأخر أو غير مؤرخ مستبعد",
                            "Overdue or undated excluded",
                          )}{" "}
                          · {p.overdue + p.pending}
                        </small>
                      )}
                      {disabled ? (
                        <div className="incEntry">
                          <strong>{t("مسودة قائمة", "Already drafted")}</strong>
                          <bdi>
                            {p.drafts
                              .map((d) => d.id + " × " + d.qty)
                              .join(", ")}
                          </bdi>
                          {match.reason ? (
                            <span className="incReason">{match.reason}</span>
                          ) : (
                            <button
                              className="primary incStart"
                              disabled={blocked || busy}
                              onClick={() => {
                                choose(s.ref);
                                notice("");
                                focus();
                              }}
                            >
                              {t("مراجعة الزيادة", "Review increase")}{" "}
                              <bdi dir="ltr">+{match.max}</bdi>
                            </button>
                          )}
                        </div>
                      ) : (
                        c.enabled && (
                          <>
                            <div className="rpFields">
                              {!validVendor(p.vendor) && (
                                <label>
                                  {t("المورّد لهذه المسودة", "Draft supplier")}
                                  <input
                                    maxLength={64}
                                    value={c.vendor}
                                    aria-invalid={!validVendor(c.vendor)}
                                    onChange={(e) =>
                                      patch(p.ref, { vendor: e.target.value })
                                    }
                                  />
                                  {!validVendor(c.vendor) && (
                                    <small className="rpWarn">
                                      {t(
                                        "أدخل اسمًا صالحًا",
                                        "Enter a valid name",
                                      )}
                                    </small>
                                  )}
                                </label>
                              )}
                              <label>
                                {t("كمية الشراء", "Order quantity")}
                                <input
                                  className="rpQty"
                                  aria-invalid={!valid}
                                  inputMode="numeric"
                                  maxLength={8}
                                  value={c.qty}
                                  onChange={(e) =>
                                    patch(p.ref, {
                                      qty: e.target.value.replace(
                                        /[٠-٩]/g,
                                        (d) => String(d.charCodeAt(0) - 1632),
                                      ),
                                    })
                                  }
                                />
                                {!valid && (
                                  <small className="rpWarn">
                                    1 – {Math.min(p.short, 9999999)}
                                  </small>
                                )}
                              </label>
                              <div>
                                {t("تكلفة الوحدة", "Unit cost")}
                                <bdi>
                                  {p.cost === null
                                    ? t("تكلفة مفقودة", "Missing cost")
                                    : money(p.cost)}
                                </bdi>
                              </div>
                              <div>
                                {t("الإجمالي", "Line total")}
                                <bdi>{money(subtotal)}</bdi>
                              </div>
                              <div>
                                {t("وصول متوقع", "Est. arrival")}
                                <bdi>{eta}</bdi>
                              </div>
                            </div>
                            <div className="rpDates">
                              {needs.map((n) => (
                                <span
                                  key={n.name}
                                  className={n.late && n.units ? "rpWarn" : ""}
                                >
                                  <bdi>
                                    {n.name} ·{" "}
                                    {n.due || t("دون موعد", "No date")} ·{" "}
                                    {n.units}/{n.qty}
                                  </bdi>{" "}
                                  {n.late &&
                                    n.units > 0 &&
                                    t("بعد الموعد", "Late")}
                                </span>
                              ))}
                            </div>
                          </>
                        )
                      )}
                    </article>
                  );
                },
              )}
              <>
                {selected.some((r) => r.pool.cost === null) && (
                  <p className="rpWarn" role="status">
                    {t(
                      "التكلفة المفقودة ستبقى بلا قيمة في المسودة. راجعها قبل الاعتماد.",
                      "Missing costs stay blank in the draft. Check before approval.",
                    )}
                  </p>
                )}
                <div className="rpSummary">
                  {[...groups].map(([vendor, g]) => (
                    <div key={vendor}>
                      <Truck size={18} />
                      <strong>
                        {vendor || t("مورد غير محدد", "No supplier")}
                      </strong>
                      <span>
                        {g.every((r) => r.valid)
                          ? g.reduce((n, r) => n + r.qty, 0)
                          : "—"}{" "}
                        {t("وحدة", "units")}
                      </span>
                      <bdi>
                        {money(
                          g.some((r) => r.subtotal === null)
                            ? null
                            : g.reduce((n, r) => n + r.subtotal!, 0),
                        )}
                      </bdi>
                    </div>
                  ))}
                </div>
                <div className="rpHead">
                  <span>
                    {t(
                      "حفظ محلي فقط دون إرسال أو حجز مخزون.",
                      "Local only. No sending or stock reservation.",
                    )}
                  </span>
                  <button
                    className="primary rpSave"
                    disabled={!ok}
                    onClick={save}
                  >
                    {t("حفظ المسودات", "Save drafts")} ({groups.size})
                  </button>
                </div>
              </>
            </>
          )}
        </>
      )}
    </div>
  );
}
