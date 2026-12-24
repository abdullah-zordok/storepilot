import { ProductLabel } from "./productNames";
import { useState } from "react";
import { ArrowLeft, CalendarDays, PackagePlus } from "lucide-react";
import { shift } from "./domain";
import type { Book, Increase } from "./supply";
import type { Stock } from "./Catalog";
import type { T } from "./ui";
import { schedule, type allocate } from "./priorities";
import "./increase.css";

export function draftMatch(
  book: Book,
  ref: string,
  vendor: string,
  short: number,
  t: T,
) {
  const orders = book.orders.filter(
    (o) => o.status === "draft" && o.items.some((i) => i.ref === ref),
  );
  const order = orders[0],
    line = order?.items.find((i) => i.ref === ref);
  const max = Math.min(short, 9999999) - (line?.qty ?? 0);
  const reason =
    orders.length !== 1
      ? t(
          "عدة مسودات لهذا الصنف. راجع الأوامر أولًا.",
          "Multiple drafts. Check purchase orders first.",
        )
      : order.goal
        ? t("مرتبطة بهدف منفصل.", "Linked to a separate goal.")
        : vendor && order.vendor !== vendor
          ? t("المورد مختلف", "Different supplier") + " · " + order.vendor
          : short > 9999999 && max <= 0
            ? t("بلغ البند حد الكمية", "Line limit reached")
            : max <= 0
              ? t("الكمية كافية في المسودة", "Draft quantity sufficient")
              : "";
  return { order, line, max, reason };
}

type Props = {
  book: Book;
  stock: Stock;
  title: string;
  plan: ReturnType<typeof allocate>;
  zone: string;
  store: string;
  currency: string;
  t: T;
  money: (v: number | null) => string;
  include: boolean;
  protect: boolean;
  blocked: boolean;
  back: () => void;
  commit: (c: Increase) => Promise<void>;
};
export function DraftIncrease({
  book,
  stock,
  title,
  plan,
  zone,
  store,
  currency,
  t,
  money,
  include,
  protect,
  blocked,
  back,
  commit,
}: Props) {
  const ref = stock.ref,
    p = plan.pools.get(ref)!;
  const { order, line, max, reason } = draftMatch(
    book,
    ref,
    p.vendor,
    p.short,
    t,
  );
  const [raw, change] = useState(String(max)),
    [confirmed, verify] = useState(false);
  if (!line || reason)
    return <button onClick={back}>{t("العودة", "Back")}</button>;
  const delta = /^\d+$/.test(raw) ? Number(raw) : 0,
    valid = delta >= 1 && delta <= max;
  const qty = line.qty + (valid ? delta : 0);
  const eta = shift(plan.today, line.lead);
  const needs = plan.bySupplier.get(p.vendor)!.get(ref)!.needs;
  const before = schedule(needs, eta, line.qty),
    after = schedule(needs, eta, qty);
  const price = (n: number) =>
    line.cost === null ? t("غير متاحة", "Unknown") : money(line.cost * n);
  const shortcuts = [...new Set(needs.map((n) => n.due).filter(Boolean))]
    .map((date) => ({
      date,
      units:
        needs.reduce(
          (sum, n) => sum + (n.due && n.due <= date ? n.qty : 0),
          0,
        ) - line.qty,
    }))
    .filter((s) => s.units > 0 && s.units < max);
  const canSave = valid && !blocked && (!!p.vendor || confirmed);
  return (
    <div className="inc">
      <div className="incBar">
        <button onClick={back} disabled={blocked} className="incBack">
          <ArrowLeft size={16} />
          {t("رجوع", "Back")}
        </button>
        <h3>{t("استكمال المسودة", "Increase draft")}</h3>
        <bdi>
          {store} · {currency}
        </bdi>
      </div>
      <div className="incCard">
        <div className="incBand">
          <PackagePlus />
          <strong>
            <bdi>{order.id}</bdi> · <bdi>{order.vendor}</bdi>
          </strong>
          <span>
            <ProductLabel sku={stock.k} />
          </span>
        </div>
        <div className="incGrid">
          <div>
            <div className="incNumbers">
              {[
                [t("العجز الفعلي", "Shortage"), p.short],
                [t("في المسودة", "Drafted"), line.qty],
                [t("بعد الزيادة", "After"), valid ? qty : "—"],
              ].map(([k, v]) => (
                <div key={k}>
                  {k}
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
            <div className="incTrack" aria-hidden="true">
              <i style={{ width: (line.qty / p.short) * 100 + "%" }} />
              <i style={{ width: ((qty - line.qty) / p.short) * 100 + "%" }} />
            </div>
            <p>
              {t("الوارد المحتسب", "Inbound counted")} {p.used} ·{" "}
              {t(
                "العجز لن يتغير بحفظ المسودة.",
                "Drafts do not reduce shortages.",
              )}
            </p>
            <label className="incInput">
              {t("وحدات إضافية", "Units to add")}
              <input
                className="incQty"
                inputMode="numeric"
                aria-invalid={!valid}
                aria-describedby="incRange"
                maxLength={8}
                value={raw}
                onChange={(e) =>
                  change(
                    e.target.value.replace(/[٠-٩]/g, (d) =>
                      String(d.charCodeAt(0) - 1632),
                    ),
                  )
                }
              />
            </label>
            <div
              aria-live="polite"
              id="incRange"
              className={!valid ? "rpWarn" : ""}
            >
              {valid
                ? t("النطاق المسموح", "Allowed range")
                : t("أدخل عددًا صحيحًا بين", "Enter a whole number in")}{" "}
              <bdi dir="ltr">1 – {max}</bdi>
            </div>
            {shortcuts.length > 0 && (
              <div className="incShortcuts">
                {shortcuts.map((s) => (
                  <button
                    className="incBy"
                    key={s.date}
                    onClick={() => change(String(s.units))}
                  >
                    {t("حتى", "Through")} <bdi>{s.date}</bdi>{" "}
                    <bdi dir="ltr">+{s.units}</bdi>
                  </button>
                ))}
                <button className="incFull" onClick={() => change(String(max))}>
                  {t("كامل الفرق", "Full gap")} <bdi dir="ltr">+{max}</bdi>
                </button>
              </div>
            )}
            {!p.vendor && (
              <label className="incCheck">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => verify(e.target.checked)}
                />
                {t(
                  "المورد غائب من الملف. أؤكد استخدام مورد المسودة",
                  "No supplier in file. Confirm draft supplier",
                )}{" "}
                · <bdi>{order.vendor}</bdi>
              </label>
            )}
          </div>
          <div>
            <div className="incEta">
              <CalendarDays size={18} />
              {t("الوصول إذا اعتُمدت اليوم", "Arrival if approved today")}{" "}
              <bdi>{eta}</bdi>
            </div>
            {after.map((n, i) => (
              <div className="incGoal" key={n.name}>
                <div>
                  <strong>{n.name}</strong>
                  <small>
                    <bdi>{n.due || t("دون موعد", "No date")}</bdi>{" "}
                    {n.late && n.units > 0 && (
                      <span className="rpWarn">{t("بعد الموعد", "Late")}</span>
                    )}
                  </small>
                </div>
                <bdi dir="ltr">
                  {before[i].units} → {n.units} / {n.qty}
                </bdi>
              </div>
            ))}
            <p>
              {t(
                "قبل الزيادة وبعدها من احتياج كل هدف، بدءًا بالأقرب.",
                "Before → after / needed. Earliest first.",
              )}
            </p>
            <div className="incCost">
              <div>
                {t("سعر الوحدة في المسودة", "Draft unit cost")}
                <bdi>{price(1)}</bdi>
              </div>
              <div>
                {t("تكلفة البند بعد الزيادة", "Updated line cost")}
                <bdi>{valid ? price(qty) : "—"}</bdi>
              </div>
              <div aria-live="polite">
                {t("فرق التكلفة", "Cost increase")}
                <bdi className="incDiff">{valid ? price(delta) : "—"}</bdi>
              </div>
            </div>
            {line.cost === null && (
              <p className="rpWarn">
                {t(
                  "تكلفة المسودة مفقودة وستبقى فارغة.",
                  "Draft cost is missing and will remain blank.",
                )}
              </p>
            )}
          </div>
        </div>
        <div className="incFooter">
          <span>
            {t(
              "تعديل هذا البند فقط دون اعتماد أو إرسال.",
              "This item only. No approval or sending.",
            )}
          </span>
          <button
            className="primary incConfirm"
            disabled={!canSave}
            onClick={() =>
              canSave &&
              commit({
                op: "increase",
                store,
                currency,
                ref,
                vendor: order.vendor,
                available: p.available,
                short: p.short,
                zone,
                id: order.id,
                rev: book.rev,
                today: plan.today,
                prior: line.qty,
                delta,
                cost: line.cost,
                lead: line.lead,
                include,
                protect,
                confirmedVendor: confirmed,
              })
            }
          >
            {t("تأكيد الزيادة", "Confirm increase")}{" "}
            {valid && <bdi dir="ltr">+{delta}</bdi>}
          </button>
        </div>
      </div>
    </div>
  );
}
