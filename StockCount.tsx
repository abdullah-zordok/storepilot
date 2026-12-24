import { ProductLabel, useOptionLabel } from "./productNames";
import "./count.css";
import { useRef, useState } from "react";
import {
  ClipboardCheck,
  ArrowRight,
  ArrowLeft,
  Download,
  CheckCircle2,
  History,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import { Drawing, local, type Stock } from "./Catalog";
import {
  balance,
  vendorEvents,
  reasons,
  type Reason,
  type Book,
  type Command,
  type Count,
} from "./supply";
import type { Line } from "./domain";
import type { T } from "./ui";

type Props = {
  stocks: Stock[];
  inventory: Map<string, Line[]>;
  t: T;
  demo: boolean;
  currency: string;
  store: string;
  download: (rows: (string | number | null)[][]) => void;
  book: Book;
  blocked: boolean;
  dispatch: (c: Command) => Promise<boolean>;
  selected?: string;
  choose: (ref: string) => void;
};
type Entry = {
  time: number;
  ref: string;
  id: string;
  delta: number;
  count?: Count;
  vendor?: string;
};
export function StockCount({
  stocks,
  inventory,
  t,
  demo,
  currency,
  store,
  download,
  book,
  blocked,
  dispatch,
  selected,
  choose,
}: Props) {
  const option = useOptionLabel();
  const confirming = useRef(false);
  const [pinned] = useState(
    () =>
      selected ||
      stocks.find((s) => balance(book, s.ref).added)?.ref ||
      stocks[0]?.ref,
  );
  const [value, input] = useState(""),
    [reason, setReason] = useState<Reason | "">(""),
    [snapshot, capture] = useState<{
      revision: number;
      expected: number;
    } | null>(null);
  const [preview, review] = useState<Count | null>(null),
    [saved, success] = useState<Count | null>(null),
    [failed, fail] = useState(false);
  const [all, showAll] = useState(false),
    [limit, more] = useState(30);
  const s = stocks.find((r) => r.ref === pinned);
  if (!s)
    return <section>{t("لا توجد أصناف للجرد", "No items to count")}</section>;
  const { ref, k, l } = s;
  const labels: Record<Reason, string> = {
    damage: t("تلف", "Damaged stock"),
    loss: t("فقد", "Missing stock"),
    found: t("وحدات عُثر عليها", "Found stock"),
    recount: t("إعادة عدّ", "Recount"),
    correction: t("تصحيح رصيد البداية", "Opening balance correction"),
  };
  const origin = inventory.get(k)![0].onHand;
  const { added, adjusted, vendorNet } = balance(book, ref);
  const expected = snapshot?.expected ?? l.onHand;
  const stale = !!snapshot && snapshot.revision !== book.rev;
  const actual =
    /^\d+$/.test(value) && Number.isSafeInteger(Number(value))
      ? Number(value)
      : null;
  const diff = actual === null ? null : actual - expected;
  const num = (v: number) => v
      .toLocaleString(t("ar-SA-u-nu-latn", "en-GB"))
      .replace(/[\u061c\u200e\u200f]/g, "");
  const signed = (n: number) => (n > 0 ? "+" : "") + num(n);
  const name = l.name ? (demo ? local(l.name, t) : l.name) : k;
  const byRef = new Map(stocks.map((r) => [r.ref, r.k]));
  const adjustments: Entry[] = (book.adjustments ?? []).map((a) => ({
    time: a.time,
    ref: a.ref,
    id: a.id,
    delta: a.actual - a.expected,
    count: a,
  }));
  const receipts: Entry[] = book.orders.flatMap((o) =>
    o.moves.map((m) => ({ time: m.time, ref: m.ref, id: o.id, delta: m.qty })),
  );
  const other: Entry[] = vendorEvents(book).map((e) => ({
    ...e,
    vendor:
      e.delta < 0
        ? t("إرجاع للمورد", "Supplier return")
        : t("استلام بديل", "Replacement receipt"),
  }));
  const entries = [...adjustments, ...receipts, ...other]
    .filter((e) => all || e.ref === ref)
    .sort((a, b) => b.time - a.time);
  function clear() {
    input("");
    setReason("");
    capture(null);
    review(null);
    success(null);
    fail(false);
  }
  function begin() {
    if (!snapshot) capture({ revision: book.rev, expected });
    success(null);
    fail(false);
  }
  function prepare() {
    if (!reason || actual === null || !diff || stale) return;
    review({ id: crypto.randomUUID(), ref, expected, actual, reason });
  }
  async function confirm() {
    if (!preview || !snapshot || stale || blocked || confirming.current) return;
    confirming.current = true;
    const ok = await dispatch({
      op: "adjust",
      count: preview,
      revision: snapshot.revision,
      base: origin,
    });
    confirming.current = false;
    if (ok) {
      clear();
      success(preview);
      showAll(false);
    } else fail(true);
  }
  function exportLog() {
    download([
      [
        "store",
        "currency",
        "UTC",
        "sku",
        "type",
        "reference",
        "expected",
        "actual",
        "change",
        "reason",
      ],
      ...entries.map((e) => [
        store,
        currency,
        new Date(e.time).toISOString(),
        byRef.get(e.ref) ?? "",
        e.vendor
          ? e.delta < 0
            ? "return"
            : "replacement"
          : e.count
            ? "adjustment"
            : "receipt",
        e.id,
        e.count?.expected ?? null,
        e.count?.actual ?? null,
        e.delta,
        e.count ? labels[e.count.reason] : (e.vendor ?? ""),
      ]),
    ]);
  }
  const back = t("ar", "en") === "ar" ? <ArrowLeft /> : <ArrowRight />;
  return (
    <div className="countPage">
      <section className="countSheet">
        <div className="row between countHeading">
          <h2>
            <ClipboardCheck />
            {t("جرد المخزون", "Stock count")}
          </h2>
          <select
            aria-label={t("صنف الجرد", "Item to count")}
            disabled={blocked}
            value={ref}
            onChange={(e) => {
              if (
                !snapshot ||
                window.confirm(
                  t("تجاهل العدّ الحالي؟", "Discard the current count?"),
                )
              )
                choose(e.target.value);
            }}
          >
            {stocks.map((r) => (
              <option key={r.ref} value={r.ref}>
                {option(r.k)}
              </option>
            ))}
          </select>
        </div>
        <div className="countColumns">
          <div className="countOrigin">
            <div className="countItem">
              <div className="countImage">
                <Drawing l={demo ? l : { ...l, name: undefined }} />
              </div>
              <div>
                <small>
                  <bdi>{k}</bdi>
                </small>
                <h2>
                  <bdi>{name}</bdi>
                </h2>
                <small>
                  {demo ? local(l.variant, t) : l.variant}{" "}
                  {l.supplier && (
                    <>
                      · <bdi>{l.supplier}</bdi>
                    </>
                  )}
                </small>
              </div>
            </div>
            <dl>
              {[
                [t("رصيد الملف", "Opening stock"), num(origin)],
                [t("الكميات المستلمة", "Receipts"), signed(added)],
                [t("صافي التسويات", "Net adjustments"), signed(adjusted)],
                ...(vendorNet
                  ? [
                      [
                        t("صافي إرجاع المورد", "Net supplier returns"),
                        signed(vendorNet),
                      ],
                    ]
                  : []),
              ].map(([a, b]) => (
                <div key={a}>
                  <dt>{a}</dt>
                  <dd dir="ltr">{b}</dd>
                </div>
              ))}
              <div className="expected">
                <dt>{t("الرصيد المتوقع", "Expected stock")}</dt>
                <dd data-testid="expected" dir="ltr">
                  {num(l.onHand)}
                </dd>
              </div>
            </dl>
            <small>
              {t("الوحدات القادمة خارج الجرد", "Incoming units excluded")} ·{" "}
              <bdi>{num(s.incoming)}</bdi>
            </small>
          </div>
          <div className="countForm">
            {stale || failed ? (
              <div role="alert" className="conflict">
                <AlertTriangle />
                <h2>
                  {stale
                    ? t("تغيّر سجل المخزون", "Inventory changed")
                    : t("تعذّر الحفظ", "Unable to save")}
                </h2>
                <p>
                  {stale
                    ? t(
                        "لم تُطبّق التسوية. راجع الرصيد الحالي وأعد العدّ.",
                        "Nothing applied. Review the latest stock and count again.",
                      )
                    : t(
                        "تعذرت كتابة التسوية. أعد تحميل السجل قبل المحاولة.",
                        "Could not save this adjustment. Reload before retrying.",
                      )}
                </p>
                <button onClick={() => (stale ? clear() : location.reload())}>
                  <RotateCcw />
                  {t("تحديث الجرد", "Refresh count")}
                </button>
              </div>
            ) : saved ? (
              <div className="countSuccess" role="status">
                <CheckCircle2 />
                <h2>{t("سُجّلت التسوية", "Adjustment recorded")}</h2>
                <p>
                  <ProductLabel sku={k} /> · {labels[saved.reason]}
                </p>
                <div className="countSummary">
                  <span>
                    {t("قبل", "Before")}
                    <b>{num(saved.expected)}</b>
                  </span>
                  <span>
                    {t("بعد", "After")}
                    <b>{num(saved.actual)}</b>
                  </span>
                  <span>
                    {t("الفرق", "Variance")}
                    <b dir="ltr">{signed(saved.actual - saved.expected)}</b>
                  </span>
                </div>
                <button onClick={clear}>
                  <RotateCcw />
                  {t("جرد جديد", "New count")}
                </button>
              </div>
            ) : preview ? (
              <div className="countReview">
                <h2>{t("مراجعة التسوية", "Review adjustment")}</h2>
                <div className="countSummary">
                  <span>
                    {t("المتوقع", "Expected")}
                    <b>{num(expected)}</b>
                  </span>
                  <span>
                    {t("الفعلي", "Actual")}
                    <b>{num(preview.actual)}</b>
                  </span>
                  <span>
                    {t("الفرق", "Variance")}
                    <b className={diff! < 0 ? "bad" : "good"} dir="ltr">
                      {signed(diff!)}
                    </b>
                  </span>
                </div>
                <p>
                  {t("السبب", "Reason")} ·{" "}
                  <strong>{labels[preview.reason]}</strong>
                  <br />
                  {t(
                    "يتغيّر الرصيد المحلي فقط. يبقى ملف المبيعات كما هو.",
                    "Only local stock changes. The sales file stays intact.",
                  )}
                </p>
                <div className="row">
                  <button
                    className="primary"
                    disabled={blocked}
                    onClick={confirm}
                  >
                    <CheckCircle2 />
                    {t("تأكيد التسوية", "Confirm adjustment")}
                  </button>
                  <button disabled={blocked} onClick={() => review(null)}>
                    {t("تعديل", "Edit")}
                  </button>
                  <button disabled={blocked} onClick={clear}>
                    {t("إلغاء", "Cancel")}
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  prepare();
                }}
              >
                <h2>{t("العدّ الفعلي", "Physical count")}</h2>
                <div className="countInputs">
                  <label>
                    {t("الكمية الفعلية", "Counted units")}
                    <input
                      data-testid="actual"
                      dir="ltr"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="0"
                      value={value}
                      onChange={(e) => {
                        begin();
                        input(
                          e.target.value.replace(/[٠-٩]/g, (c) =>
                            String(c.charCodeAt(0) - 1632),
                          ),
                        );
                      }}
                    />
                  </label>
                  <div className="variance" aria-live="polite">
                    {t("الفرق", "Variance")}
                    <strong
                      dir="ltr"
                      className={
                        diff === null || !diff ? "" : diff < 0 ? "bad" : "good"
                      }
                    >
                      {diff === null ? "—" : signed(diff)}
                    </strong>
                  </div>
                </div>
                {value && actual === null && (
                  <small role="alert">
                    {t(
                      "أدخل عددًا صحيحًا لا يقل عن صفر.",
                      "Enter a whole number of zero or more.",
                    )}
                  </small>
                )}
                {diff === 0 && (
                  <small className="good">
                    {t(
                      "الرصيد مطابق. لا حاجة لتسوية.",
                      "Stock matches. No adjustment needed.",
                    )}
                  </small>
                )}
                <label>
                  {t("سبب التسوية", "Reason for adjustment")}
                  <select
                    data-testid="reason"
                    value={reason}
                    onChange={(e) => {
                      begin();
                      setReason(e.target.value as Reason | "");
                    }}
                  >
                    <option value="">
                      {t("اختر السبب", "Select a reason")}
                    </option>
                    {reasons.map((r) => (
                      <option key={r} value={r}>
                        {labels[r]}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="row">
                  <button
                    disabled={!reason || !diff || blocked}
                    className="primary"
                  >
                    {t("معاينة التسوية", "Preview adjustment")}
                    {back}
                  </button>
                  <button type="button" onClick={clear} disabled={!snapshot}>
                    {t("مسح", "Clear")}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
      <section className="countLog">
        <div className="row between">
          <h2>
            <History />
            {t("سجل المخزون", "Stock movements")}{" "}
            <small>{entries.length}</small>
          </h2>
          <div className="row">
            <select
              aria-label={t("نطاق السجل", "Ledger scope")}
              value={all ? "all" : "one"}
              onChange={(e) => {
                showAll(e.target.value === "all");
                more(30);
              }}
            >
              <option value="one">{t("الصنف الحالي", "This item")}</option>
              <option value="all">{t("كل الأصناف", "All items")}</option>
            </select>
            <button disabled={!entries.length} onClick={exportLog}>
              <Download />
              {t("تصدير السجل", "Export ledger")}
            </button>
          </div>
        </div>
        {!entries.length ? (
          <p>{t("لا توجد حركات لهذا الصنف.", "No movements for this item.")}</p>
        ) : (
          <div className="countEvents">
            {entries.slice(0, limit).map((e, i) => (
              <article key={e.id + i}>
                <div>
                  <b>
                    {e.count
                      ? t("تسوية جرد", "Adjustment")
                      : (e.vendor ?? t("استلام", "Receipt"))}
                  </b>
                  <small>
                    <bdi>{byRef.get(e.ref)}</bdi> ·{" "}
                    <bdi>
                      {e.count
                        ? "ADJ-" + e.id.slice(0, 8)
                        : e.vendor
                          ? e.id.slice(0, 8)
                          : e.id}
                    </bdi>
                  </small>
                </div>
                <div>
                  {e.count
                    ? labels[e.count.reason]
                    : e.vendor
                      ? t("حركة مورد", "Supplier movement")
                      : t("أمر توريد", "Purchase order")}
                  <small dir="ltr">
                    {new Date(e.time)
                      .toISOString()
                      .slice(0, 19)
                      .replace("T", " ")}{" "}
                    UTC
                  </small>
                </div>
                <div>
                  {e.count && (
                    <bdi dir="ltr">
                      {num(e.count.expected)} → {num(e.count.actual)}
                    </bdi>
                  )}
                  <b dir="ltr" className={e.delta < 0 ? "bad" : "good"}>
                    {signed(e.delta)}
                  </b>
                </div>
              </article>
            ))}
          </div>
        )}
        {entries.length > limit && (
          <button onClick={() => more(limit + 30)}>
            {t("المزيد", "More")}
          </button>
        )}
      </section>
    </div>
  );
}
