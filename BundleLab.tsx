import { useTitle } from "./productNames";
import { useEffect, useRef, useState } from "react";
import {
  PackagePlus,
  Download,
  Save,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  simulate,
  scenarios,
  latest,
  type Part,
  type Saved,
  type Input,
} from "./bundles";
import { Drawing, local, type Stock } from "./Catalog";
import { risky, type Line } from "./domain";
import type { T } from "./ui";
import "./bundle.css";

import { SupplyGoal, type Purchasing } from "./SupplyGoal";
type Props = {
  purchasing: Purchasing;
  pair: [Stock, Stock];
  lines: Line[];
  orders: { units: Map<string, number> }[];
  fingerprint: string;
  store: string;
  currency: string;
  start: string;
  end: string;
  demo: boolean;
  t: T;
  download: (rows: (string | number | null)[][]) => void;
  close: () => void;
};
const normalize = (v: string) =>
  v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace("٫", ".");
const units = (v: string) => (/^\d{1,3}$/.test(v) ? Number(v) : 0);
const money = (v: number | null) => (v === null ? null : v / 100);
export function BundleLab({
  purchasing,
  pair,
  lines,
  orders,
  fingerprint,
  store,
  currency,
  start,
  end,
  demo,
  t,
  download,
  close,
}: Props) {
  const productTitle = useTitle();
  const modal = useRef<HTMLDialogElement>(null);
  const [plan, planning] = useState(false);
  const planButton = useRef<HTMLButtonElement>(null);
  const [target, setTarget] = useState("10"),
    [due, setDue] = useState(""),
    [include, toggle] = useState(false);
  const [vendors, assign] = useState(pair.map((s) => s.l.supplier ?? ""));
  function begin() {
    history.pushState({ ...history.state, plan: true }, "");
    planning(true);
    requestAnimationFrame(() => {
      if (modal.current) {
        modal.current.scrollTop = 0;
        modal.current
          .querySelector<HTMLInputElement>(".targetQty")
          ?.focus({ preventScroll: true });
      }
    });
  }
  const [qa, setA] = useState("1"),
    [qb, setB] = useState("1"),
    [mode, change] = useState<Input["mode"]>("discount"),
    [discount, disc] = useState("10"),
    [price, fix] = useState("");
  const [rows, load] = useState<Saved[]>([]),
    [name, label] = useState(""),
    [busy, wait] = useState(true),
    [error, fail] = useState(false),
    [ok, done] = useState("");
  const storageKey = JSON.stringify([
    "bundle1",
    demo,
    fingerprint,
    store,
    currency,
    start,
    end,
    ...pair.map((s) => s.ref),
  ]);
  useEffect(() => {
    const el = modal.current!;
    el.showModal();
    let active = true;
    scenarios(storageKey)
      .then((r) => {
        if (active) load(r);
      })
      .catch(() => {
        if (active) fail(true);
      })
      .finally(() => {
        if (active) wait(false);
      });
    const back = () => {
      if (history.state?.bundle) {
        planning(!!history.state.plan);
        requestAnimationFrame(() => {
          if (modal.current) modal.current.scrollTop = 0;
          planButton.current?.focus({ preventScroll: true });
        });
        return;
      }
      el.close();
      close();
    };
    window.addEventListener("popstate", back);
    return () => {
      active = false;
      window.removeEventListener("popstate", back);
      el.close();
    };
  }, [storageKey]);
  function leave() {
    if (history.state?.bundle) history.back();
    else close();
  }
  const [a, b] = pair.map((s) => {
    const row = latest(lines, s.k)!;
    return {
      k: s.k,
      price: row.unitPrice,
      cost: row.unitCost,
      available: s.l.onHand,
      incoming: s.incoming,
      date: row.date,
    };
  });
  const value = mode === "price" ? price : discount;
  const input: Input = {
    a: units(qa),
    b: units(qb),
    mode,
    value: /^\d{1,10}(\.\d{1,2})?$/.test(value)
      ? Math.round(Number(value) * 100)
      : -1,
  };
  const result = simulate(a, b, input);
  const count = (r: Input) =>
    orders.filter((o) => o.units.get(a.k)! >= r.a && o.units.get(b.k)! >= r.b)
      .length;
  const matches = count(input);
  const num = (v: number | null) =>
    v === null
      ? "—"
      : v.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
  const fmt = (v: number | null) => num(money(v));
  const pct = (v: number | null) => (v === null ? "—" : num(v) + "%");
  const both = t("الصنفان", "Both items");
  const limiter = (v: string) => (v === "both" ? both : v === "a" ? a.k : b.k);
  const validName =
    !!name.trim() &&
    !risky(name.trim()) &&
    !rows.some((r) => r.name === name.trim());
  const snapshots = rows.map((row) => ({ row, r: simulate(a, b, row) }));
  const discountTitle = t("خصم %", "Discount %"),
    priceTitle = t("سعر الباقة", "Bundle price");
  const capacity = t("باقات متاحة", "Bundles now");
  const profit = t("مجمل الربح", "Gross profit"),
    margin = t("الهامش", "Margin"),
    cost = t("التكلفة", "Cost");
  async function save() {
    if (!result || !validName || busy) return;
    wait(true);
    fail(false);
    done("");
    try {
      const item = {
        ...input,
        name: name.trim(),
        when: Date.now(),
        capacity: result.capacity,
      };
      load(await scenarios(storageKey, item));
      label("");
      done(item.name);
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  function restore(row: Saved) {
    setA(String(row.a));
    setB(String(row.b));
    change(row.mode);
    (row.mode === "price" ? fix : disc)(String(row.value / 100));
    done("");
    label("");
    modal.current!.scrollTop = 0;
    modal.current!.querySelector<HTMLInputElement>("input")?.focus();
  }
  function exportRows() {
    const all = [
      ...(result
        ? [
            {
              row: {
                ...input,
                name: "Current",
                when: 0,
                capacity: result.capacity,
              },
              r: result,
            },
          ]
        : []),
      ...snapshots,
    ];
    download([
      [
        "source",
        "fingerprint",
        "store",
        "currency",
        "from",
        "to",
        "scenario",
        "savedUTC",
        "skuA",
        "qtyA",
        "skuB",
        "qtyB",
        "mode",
        "value",
        "priceBefore",
        "priceAfter",
        "costBefore",
        "costAfter",
        "profitBefore",
        "profitAfter",
        "marginBeforePct",
        "marginAfterPct",
        "availableA",
        "availableB",
        "incomingA",
        "incomingB",
        "capacitySaved",
        "capacityNow",
        "limitingItem",
        "sharedOrders",
        "ordersMeetingQuantities",
        "unitPriceA",
        "unitPriceB",
        "unitCostA",
        "unitCostB",
        "referenceDateA",
        "referenceDateB",
      ],
      ...all.flatMap(({ row, r }) =>
        r
          ? [
              [
                demo ? "sample" : "import",
                fingerprint,
                store,
                currency,
                start,
                end,
                row.name,
                row.when ? new Date(row.when).toISOString() : "",
                a.k,
                row.a,
                b.k,
                row.b,
                row.mode,
                row.value / 100,
                money(r.before.price),
                money(r.after.price),
                money(r.before.cost),
                money(r.after.cost),
                money(r.before.profit),
                money(r.after.profit),
                r.before.margin,
                r.after.margin,
                a.available,
                b.available,
                a.incoming,
                b.incoming,
                row.when ? row.capacity : null,
                r.capacity,
                r.limiter === "both" ? "both" : limiter(r.limiter),
                orders.length,
                count(row),
                money(a.price),
                money(b.price),
                money(a.cost),
                money(b.cost),
                a.date,
                b.date,
              ],
            ]
          : [],
      ),
    ]);
  }
  function part(s: Stock, p: Part, v: string, set: (x: string) => void) {
    return (
      <div className="kitPart">
        <div className="pairPic">
          <Drawing l={demo ? s.l : { ...s.l, name: undefined }} />
        </div>
        <div>
          <strong>
            {[s.l.name, s.l.variant]
              .filter(Boolean)
              .map((v) => (demo ? local(v, t) : v))
              .join(" · ") || s.k}
          </strong>
          <small>
            {(s.l.name || s.l.variant) && (
              <>
                <bdi>{s.k}</bdi> ·{" "}
              </>
            )}
            {t("السعر", "Price")}{" "}
            <bdi dir="ltr">
              {fmt(p.price)} {currency}
            </bdi>
          </small>
          <small>
            {cost} <bdi>{fmt(p.cost)}</bdi> · {t("بتاريخ", "as of")}{" "}
            <bdi>{p === a ? a.date : b.date}</bdi>
          </small>
        </div>
        <label>
          {t("الكمية", "Qty")}
          <input
            aria-label={t("كمية", "Quantity") + " " + s.k}
            inputMode="numeric"
            value={v}
            onChange={(e) => set(normalize(e.target.value))}
            aria-invalid={!units(v)}
          />
        </label>
        <div className="kitStock">
          {t("المتاح", "On hand")} <strong>{p.available}</strong> ·{" "}
          {t("القادم", "Inbound")} {p.incoming}
        </div>
      </div>
    );
  }
  const max = Math.max(result?.before.price ?? 0, result?.after.price ?? 0, 1);
  return (
    <dialog
      className="kit"
      aria-labelledby="kitTitle"
      ref={modal}
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
    >
      <div className="kitHead">
        <h2 id="kitTitle">
          <PackagePlus />
          {plan
            ? t("توريد الباقة", "Bundle supply")
            : t("محاكي الباقة", "Bundle simulator")}
        </h2>
        <button onClick={leave}>
          {t("ar", "en") === "ar" ? <ChevronRight /> : <ChevronLeft />}
          {plan
            ? t("للمحاكاة", "Simulator")
            : t("العودة للزوج", "Back to pair")}
        </button>
      </div>
      <div className="kitContext">
        <bdi>
          {demo ? t("عينة تجريبية", "Demo data") : t("ملف محلي", "Local file")}{" "}
          · {fingerprint.slice(0, 8)}
        </bdi>
        <bdi>
          {demo
            ? store === "Dubai"
              ? t("دبي", "Dubai")
              : t("الرياض", "Riyadh")
            : store}{" "}
          · {currency}
        </bdi>
        <bdi dir="ltr">{start === end ? start : start + " – " + end}</bdi>
      </div>
      {plan && result ? (
        <SupplyGoal
          {...{
            purchasing,
            pair,
            parts: [a, b],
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
          }}
        />
      ) : (
        <>
          <button
            className="planEntry"
            ref={planButton}
            disabled={!result}
            onClick={begin}
          >
            <PackagePlus />
            {t("تخطيط توريد الباقة", "Plan bundle supply")}
            <span>{t("الهدف والنواقص", "Target & shortages")}</span>
          </button>
          <div className="kitBody">
            <div>
              {part(pair[0], a, qa, setA)}
              {part(pair[1], b, qb, setB)}
              <small>
                {t(
                  "آخر سعر قبل الخصم وتكلفة من بند مدفوع غير مُرتجع بالكامل في الفترة.",
                  "Latest list price and cost from a retained paid line in this period.",
                )}
              </small>
              <div className="kitMode">
                {(["discount", "price"] as const).map((m) => (
                  <button
                    key={m}
                    aria-pressed={mode === m}
                    onClick={() => change(m)}
                  >
                    {m === "price" ? priceTitle : discountTitle}
                  </button>
                ))}
              </div>
              <label className="kitPrice">
                {mode === "price"
                  ? priceTitle + " · " + currency
                  : t("نسبة الخصم", "Discount rate") + " (%)"}
                <input
                  inputMode="decimal"
                  data-testid="kitValue"
                  placeholder={
                    mode === "price" ? fmt(result?.before.price ?? null) : "0"
                  }
                  value={value}
                  onChange={(e) =>
                    (mode === "price" ? fix : disc)(normalize(e.target.value))
                  }
                />
              </label>
              {!result && (
                <p role="alert">
                  {t(
                    "الكمية من 1 إلى 999. أدخل سعرًا غير سالب أو خصمًا من 0 إلى 100 بمنزلتين عشريتين كحد أقصى.",
                    "Use 1–999 units, a non-negative price or 0–100% discount with up to two decimals.",
                  )}
                </p>
              )}
            </div>
            <div aria-live="polite" className="kitResult">
              <h2>
                {t("نتيجة باقة واحدة", "Per bundle")} · {currency}
              </h2>
              {result ? (
                <>
                  <div className="kitCompare">
                    <div>
                      <span></span>
                      <strong>{t("منفردة", "Separate")}</strong>
                      <strong>{t("باقة", "Bundle")}</strong>
                    </div>
                    <div>
                      <span>{t("السعر", "Price")}</span>
                      {[result.before, result.after].map(({ price }, i) => (
                        <strong key={i} dir="ltr">
                          {fmt(price)}
                          <i>
                            <i style={{ width: (price * 100) / max + "%" }} />
                          </i>
                        </strong>
                      ))}
                    </div>
                    {(
                      [
                        ["cost", cost],
                        ["profit", profit],
                        ["margin", margin],
                      ] as const
                    ).map(([key, title]) => (
                      <div key={key}>
                        <span>{title}</span>
                        {[result.before, result.after].map((r, i) => (
                          <bdi dir="ltr" key={i}>
                            {key === "margin" ? pct(r.margin) : fmt(r[key])}
                          </bdi>
                        ))}
                      </div>
                    ))}
                  </div>
                  {result.after.cost === null ? (
                    <p role="alert">
                      {t(
                        "التكلفة غير مكتملة. الربح والهامش غير متاحين.",
                        "Missing cost. Profit and margin unavailable.",
                      )}
                    </p>
                  ) : (
                    <div
                      className={
                        "kitDiff " +
                        (result.difference < 0
                          ? "loss"
                          : result.difference > 0
                            ? "gain"
                            : "")
                      }
                    >
                      {t("فرق الربح", "Profit change")}
                      <strong dir="ltr">
                        {result.difference > 0 ? "+" : ""}
                        {fmt(result.difference)} {currency}
                      </strong>
                    </div>
                  )}
                  {(!result.after.price || !result.before.price) && (
                    <small>
                      {t(
                        "الهامش غير معرّف عند السعر صفر.",
                        "Margin is undefined at zero price.",
                      )}
                    </small>
                  )}
                  <div className="kitLimit">
                    <div>
                      <strong data-testid="capacity">{result.capacity}</strong>{" "}
                      {capacity}
                    </div>
                    <span>
                      {t("العنصر المحدِّد", "Limited by")} ·{" "}
                      <bdi>{limiter(result.limiter)}</bdi>
                    </span>
                  </div>
                  {!result.capacity && (
                    <p role="alert">
                      {t(
                        "المتاح لا يكفي لباقة واحدة. القادم غير محسوب.",
                        "Insufficient stock. Inbound units excluded.",
                      )}
                    </p>
                  )}
                  <div className="kitHistory">
                    <strong>{t("الطلبات الفعلية", "Actual orders")}</strong>
                    <p>
                      {t("طلبات مشتركة", "Shared orders")}{" "}
                      <bdi>{orders.length}</bdi> ·{" "}
                      {t(
                        "منها ما يكفي للكميات المختارة",
                        "Meeting both quantities",
                      )}{" "}
                      <bdi>{matches}</bdi>
                    </p>
                    <small>
                      {t(
                        "محاكاة فقط. لا توقع نمو أو حجز مخزون.",
                        "Simulation only. No sales uplift assumed or stock reserved.",
                      )}
                    </small>
                  </div>
                </>
              ) : (
                <p>
                  {t(
                    "أكمل المدخلات لعرض المقارنة.",
                    "Complete inputs to compare.",
                  )}
                </p>
              )}
            </div>
          </div>
          <div className="kitSave">
            <label>
              {t("اسم السيناريو", "Scenario name")}
              <input
                maxLength={48}
                value={name}
                data-testid="kitName"
                onChange={(e) => {
                  label(e.target.value);
                  done("");
                }}
              />
            </label>
            <button
              className="primary"
              disabled={busy || !validName || !result}
              onClick={save}
            >
              <Save />
              {t("حفظ محلي", "Save locally")}
            </button>
            <button disabled={!result && !rows.length} onClick={exportRows}>
              <Download />
              CSV
            </button>
          </div>
          {!!name && !validName && (
            <p role="alert">
              {t("اختر اسمًا صالحًا وغير مكرر.", "Choose a valid, unique name.")}
            </p>
          )}
          {error && (
            <p role="alert">
              {t(
                "تعذّر الوصول للحفظ المحلي. راجع الاسم وأعد فتح الباقة.",
                "Local storage failed. Check the name and reopen this pair.",
              )}
            </p>
          )}
          {ok && (
            <small role="status">
              {t("حُفظ", "Saved")} · {ok}
            </small>
          )}
          <div className="kitSaved">
            <h2>
              {t("مقارنة السيناريوهات", "Compare scenarios")} · {rows.length}
            </h2>
            <small>
              {t(
                rows.length
                  ? "اختر اسمًا لاستعادة الإعدادات. السعة حسب المتاح الآن."
                  : "احفظ أول سيناريو لهذا الزوج والفترة لتتمكن من المقارنة.",
                rows.length
                  ? "Select a name to restore inputs. Capacity uses current stock."
                  : "Save a scenario for this pair and period to start comparing.",
              )}
            </small>
            {snapshots.map(
              ({ row, r }) =>
                r && (
                  <div className="kitRow" key={row.name}>
                    <button onClick={() => restore(row)}>{row.name}</button>
                    <div>
                      <small>
                        <bdi dir="ltr">
                          {productTitle(a.k)} × {row.a}
                        </bdi>
                      </small>
                      <small>
                        <bdi dir="ltr">
                          {productTitle(b.k)} × {row.b}
                        </bdi>
                      </small>
                    </div>
                    <div>
                      <small>{priceTitle}</small>
                      {fmt(r.after.price)}
                    </div>
                    <div>
                      <small>{profit}</small>
                      <bdi dir="ltr">{fmt(r.after.profit)}</bdi>
                    </div>
                    <div>
                      <small>{margin}</small>
                      <bdi dir="ltr">{pct(r.after.margin)}</bdi>
                    </div>
                    <div>
                      <small>{capacity}</small>
                      {r.capacity}
                      {r.capacity !== row.capacity && (
                        <small>
                          {t("عند الحفظ", "Saved at")} {row.capacity}
                        </small>
                      )}
                    </div>
                  </div>
                ),
            )}
          </div>
        </>
      )}
    </dialog>
  );
}
