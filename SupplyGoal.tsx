import { useRef, useState } from "react";
import { Truck, Download, CheckCircle2, CalendarDays } from "lucide-react";
import {
  type Book,
  type Command,
  activeGoal,
  requirements,
  validVendor,
  storeDay,
} from "./supply";
import { SupplierPreview } from "./Purchasing";
import { type Stock, Drawing, local } from "./Catalog";
import type { Input, Part } from "./bundles";
import type { T } from "./ui";
import "./goal.css";
export type Purchasing = {
  book: Book;
  blocked: boolean;
  dispatch: (c: Command) => Promise<boolean>;
  ordersPage: () => void;
  compare: (seed: {
    parts: { ref: string; units: number }[];
    qty: number;
    due: string;
  }) => void;
};
type Props = {
  purchasing: Purchasing;
  pair: [Stock, Stock];
  parts: (Part & { date: string })[];
  input: Input;
  target: string;
  setTarget: (v: string) => void;
  due: string;
  setDue: (v: string) => void;
  include: boolean;
  toggle: (v: boolean) => void;
  vendors: string[];
  assign: (v: string[]) => void;
  demo: boolean;
  t: T;
  currency: string;
  store: string;
  fingerprint: string;
  start: string;
  end: string;
  download: (rows: (string | number | null)[][]) => void;
  fmt: (v: number | null) => string;
};
export function SupplyGoal({
  purchasing: { book, blocked, dispatch, ordersPage, compare },
  pair,
  parts,
  input,
  target,
  setTarget,
  due,
  setDue,
  include,
  toggle,
  vendors,
  assign,
  demo,
  t,
  currency,
  store,
  fingerprint,
  start,
  end,
  download,
  fmt,
}: Props) {
  const [review, pin] = useState<{ rev: number; today: string } | null>(null),
    [error, fail] = useState(false),
    [saved, done] = useState(false);
  const lock = useRef(false),
    panel = useRef<HTMLDivElement>(null);
  const zone = pair[0].l.timezone,
    today = storeDay(Date.now(), zone);
  const plan = requirements(
    book,
    pair.map((s, i) => ({
      ref: s.ref,
      units: i ? input.b : input.a,
      available: s.l.onHand,
      cost: parts[i].cost,
      lead: s.l.leadDays,
    })),
    /^\d{1,4}$/.test(target) ? Number(target) : 0,
    due,
    include,
    zone,
  );
  const lines = plan?.lines ?? [];
  const items = lines.flatMap((l, i) =>
    l.buy
      ? [
          {
            ref: l.ref,
            vendor: vendors[i].trim(),
            cost: l.cost,
            qty: l.buy,
            lead: l.lead,
          },
        ]
      : [],
  );
  const existing = plan ? activeGoal(book, plan.goal.key) : [];
  const stale =
    error || (!!review && (review.rev !== book.rev || today !== review.today));
  const valid =
    !!plan &&
    items.length > 0 &&
    items.every((i) => validVendor(i.vendor)) &&
    !existing.length &&
    !blocked;
  const money = (v: number | null) =>
    v === null ? t("غير مكتملة", "Incomplete") : fmt(v) + " " + currency;
  const exportCsv = () => {
    if (!plan) return;
    download([
      [
        "source",
        "fingerprint",
        "store",
        "currency",
        "from",
        "to",
        "asOf",
        "zone",
        "revision",
        "target",
        "needBy",
        "includeEligible",
        "etaRule",
        "pricing",
        "value",
        "sku",
        "perBundle",
        "required",
        "onHand",
        "gapNow",
        "eligible",
        "afterDeadline",
        "pastDue",
        "undated",
        "openOrders_ETA_units_class",
        "buy",
        "supplier",
        "leadDays",
        "ifIssuedToday",
        "unitCost",
        "costSource",
        "costDate",
        "lineCost",
        "totalCost",
        "activeGoalOrders",
      ],
      ...lines.map((l, i) => [
        demo ? "sample" : "import",
        fingerprint,
        store,
        currency,
        start,
        end,
        today,
        zone,
        book.rev,
        Number(target),
        due,
        include ? "yes" : "no",
        "issue day + lead days",
        input.mode,
        input.value / 100,
        pair[i].k,
        l.units,
        l.required,
        l.available,
        l.short,
        l.eligible,
        l.late,
        l.overdue,
        l.unknown,
        l.arrivals
          .map((a) => [a.id, a.eta, a.qty, a.kind].join(" "))
          .join(" | "),
        l.buy,
        validVendor(vendors[i]) ? vendors[i].trim() : "",
        l.lead,
        l.earliest,
        l.cost === null ? null : l.cost / 100,
        "latest retained paid line in period",
        parts[i].date,
        l.amount === null ? null : l.amount / 100,
        plan.total === null ? null : plan.total / 100,
        existing.map((o) => o.id).join(" "),
      ]),
    ]);
  };
  function reset() {
    pin(null);
    fail(false);
    done(false);
    top();
  }
  function top() {
    requestAnimationFrame(() => {
      const d = panel.current?.closest("dialog");
      if (d) d.scrollTop = 0;
      panel.current?.focus({ preventScroll: true });
    });
  }
  async function confirm() {
    if (!valid || !review || !plan || stale || lock.current) return;
    lock.current = true;
    try {
      const ok = await dispatch({ op: "draft", items, goal: plan.goal });
      if (ok) {
        pin(null);
        done(true);
      } else fail(true);
    } finally {
      lock.current = false;
      top();
    }
  }
  const eta = t("الوصول التقديري", "Estimated arrival");
  const total = t("تكلفة سد النقص", "Shortage cost");
  const heading = saved
    ? t("حُفظت المسودات محليًا", "Drafts saved locally")
    : review
      ? t("معاينة حسب المورد", "Supplier preview")
      : t("هدف الباقات", "Bundle target");
  const noDate = t("بلا موعد", "Undated");
  return (
    <div className="goal" ref={panel} tabIndex={-1}>
      <div className="goalTitle">
        <h2>
          {saved ? <CheckCircle2 /> : <Truck />}
          {heading}
        </h2>
        <button disabled={!plan || stale} onClick={exportCsv}>
          <Download /> CSV
        </button>
      </div>
      {stale ? (
        <div role="alert">
          <p>
            {t(
              "لم تُحفظ المسودات. تغيّر السجل أو تعذّر الحفظ. راجع الكميات مجددًا.",
              "Drafts not saved. Stock or orders changed, or storage failed. Review the quantities again.",
            )}
          </p>
          <button onClick={reset}>{t("مراجعة الرصيد", "Review stock")}</button>
        </div>
      ) : (
        <>
          {!review && !saved ? (
            <div className="goalForm">
              <label>
                {t("عدد الباقات", "Bundles")}
                <input
                  className="targetQty"
                  value={target}
                  inputMode="numeric"
                  onChange={(e) =>
                    setTarget(
                      e.target.value.replace(/[٠-٩]/g, (d) =>
                        String(d.charCodeAt(0) - 1632),
                      ),
                    )
                  }
                />
              </label>
              <label>
                {t("تاريخ الحاجة (اختياري)", "Need by (optional)")}
                <input
                  type="date"
                  min={today}
                  value={due}
                  onChange={(e) => setDue(e.target.value)}
                />
              </label>
              <label className="countIncoming">
                <input
                  type="checkbox"
                  checked={include}
                  onChange={(e) => toggle(e.target.checked)}
                />
                {t("احتساب الوارد المؤهل", "Count eligible inbound")}
              </label>
            </div>
          ) : (
            <p className="goalSummary">
              {target} {t("باقة", "bundles")} · <bdi>{due || noDate}</bdi> ·{" "}
              {include
                ? t("مع الوارد المؤهل", "Including eligible inbound")
                : t("المتاح فقط", "On hand only")}{" "}
              · {money(plan?.total ?? null)}
            </p>
          )}
          {!plan ? (
            <p role="alert">
              {t(
                "أدخل عددًا صحيحًا من 1 إلى 9999 وتاريخًا من اليوم فصاعدًا أو اترك التاريخ فارغًا.",
                "Enter 1–9,999 whole bundles and leave the date empty or choose today or later.",
              )}
            </p>
          ) : (
            <>
              {existing.length > 0 && (
                <div className="goalExisting" role="status">
                  <strong>
                    {saved
                      ? t(
                          "لم تُعتمد الأوامر ولم يُحجز مخزون.",
                          "No orders issued or stock reserved.",
                        )
                      : t(
                          "يوجد توريد نشط لنفس الكميات. راجعه لتجنب التكرار.",
                          "Orders already exist for these quantities. Review them to avoid duplicates.",
                        )}
                  </strong>
                  {existing.map((o) => (
                    <div key={o.id}>
                      <bdi>{o.id}</bdi> · <bdi>{o.vendor}</bdi> ·{" "}
                      {o.status === "draft"
                        ? t("مسودة", "Draft")
                        : t("معتمد محليًا", "Issued locally")}
                    </div>
                  ))}
                  <button onClick={ordersPage}>
                    {t("فتح أوامر التوريد", "Open purchases")}
                  </button>
                </div>
              )}
              {review || saved ? (
                <div className="draft">
                  {!saved &&
                    due &&
                    lines.some((l) => l.buy && l.earliest > due) && (
                      <p role="alert">
                        {t(
                          "قد يصل بعض النقص بعد تاريخ الحاجة حتى لو اعتُمد الطلب اليوم.",
                          "Some items may arrive after the deadline even if issued today.",
                        )}
                      </p>
                    )}
                  <SupplierPreview
                    items={items}
                    rows={pair}
                    demo={demo}
                    t={t}
                    currency={currency}
                    fmt={(n) =>
                      n === null ? t("غير مكتمل", "Incomplete") : fmt(n)
                    }
                  />
                </div>
              ) : (
                <>
                  <div className="goalLines">
                    {lines.map((l, i) => {
                      const { k, ref, l: s } = pair[i];
                      const metrics = [
                        [t("المطلوب", "Required"), l.required],
                        [t("المتاح", "On hand"), l.available],
                        [t("العجز الآن", "Gap now"), l.short],
                      ];
                      const arrivals = [
                        [
                          due ? t("في الموعد", "On time") : t("مؤرّخ", "Dated"),
                          l.eligible,
                        ],
                        [t("بعد الموعد", "After date"), l.late],
                        [t("متأخر", "Overdue"), l.overdue],
                        [noDate, l.unknown],
                      ];
                      return (
                        <div className="goalPart" key={ref}>
                          <div className="goalItem">
                            <div className="pairPic">
                              <Drawing
                                l={demo ? s : { ...s, name: undefined }}
                              />
                            </div>
                            <div>
                              <strong>
                                {[s.name, s.variant]
                                  .filter(Boolean)
                                  .map((v) => (demo ? local(v, t) : v))
                                  .join(" · ") || k}
                              </strong>
                              <small>
                                <bdi>{k}</bdi> ·{" "}
                                <bdi dir="ltr">
                                  {l.units} × {target} = {l.required}
                                </bdi>
                              </small>
                            </div>
                          </div>
                          <div className="goalNumbers">
                            {metrics.map(([label, n]) => (
                              <div key={label}>
                                {label}
                                <strong>{n}</strong>
                              </div>
                            ))}
                          </div>
                          <div className="arrivalNumbers">
                            {arrivals.map(([label, n]) => (
                              <div key={label}>
                                {label}
                                <strong>{n}</strong>
                              </div>
                            ))}
                          </div>
                          {!!l.arrivals.length && (
                            <details>
                              <summary>
                                {eta} · {l.arrivals.length}
                              </summary>
                              {l.arrivals.map((a) => (
                                <small key={a.id}>
                                  <bdi>{a.id}</bdi> · <bdi>{a.eta}</bdi> ·{" "}
                                  {a.qty}
                                </small>
                              ))}
                            </details>
                          )}
                          <div className="goalBuy">
                            <span>
                              {t("للشراء", "To buy")}{" "}
                              <strong data-testid="buy">{l.buy}</strong>
                            </span>
                            <bdi>{money(l.amount)}</bdi>
                          </div>
                          <small>
                            {t("تكلفة الوحدة", "Unit cost")} ·{" "}
                            <bdi>{money(l.cost)}</bdi> ·{" "}
                            <bdi>{parts[i].date}</bdi>
                          </small>
                          {l.buy > 0 && (
                            <>
                              <label>
                                {t("المورد", "Supplier")}
                                <input
                                  maxLength={64}
                                  value={vendors[i]}
                                  onChange={(e) =>
                                    assign(
                                      vendors.map((v, j) =>
                                        i === j ? e.target.value : v,
                                      ),
                                    )
                                  }
                                />
                              </label>
                              {!validVendor(vendors[i].trim()) && (
                                <small role="alert">
                                  {t(
                                    "أدخل اسم مورد صالحًا للمعاينة.",
                                    "Enter a valid supplier to preview.",
                                  )}
                                </small>
                              )}
                              <small
                                className={
                                  due && l.earliest > due ? "tooLate" : ""
                                }
                              >
                                {t("إذا اعتُمد اليوم", "If issued today")} ·{" "}
                                <bdi>{l.earliest}</bdi>
                                {due &&
                                  l.earliest > due &&
                                  t(" · بعد الحاجة", " · After deadline")}
                              </small>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <small className="goalNote">
                    <CalendarDays />
                    {t(
                      "الوارد من أوامر معتمدة محليًا. التاريخ تقديري من يوم الاعتماد والمهلة. يُستبعد ما فات موعده وما بلا تاريخ. دون موعد حاجة يُحتسب كل مؤرّخ لم يتأخر عند تفعيل الخيار.",
                      "Inbound comes from locally issued orders. ETA uses issue date plus lead time. Overdue and undated units are excluded. Without a deadline, the option includes all remaining dated units.",
                    )}
                  </small>
                  <small>
                    {t(
                      "التقدير بآخر تكلفة لبند مدفوع غير مرتجع بالكامل في الفترة. لا حجز أو اعتماد تلقائي.",
                      "Estimated from the latest retained paid line in the period. No reservation or automatic issue.",
                    )}
                  </small>
                </>
              )}
              {plan.total === null && (
                <p role="alert">
                  {t(
                    "تكلفة ناقصة. لا يمكن تحديد الإجمالي.",
                    "Missing unit cost. Total unavailable.",
                  )}
                </p>
              )}
              {!items.length && (
                <p className="enough">
                  {t(
                    "لا نقص وفق الافتراضات الحالية.",
                    "No shortage under these assumptions.",
                  )}
                </p>
              )}
              {!review && (
                <button
                  className="comparePlan"
                  onClick={() =>
                    compare({
                      qty: Number(target),
                      due,
                      parts: lines.map((l) => ({ ref: l.ref, units: l.units })),
                    })
                  }
                >
                  {t("مقارنة مع أهداف أخرى", "Compare with other targets")}
                </button>
              )}
              {!saved && !existing.length && items.length > 0 && (
                <div className="goalFooter">
                  <div>
                    <small>{total}</small>
                    <strong>{money(plan.total)}</strong>
                  </div>
                  {review && (
                    <button onClick={reset} disabled={blocked}>
                      {t("تعديل", "Edit")}
                    </button>
                  )}
                  <button
                    disabled={!valid}
                    className="primary"
                    onClick={
                      review
                        ? confirm
                        : () => {
                            pin({ rev: book.rev, today });
                            top();
                          }
                    }
                  >
                    {review
                      ? t("تأكيد إنشاء المسودات", "Confirm drafts")
                      : t("معاينة حسب المورد", "Preview by supplier")}
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
