import { ProductLabel, useOptionLabel } from "./productNames";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Download,
  Layers,
  Plus,
  Undo2,
  Pencil,
  Truck,
  X,
} from "lucide-react";
import {
  type Book,
  type Command,
  type Target,
  storeDay,
  validTargets,
} from "./supply";
import { allocate } from "./priorities";
import { Drawing, local, type Stock } from "./Catalog";
import { latest } from "./bundles";
import type { Line } from "./domain";
import type { T } from "./ui";
import "./priority.css";
import { ShipmentPreview, type Shipment } from "./ShipmentPreview";
import { PriorityPurchase } from "./PriorityPurchase";

type Props = {
  ordersPage: () => void;
  stocks: Stock[];
  lines: Line[];
  t: T;
  store: string;
  currency: string;
  demo: boolean;
  download: (v: (string | number | null)[][], label?: string) => void;
  verifyBook: (rev: number) => Promise<boolean>;
  fmt: (n: number | null) => string;
  book: Book;
  dispatch: (cmd: Command) => Promise<boolean>;
  blocked: boolean;
  fingerprint: string;
  start: string;
  end: string;
};
const digits = (v: string) =>
  v.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632));
const num = (v: string) => (/^\d+$/.test(v) ? Number(v) : 0);
const signed = (n: number) => (n > 0 ? "+" + n : String(n));
export function Priorities({
  verifyBook,
  ordersPage,
  stocks,
  lines,
  t,
  store,
  currency,
  demo,
  download,
  fmt,
  book,
  dispatch,
  blocked,
  fingerprint,
  start,
  end,
}: Props) {
  const [simulation, simulate] = useState<Shipment | null>(null);
  const anchor = useRef<string>("");
  useLayoutEffect(() => {
    if (simulation || !anchor.current) return;
    const area = document.getElementById(
      "audit-" + anchor.current,
    ) as HTMLDetailsElement | null;
    if (area) area.open = true;
    const target =
      area?.querySelector("button") ??
      area?.querySelector("summary") ??
      document.querySelector<HTMLElement>(".prAdd");
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "center" });
    anchor.current = "";
  }, [simulation]);
  const goals = book.targets ?? [],
    catalog = new Map(stocks.map((s) => [s.ref, s]));
  const option = useOptionLabel();
  const options = [...stocks].sort((a, b) => a.k.localeCompare(b.k));
  const [include, count] = useState(true),
    [protect, guard] = useState(false),
    [vendors, preview] = useState(false);
  const [edit, set] = useState<Target | null>(null),
    [prev, remember] = useState<{ goals: Target[]; rev: number } | null>(null);
  const [error, fail] = useState(false),
    [revision, pin] = useState(0);
  const editor = useRef<HTMLDialogElement>(null),
    lock = useRef(false);
  const zone = stocks[0].l.timezone,
    now = Date.now(),
    today = storeDay(now, zone);
  function begin(g?: Target) {
    const first = goals[0]?.parts[0].ref ?? options[0].ref;
    const second = options.find((s) => s.ref !== first)?.ref ?? first;
    set(
      g ?? {
        id: crypto.randomUUID(),
        name: "",
        due: "",
        qty: 10,
        parts: [
          { ref: first, units: 1 },
          { ref: second, units: 1 },
        ],
      },
    );
    pin(book.rev);
    fail(false);
  }
  useLayoutEffect(() => {
    if (edit && !editor.current?.open) {
      editor.current?.showModal();
      editor.current?.querySelector("input")?.focus();
    }
  }, [edit?.id]);
  useEffect(() => {
    const seed = history.state?.seed;
    if (seed && seed.parts.every((p: { ref: string }) => catalog.has(p.ref))) {
      begin({ ...seed, id: crypto.randomUUID(), name: "" });
      history.replaceState({ ...history.state, seed: null }, "");
    }
  }, []);
  const before = prev?.rev === book.rev ? prev.goals : null;
  const refs = new Set(
    [...goals, ...(before ?? [])].flatMap((g) => g.parts.map((p) => p.ref)),
  );
  const resources = [...refs].map((ref) => {
    const s = catalog.get(ref)!;
    const row = latest(lines, s.k);
    return {
      ref,
      available: s.l.onHand,
      pending: s.pending,
      safety: s.l.safety,
      cost: row?.unitCost ?? null,
      date: row?.date ?? "",
      vendor: s.l.supplier?.trim() ?? "",
    };
  });
  const run = (v: Target[]) =>
    allocate(book, v, resources, zone, include, protect, now);
  const plan = run(goals),
    old = before ? run(before) : null;
  const pools = [...plan.pools.values()],
    shared = pools.filter((p) => p.goals > 1);
  const sorted = [...goals].sort((a, b) =>
    (a.due || "z").localeCompare(b.due || "z"),
  );
  const isEdit = goals.some((g) => g.id === edit?.id);
  const changes = edit
    ? isEdit
      ? goals.map((g) => (g.id === edit.id ? edit : g))
      : [...goals, edit]
    : goals;
  const valid =
    edit &&
    validTargets(changes) &&
    (!edit.due || edit.due >= today) &&
    revision === book.rev;
  async function save(next: Target[], undo = false) {
    if (blocked || lock.current) return;
    lock.current = true;
    fail(false);
    try {
      if (
        await dispatch({ op: "priorities", targets: next, revision: book.rev })
      ) {
        remember(undo ? null : { goals, rev: book.rev + 1 });
        editor.current?.close();
        set(null);
        preview(false);
      } else fail(true);
    } finally {
      lock.current = false;
    }
  }
  const move = (i: number, step: number) => {
    const next = [...goals];
    next.splice(i + step, 0, ...next.splice(i, 1));
    save(next);
  };
  const sku = (ref: string) => catalog.get(ref)!.k;
  const name = (s: Stock) =>
    [s.l.name, s.l.variant]
      .filter(Boolean)
      .map((v) => (demo ? local(v, t) : v))
      .join(" · ");
  const undated = t("بلا موعد", "No deadline"),
    missing = t("غير مكتمل", "Incomplete");
  const qty = t("باقات", "Bundles"),
    gap = t("العجز", "Short"),
    due = t("موعد الحاجة", "Need by"),
    cost = t("التكلفة", "Cost"),
    onHand = t("من الرصيد", "On hand"),
    incoming = t("من الوارد", "Inbound");
  const money = (v: number | null) =>
    v === null ? missing : fmt(v) + " " + currency;
  const conflict = t(
    "تغيّر السجل أو تعذّر الحفظ. راجع الأهداف وأعد المحاولة.",
    "Ledger changed or save failed. Review targets and retry.",
  );
  const delta = (id: string, ref?: string) => {
    const prior = old?.results.find((g) => g.id === id),
      current = plan.results.find((g) => g.id === id)!;
    if (!prior) return null;
    if (!ref) return current.gap - prior.gap;
    const priorLine = prior.lines.find((l) => l.ref === ref);
    return priorLine
      ? current.lines.find((l) => l.ref === ref)!.gap - priorLine.gap
      : null;
  };
  function csv() {
    if (vendors) {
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
          "includeDated",
          "protectSafety",
          "supplier",
          "sku",
          "shortage",
          "neededByTarget",
          "unitCost",
          "costDate",
          "subtotal",
          "draftsExcluded",
          "undatedExcluded",
          "overdueExcluded",
        ],
        ...[...plan.bySupplier].flatMap(([vendor, items]) =>
          [...items].map(([ref, r]) => {
            const p = plan.pools.get(ref)!;
            return [
              demo ? "sample" : "import",
              fingerprint,
              store,
              currency,
              start,
              end,
              today,
              zone,
              book.rev,
              include ? "yes" : "no",
              protect ? "yes" : "no",
              vendor,
              sku(ref),
              r.qty,
              JSON.stringify(r.needs),
              p.cost === null ? null : p.cost / 100,
              p.date,
              r.amount === null ? null : r.amount / 100,
              p.drafts.map((d) => d.id + " × " + d.qty).join(" | "),
              p.pending,
              p.overdue,
            ];
          }),
        ),
      ]);
      return;
    }
    download([
      [
        "source",
        "fingerprint",
        "store",
        "currency",
        "from",
        "to",
        "zone",
        "asOf",
        "revision",
        "includeDated",
        "protectSafety",
        "priority",
        "goal",
        "deadline",
        "bundles",
        "completeBundles",
        "sku",
        "unitsPerBundle",
        "required",
        "assignedStock",
        "assignedInbound",
        "inboundSources",
        "shortage",
        "changeVsPrevious",
        "supplier",
        "unitCost",
        "costDate",
        "shortageCost",
        "draftsExcluded",
        "undatedExcluded",
        "overdueExcluded",
        "lateRemaining",
        "safetyExcluded",
        "sharedBy",
      ],
      ...plan.results.flatMap((g, i) =>
        g.lines.map((l) => {
          const pool = plan.pools.get(l.ref)!;
          return [
            demo ? "sample" : "import",
            fingerprint,
            store,
            currency,
            start,
            end,
            zone,
            today,
            book.rev,
            include ? "yes" : "no",
            protect ? "yes" : "no",
            i + 1,
            g.name,
            g.due,
            g.qty,
            g.covered,
            sku(l.ref),
            l.units,
            l.required,
            l.stock,
            l.incoming,
            l.sources
              .map((s) => s.id + " " + s.date + " × " + s.qty)
              .join(" | "),
            l.gap,
            delta(g.id, l.ref),
            pool.vendor,
            pool.cost === null ? null : pool.cost / 100,
            pool.date,
            l.cost === null ? null : l.cost / 100,
            pool.drafts.map((d) => d.id + " × " + d.qty).join(" | "),
            pool.pending,
            pool.overdue,
            l.late,
            pool.buffer,
            pool.goals,
          ];
        }),
      ),
    ]);
  }
  const add = t("إضافة هدف", "Add target");
  if (simulation)
    return (
      <ShipmentPreview
        {...{
          simulation,
          book,
          plan,
          resources,
          zone,
          now,
          include,
          protect,
          t,
          sku,
          store,
          currency,
          demo,
          fingerprint,
          download,
          verifyBook,
        }}
        back={() => simulate(null)}
      />
    );
  return (
    <section className="prior">
      <div className="row between">
        <h2>
          <Layers />
          {t("توزيع المخزون على الباقات", "Bundle allocation")}
        </h2>
        <div className="row">
          <button
            className="prExport"
            disabled={!goals.length || (vendors && !plan.short)}
            onClick={csv}
          >
            <Download />
            {vendors ? t("الموردون CSV", "Supplier CSV") : "CSV"}
          </button>
          <button
            className="primary prAdd"
            disabled={blocked || stocks.length < 2}
            onClick={() => begin()}
          >
            <Plus />
            {add}
          </button>
        </div>
      </div>
      <p>
        {t(
          "محاكاة محلية حسب الأولوية. يحصل كل هدف على المتاح أولًا ثم أقرب وارد مؤهل حتى موعده. لا يُحجز مخزون.",
          "Local simulation by priority. Each target draws on hand first, then earliest eligible inbound by its deadline. No stock is reserved.",
        )}
      </p>
      <div className="prFilters">
        <label>
          <input
            type="checkbox"
            checked={include}
            onChange={(e) => count(e.target.checked)}
          />
          {t("الوارد المؤهل", "Eligible inbound")}
        </label>
        <label>
          <input
            type="checkbox"
            checked={protect}
            onChange={(e) => guard(e.target.checked)}
          />
          {t("حماية مخزون الأمان", "Protect safety stock")}
        </label>
        <button
          disabled={blocked || sorted.every((g, i) => goals[i] === g)}
          onClick={() => save(sorted)}
        >
          <CalendarDays />
          {t("الأقرب أولًا", "Earliest first")}
        </button>
        <button
          disabled={!before || blocked}
          onClick={() => before && save(before, true)}
        >
          <Undo2 />
          {t("تراجع", "Undo")}
        </button>
      </div>
      {error && !edit && <p role="alert">{conflict}</p>}
      {!goals.length ? (
        <p className="prEmpty">
          {stocks.length < 2
            ? t("يلزم وجود صنفين مختلفين.", "Two distinct products are needed.")
            : t(
                "أضف هدفين يشتركان في صنف لترى أثر الأولوية. يمكنك البدء من محاكي الباقة أيضًا.",
                "Add two targets sharing an item to test priorities. You can also start in the bundle simulator.",
              )}
        </p>
      ) : (
        <>
          <div className="prMetrics" aria-live="polite">
            <div>
              <strong>{goals.length}</strong>
              {t("الأهداف", "Targets")}
            </div>
            <div>
              <strong>{shared.length}</strong>
              {t("أصناف مشتركة", "Shared items")}
            </div>
            <div>
              <strong data-testid="totalGap">{plan.short}</strong>
              {t("وحدات ناقصة", "Units short")}
            </div>
            <button className="prSwitch" onClick={() => preview(!vendors)}>
              {vendors ? <Layers /> : <Truck />}
              {vendors
                ? t("عرض الأولويات", "Show priorities")
                : t("حسب المورد", "By supplier")}
            </button>
          </div>
          {(!shared.length || old) && (
            <p className="prNote">
              {!shared.length
                ? t(
                    "أضف هدفًا آخر يتشارك أحد الأصناف.",
                    "Add another target sharing an item.",
                  )
                : t(
                    "العجز السابق والحالي بنفس الأرصدة",
                    "Previous and current shortage at the same stock",
                  )}{" "}
              {shared.length > 0 && old && (
                <strong
                  dir="ltr"
                  className={
                    plan.short > old.short
                      ? "prRed"
                      : plan.short < old.short
                        ? "prGreen"
                        : ""
                  }
                >
                  {old.short} → {plan.short} ({signed(plan.short - old.short)})
                </strong>
              )}
            </p>
          )}
          {vendors ? (
            <div className="prVendors">
              <PriorityPurchase
                {...{
                  ordersPage,
                  include,
                  protect,
                  plan,
                  name,
                  catalog,
                  t,
                  zone,
                  book,
                  dispatch,
                  blocked,
                  fmt,
                  currency,
                  store,
                }}
                criteria={JSON.stringify([include, protect, start, end])}
              >
                {!plan.short && (
                  <p>{t("لا نواقص للشراء.", "No purchase shortages.")}</p>
                )}
                {[...plan.bySupplier].map(([vendor, items]) => {
                  const subtotal = [...items.values()].some(
                    (r) => r.amount === null,
                  )
                    ? null
                    : [...items.values()].reduce((n, r) => n + r.amount!, 0);
                  return (
                    <div key={vendor} className="prVendor">
                      <div className="row between">
                        <h2>
                          <Truck />
                          <bdi>
                            {vendor || t("المورد غير محدد", "Supplier missing")}
                          </bdi>
                        </h2>
                        <strong>
                          {money(
                            Number.isSafeInteger(subtotal) ? subtotal : null,
                          )}
                        </strong>
                      </div>
                      {[...items].map(([ref, r]) => (
                        <div className="prNeed" key={ref}>
                          <div>
                            <ProductLabel sku={sku(ref)} />
                          </div>
                          <div>
                            {r.needs.map((n) => (
                              <small key={n.name}>
                                <bdi>{n.name}</bdi> ·{" "}
                                <bdi>{n.due || undated}</bdi> × {n.qty}
                              </small>
                            ))}
                          </div>
                          <strong>
                            {gap} {r.qty}
                          </strong>
                          <div>{money(r.amount)}</div>
                        </div>
                      ))}
                    </div>
                  );
                })}
                <p>
                  {t(
                    "تقدير فقط من آخر تكلفة لبند مدفوع باقٍ في الفترة. راجع المسودات السابقة قبل الشراء.",
                    "Estimate using the latest retained paid line in this period. Check existing drafts before purchasing.",
                  )}
                </p>
              </PriorityPurchase>
            </div>
          ) : (
            <div className="prList">
              {plan.results.map((g, i) => {
                const diff = delta(g.id);
                return (
                  <article key={g.id} className="prGoal">
                    <div className="prHead">
                      <span>{i + 1}</span>
                      <div>
                        <strong>{g.name}</strong>
                        <small>
                          <bdi>{g.due || undated}</bdi>{" "}
                          {g.due &&
                            g.due < today &&
                            t("· فات الموعد", "· Past due")}
                        </small>
                      </div>
                      <div className="prComplete">
                        {t("باقات مكتملة", "Complete bundles")}{" "}
                        <strong dir="ltr">
                          {g.covered} / {g.qty}
                        </strong>
                      </div>
                      <div className="prActions">
                        <button
                          disabled={blocked || i === 0}
                          aria-label={
                            t("رفع أولوية ", "Raise priority ") + g.name
                          }
                          onClick={() => move(i, -1)}
                        >
                          <ArrowUp />
                        </button>
                        <button
                          disabled={blocked || i === goals.length - 1}
                          aria-label={
                            t("خفض أولوية ", "Lower priority ") + g.name
                          }
                          onClick={() => move(i, 1)}
                        >
                          <ArrowDown />
                        </button>
                        <button
                          disabled={blocked}
                          aria-label={t("تعديل ", "Edit ") + g.name}
                          onClick={() => begin(g)}
                        >
                          <Pencil />
                        </button>
                      </div>
                    </div>
                    {g.lines.map((l) => {
                      const s = catalog.get(l.ref)!,
                        d = delta(g.id, l.ref);
                      return (
                        <div key={l.ref} className="prLine">
                          <div className="prItem">
                            <div className="pairPic">
                              <Drawing
                                l={demo ? s.l : { ...s.l, name: undefined }}
                              />
                            </div>
                            <div>
                              <ProductLabel sku={s.k} />
                            </div>
                          </div>
                          <div className="prBreak">
                            <div>
                              <span>
                                {t("المطلوب", "Required")} {l.required}
                              </span>
                              <bdi>
                                {l.units} × {g.qty}
                              </bdi>
                            </div>
                            <div className="prBar" aria-hidden="true">
                              <i
                                style={{
                                  width: (100 * l.stock) / l.required + "%",
                                }}
                              />
                              <i
                                style={{
                                  width: (100 * l.incoming) / l.required + "%",
                                }}
                              />
                              <i
                                style={{
                                  width: (100 * l.gap) / l.required + "%",
                                }}
                              />
                            </div>
                          </div>
                          <div className="prValues">
                            <div>
                              {onHand}
                              <strong>{l.stock}</strong>
                            </div>
                            <div>
                              {incoming}
                              <strong>{l.incoming}</strong>
                            </div>
                            <div>
                              {gap}
                              <strong className={l.gap ? "prRed" : ""}>
                                {l.gap}{" "}
                                {d !== null && d !== 0 && (
                                  <bdi
                                    dir="ltr"
                                    className={d > 0 ? "prRed" : "prGreen"}
                                  >
                                    ({signed(d)})
                                  </bdi>
                                )}
                              </strong>
                            </div>
                          </div>
                          {(l.sources.length > 0 || l.late > 0) && (
                            <small className="prSource">
                              {l.sources.map((v) => (
                                <bdi key={v.id}>
                                  {v.id} · {v.date} × {v.qty}{" "}
                                </bdi>
                              ))}{" "}
                              {l.late > 0 &&
                                t("بعد الموعد ", "After date ") + l.late}
                            </small>
                          )}
                        </div>
                      );
                    })}
                    {diff !== null && (
                      <small className="prDifference">
                        {t("فرق العجز", "Shortage change")}{" "}
                        <bdi
                          className={
                            diff > 0 ? "prRed" : diff < 0 ? "prGreen" : ""
                          }
                          dir="ltr"
                        >
                          {signed(diff)}
                        </bdi>
                      </small>
                    )}
                  </article>
                );
              })}
            </div>
          )}
          <h2>{t("تدقيق الأرصدة", "Stock audit")}</h2>
          {pools.some((p) => p.pending || p.overdue || p.drafts.length) && (
            <div className="prExclusions">
              {pools
                .filter((p) => p.pending || p.overdue || p.drafts.length)
                .map((p) => (
                  <div key={p.ref}>
                    <ProductLabel sku={sku(p.ref)} /> · {t("غير محتسب", "Excluded")} ·{" "}
                    {[
                      p.pending ? t("بلا موعد ", "Undated ") + p.pending : "",
                      p.overdue ? t("متأخر ", "Overdue ") + p.overdue : "",
                      p.drafts.length
                        ? t("مسودات ", "Drafts ") +
                          p.drafts.reduce((n, d) => n + d.qty, 0)
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                ))}
            </div>
          )}
          <p>
            {t(
              "المسودات والبدائل بلا موعد والوارد المتأخر مستبعدة. الوصول تقديري من تاريخ الاعتماد المحلي والمهلة.",
              "Drafts, undated replacements and overdue arrivals are excluded. Arrival dates use local issue dates plus lead time.",
            )}
          </p>
          {pools.map((s) => (
            <details className="prAudit" id={"audit-" + s.ref} key={s.ref}>
              <summary>
                <ProductLabel sku={sku(s.ref)} /> · {t("العجز", "Short")} {s.short} ·{" "}
                {t("المسودات", "Drafts")}{" "}
                {s.drafts.reduce((n, d) => n + d.qty, 0)}
                {s.lots.length > 0 && (
                  <span className="shipHint">
                    {" "}
                    · {t("محاكاة التأخير", "Simulate delay")}
                  </span>
                )}
              </summary>
              <p>
                {t("المتاح", "On hand")} {s.available} ·{" "}
                {t("أمان محمي", "Protected")} {s.buffer} ·{" "}
                {t("المتبقي", "Left")} {s.free} · {t("بدون موعد", "Undated")}{" "}
                {s.pending} · {t("متأخر", "Overdue")} {s.overdue}
              </p>
              {s.lots.map((l) => (
                <div className="shipLot" key={l.id}>
                  <strong>
                    <bdi>
                      {l.id} · {l.date}
                    </bdi>
                  </strong>
                  <span>
                    {t("المتبقي للاستلام", "Awaiting receipt")} <b>{l.qty}</b>
                  </span>
                  <span>
                    {t("غير مخصّص", "Unallocated")} <b>{l.left}</b>
                  </span>
                  <button
                    className="shipOpen"
                    onClick={() => {
                      anchor.current = s.ref;
                      simulate({ ref: s.ref, ...l, rev: book.rev, today });
                    }}
                  >
                    <Truck size={17} />
                    {t("محاكاة التأخير", "Simulate delay")}
                  </button>
                </div>
              ))}
              {s.drafts.map((d) => (
                <small key={d.id}>
                  {t("مسودة", "Draft")} ·{" "}
                  <bdi>
                    {d.id} × {d.qty}
                  </bdi>
                </small>
              ))}
            </details>
          ))}
        </>
      )}
      <dialog
        ref={editor}
        className="prEditor"
        aria-labelledby="targetHeader"
        onClose={() => set(null)}
      >
        {edit && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (valid) save(changes);
            }}
          >
            <div className="row between">
              <h2 id="targetHeader">
                {isEdit ? t("تعديل الهدف", "Edit target") : add}
              </h2>
              <button
                type="button"
                aria-label={t("إغلاق", "Close")}
                onClick={() => editor.current?.close()}
              >
                <X />
              </button>
            </div>
            <label>
              {t("اسم الهدف", "Target name")}
              <input
                maxLength={48}
                value={edit.name}
                onChange={(e) => set({ ...edit, name: e.target.value })}
              />
            </label>
            <div className="prInputs">
              <label>
                {qty}
                <input
                  inputMode="numeric"
                  value={edit.qty || ""}
                  onChange={(e) =>
                    set({ ...edit, qty: num(digits(e.target.value)) })
                  }
                />
              </label>
              <label>
                {due}
                <input
                  type="date"
                  min={today}
                  value={edit.due}
                  onChange={(e) => set({ ...edit, due: e.target.value })}
                />
              </label>
            </div>
            {edit.parts.map((part, i) => (
              <div className="prInputs prProduct" key={i}>
                <label>
                  {t("الصنف", "Product")} {i + 1}
                  <select
                    value={part.ref}
                    onChange={(e) =>
                      set({
                        ...edit,
                        parts: edit.parts.map((p, j) =>
                          j === i ? { ...p, ref: e.target.value } : p,
                        ),
                      })
                    }
                  >
                    {options.map((s) => (
                      <option value={s.ref} key={s.ref}>
                        {option(s.k)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("لكل باقة", "Per bundle")}
                  <input
                    inputMode="numeric"
                    value={part.units || ""}
                    onChange={(e) =>
                      set({
                        ...edit,
                        parts: edit.parts.map((p, j) =>
                          j === i
                            ? { ...p, units: num(digits(e.target.value)) }
                            : p,
                        ),
                      })
                    }
                  />
                </label>
              </div>
            ))}
            <p>
              {t(
                "هدف افتراضي لمتجرك. اختر صنفين مختلفين و1–999 وحدة لكل منهما.",
                "Hypothetical store target. Pick two distinct items and 1–999 units each.",
              )}
            </p>
            {error || revision !== book.rev ? (
              <p role="alert">{conflict}</p>
            ) : (
              edit.name &&
              !valid && (
                <p role="alert">
                  {t(
                    "راجع الاسم والكميات والتاريخ. لا تكرر اسمًا أو تكوينًا بنفس العدد والموعد.",
                    "Check name, quantities and date. Avoid duplicate names or matching quantities and deadline.",
                  )}
                </p>
              )
            )}
            <div className="row between">
              <button className="primary" disabled={!valid || blocked}>
                {t("حفظ الهدف", "Save target")}
              </button>
              {isEdit && (
                <button
                  type="button"
                  disabled={blocked || revision !== book.rev}
                  onClick={() => save(goals.filter((g) => g.id !== edit.id))}
                >
                  {t("إزالة الهدف", "Remove target")}
                </button>
              )}
            </div>
          </form>
        )}
      </dialog>
    </section>
  );
}
