import { Grid, type T } from "./ui";
import { fields, summary } from "./domain";
import { currencies, defaults, extras, type Required } from "./importMap";
import "./importer.css";
import type { Batch, Source } from "./store";

export function ImportDetails({
  t,
  batch,
  busy,
  preview,
  confirm,
  clear,
}: {
  t: T;
  busy: boolean;
  batch?: Batch & { source: Source };
  preview: (s: Promise<Source>) => void;
  confirm: () => void;
  clear: () => void;
}) {
  const reason: Record<string, string> = {
    quotes: t("اقتباس غير صالح", "Invalid quotes"),
    columns: t(
      "اربط جميع الأعمدة دون تكرار العناوين",
      "Map all columns with unique headers",
    ),
    text: t(
      "معرّف ناقص أو نص غير آمن أو عدد حقول خاطئ",
      "Missing or unsafe ID or incorrect field count",
    ),
    format: t("العملة أو الحالة غير مدعومة", "Unknown currency or status"),
    dateError: t("تاريخ غير صالح", "Invalid date"),
    zone: t(
      "تحقق من المنطقة الزمنية وتوحيد العملة لكل متجر",
      "Invalid time zone or conflicting store settings",
    ),
    duplicate: t("سطر طلب مكرر", "Duplicate order line"),
    order: t(
      "تعارض في تاريخ الطلب أو العميل",
      "Order date or customer conflict",
    ),
    number: t("رقم ناقص أو خارج الحدود أو بأكثر من منزلتين عشريتين", "Missing or out-of-range value, or more than two decimals"),
    returned: t("المرتجع أكبر من المباع", "Returns exceed sales"),
    inventory: t("بيانات المخزون غير متطابقة", "Inconsistent inventory"),
    required: t(
      "اختر الأعمدة الناقصة من قائمة ربط الأعمدة",
      "Choose the missing columns in the column mapping",
    ),
    repeat: t(
      "عمود واحد مربوط بأكثر من حقل",
      "One column is mapped to more than one field",
    ),
    size: t("المطلوب من 1 إلى 30 ألف بند", "Expected 1–30,000 lines"),
  };
  const fieldNames: Record<string, string> = {
    date: t("التاريخ", "Date"),
    sku: t("رمز المنتج", "Product code"),
    name: t("اسم المنتج", "Product name"),
    qty: t("الكمية", "Quantity"),
    unitPrice: t("سعر الوحدة (ليس إجمالي السطر)", "Unit price (not line total)"),
    unitCost: t("تكلفة الوحدة", "Unit cost"),
    netDiscount: t("الخصم على السطر", "Line discount"),
    returnedQty: t("الكمية المرتجعة", "Units returned"),
    orderId: t("رقم الطلب", "Order number"),
    lineId: t("رقم السطر", "Line number"),
    status: t("حالة الطلب", "Order status"),
    customerKey: t("العميل", "Customer"),
    store: t("المتجر أو الفرع", "Store or branch"),
    currency: t("العملة", "Currency"),
    timezone: t("المنطقة الزمنية", "Time zone"),
    onHand: t("المتاح في المخزون", "On hand"),
    leadDays: t("مهلة التوريد بالأيام", "Lead time in days"),
    safety: t("مخزون الأمان", "Safety stock"),
    category: t("الفئة", "Category"),
    variant: t("الخيار", "Variant"),
    supplier: t("المورد", "Supplier"),
  };
  const need: Record<Required, string> = {
    date: fieldNames.date,
    product: t("المنتج (الاسم أو الرمز)", "Product (name or code)"),
    qty: fieldNames.qty,
    unitPrice: t("سعر الوحدة", "Unit price"),
  };
  const essential = ["date", "name", "sku", "qty", "unitPrice", "unitCost"];
  const names = batch ? [...fields, ...extras].slice(0, batch.map.length) : [];
  const info = batch?.info;
  const missing = (f: string) => !!batch?.absent.includes(f);
  const again = (patch: Partial<Source>) =>
    batch && preview(Promise.resolve({ ...batch.source, ...patch }));
  const pick = (f: string) => {
    const i = names.indexOf(f);
    return (
      <label key={f}>
        <span>{fieldNames[f]}</span>
        <select
          disabled={busy}
          data-field={f}
          value={batch!.map[i]}
          onChange={(e) =>
            again({
              map: batch!.map.map((v, j) => (i === j ? +e.target.value : v)),
            })
          }
        >
          <option value={-1}>{t("غير موجود", "Not in file")}</option>
          {batch!.headers.map((h, j) => (
            <option key={j} value={j}>
              {h || t("عمود ", "Column ") + (j + 1)}
            </option>
          ))}
        </select>
      </label>
    );
  };
  const paid = batch ? summary(batch.lines) : null;
  const amount = (n: number) => (n / 100).toFixed(2);
  // What the file does not say, and what that changes.
  const notes: string[] = [];
  if (info && batch?.lines.length) {
    if (missing("unitCost"))
      notes.push(
        t(
          "لا يوجد عمود تكلفة. سيظهر الربح والهامش «غير معروف» ولن يُحسبا بتكلفة صفر.",
          "No cost column. Profit and margin will show as unknown, never computed with a zero cost.",
        ),
      );
    else {
      if (info.missingCost)
        notes.push(
          t("بنود بلا تكلفة، يبقى ربح منتجاتها غير معروف: ", "Lines without a cost, so their products' profit stays unknown: ") +
            info.missingCost,
        );
      if (info.zeroCost)
        notes.push(
          t("بنود تكلفتها المكتوبة صفر وستُحسب كما هي: ", "Lines with a written cost of zero, used as is: ") +
            info.zeroCost,
        );
    }
    if (missing("onHand"))
      notes.push(
        t(
          "لا يوجد رصيد مخزون. صفحات المخزون لن تُحسب.",
          "No stock balance. Inventory pages stay unavailable.",
        ),
      );
    else if (missing("leadDays") || missing("safety"))
      notes.push(
        t(
          `المهلة أو مخزون الأمان غير موجودين. نفترض مهلة ${defaults.leadDays} أيام وأمان ${defaults.safety}.`,
          `Lead time or safety stock is missing. We assume ${defaults.leadDays} days and ${defaults.safety} units.`,
        ),
      );
    if (missing("orderId"))
      notes.push(
        t(
          "لا يوجد رقم طلب. كل سطر بيع مستقل، ولن تُحسب المنتجات المشتراة معًا.",
          "No order number. Each row is a separate sale, and bought-together analysis is unavailable.",
        ),
      );
    else if (missing("customerKey"))
      notes.push(
        t(
          "لا يوجد عميل. لن يُحسب تكرار الشراء.",
          "No customer. Repeat purchases are unavailable.",
        ),
      );
    if (missing("returnedQty") || missing("netDiscount"))
      notes.push(
        t(
          "لا توجد مرتجعات أو خصومات في الملف، فالمبيعات لا تطرح إلا المكتوب فيه.",
          "Returns or discounts are not in the file, so sales only subtract what it lists.",
        ),
      );
    if (missing("status"))
      notes.push(
        t(
          "لا توجد حالة طلب. نحسب كل السطور مبيعات مكتملة.",
          "No order status. Every row counts as a completed sale.",
        ),
      );
  }
  return (
    <>
      {batch && (
        <>
          <hr />
          <h2>
            {t("معاينة قبل الاستبدال", "Preview replacement")} ·{" "}
            {batch.lines.length}
          </h2>
          <p>
            {t(
              "سيحل الملف محل جميع السجلات الحالية دون دمج.",
              "This file replaces all existing records without merging.",
            )}
          </p>
          <Grid
            label={t("معاينة الملف", "File preview")}
            t={t}
            head={batch.headers}
            rows={batch.preview}
          />
          {info && (
            <div className="impSettings row">
              {missing("currency") && (
                <label>
                  {t("عملة الملف", "File currency")}
                  <select
                    disabled={busy}
                    value={info.options.currency}
                    onChange={(e) =>
                      again({
                        options: { ...batch.source.options, currency: e.target.value },
                      })
                    }
                  >
                    {currencies.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              )}
              {info.slashDates && (
                <label>
                  {t("ترتيب التاريخ", "Date order")}
                  <select
                    disabled={busy}
                    value={info.options.dateOrder}
                    onChange={(e) =>
                      again({
                        options: {
                          ...batch.source.options,
                          dateOrder: e.target.value as "dmy" | "mdy",
                        },
                      })
                    }
                  >
                    <option value="dmy">
                      {t("يوم / شهر / سنة", "Day / month / year")}
                    </option>
                    <option value="mdy">
                      {t("شهر / يوم / سنة", "Month / day / year")}
                    </option>
                  </select>
                </label>
              )}
              {info.ambiguous && (
                <p className="impWarn" role="status">
                  {t(
                    "كل التواريخ تصلح بالترتيبين. تأكد من الاختيار قبل الاستيراد.",
                    "Every date fits both orders. Confirm the choice before importing.",
                  )}
                </p>
              )}
            </div>
          )}
          <details open={!!info} className="impMap">
            <summary>{t("ربط الأعمدة", "Column mapping")}</summary>
            {!!info?.needs.length && (
              <p role="alert">
                {t("لم نتعرف على: ", "Not recognized: ")}
                {info.needs.map((n) => need[n]).join(t("، ", ", "))}
              </p>
            )}
            <div className="impFields">
              {essential.filter((f) => names.includes(f)).map(pick)}
            </div>
            <details className="impMore">
              <summary>{t("أعمدة اختيارية", "Optional columns")}</summary>
              <div className="impFields">
                {names.filter((f) => !essential.includes(f)).map(pick)}
              </div>
            </details>
          </details>
          {info && !!batch.lines.length && paid && (
            <div className="impRead">
              <h3>{t("هكذا قرأنا الملف", "How we read the file")}</h3>
              <p>
                <bdi dir="ltr">
                  {info.from} → {info.to}
                </bdi>{" "}
                · {t("صافي المبيعات", "Net sales")}{" "}
                <bdi dir="ltr">
                  {amount(paid.sales)}{" "}
                  {new Set(batch.lines.map((l) => l.currency)).size === 1
                    ? batch.lines[0].currency
                    : ""}
                </bdi>{" "}
                · {t("صافي الوحدات", "Net units")} {paid.units}
              </p>
              <Grid
                label={t("أول ثلاثة بنود", "First three lines")}
                t={t}
                head={[
                  fieldNames.date,
                  t("المنتج", "Product"),
                  fieldNames.qty,
                  need.unitPrice,
                  fieldNames.unitCost,
                ]}
                rows={batch.lines
                  .slice(0, 3)
                  .map((l) => [
                    <bdi>{l.date}</bdi>,
                    <bdi>{l.name ?? l.sku}</bdi>,
                    l.qty,
                    amount(l.unitPrice),
                    l.unitCost === null
                      ? t("غير معروفة", "Unknown")
                      : amount(l.unitCost),
                  ])}
              />
              {!!notes.length && (
                <ul>
                  {notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {info && batch.errors.some(([, key]) => key === "format") && (
            <p>
              {t(
                "نفهم الحالات: مدفوع، مكتمل، تم التوصيل، ملغي. لو حالات ملفك مختلفة اختر «غير موجود» لعدم استخدام العمود.",
                "Supported statuses: paid, completed, delivered, cancelled. If yours differ, choose “Not in file” to ignore the column.",
              )}
            </p>
          )}
          {batch.errors.length ? (
            <Grid
              label={t("أخطاء الاستيراد", "Import errors")}
              t={t}
              head={[t("السجل", "Record"), t("السبب", "Reason")]}
              rows={batch.errors.map(([n, key]) => [n, reason[key]])}
            />
          ) : (
            <button className="primary" disabled={busy} onClick={confirm}>
              {t("تأكيد الاستيراد", "Confirm import")}
            </button>
          )}
        </>
      )}
      <hr />
      <details>
        <summary>{t("دليل تنسيق الأعمدة", "CSV field guide")}</summary>
        <p>
          {t(
            "أعمدة اختيارية تُقرأ بالاسم وتثبت لكل منتج في المتجر",
            "Optional exact headers, consistent per store and SKU",
          )}{" "}
          <bdi>name, category, variant, supplier</bdi>
        </p>
        <a href="/sample-v2.csv" download>
          {t("عينة الإصدار السابق", "Previous sample")}
        </a>
        <Grid
          label={t("دليل الأعمدة", "Column guide")}
          t={t}
          head={["CSV", t("المعنى", "Meaning")]}
          rows={fields.map((f, i) => [
            f,
            [
              t("معرّف المتجر", "Store ID"),
              "SAR / AED / USD / EUR / EGP / QAR / GBP",
              "IANA · Asia/Riyadh",
              t("رقم الطلب", "Order ID"),
              t("رقم السطر ضمن الطلب", "Line ID within order"),
              "YYYY-MM-DD",
              t("رمز المنتج", "Product code"),
              t("الكمية 1–1000", "Quantity 1–1000"),
              t(
                "سعر الوحدة قبل الخصم دون شحن وضريبة",
                "Price excluding discount, shipping and taxes",
              ),
              t("تكلفة الوحدة أو فراغ", "Unit cost or blank"),
              t("الخصم المتبقي بعد الرد", "Remaining discount"),
              t("الكمية المرتجعة", "Units returned"),
              "paid / cancelled",
              t("معرّف عميل مجهول", "Anonymous customer ID"),
              t("المتاح الآن", "On hand"),
              t("مهلة التوريد بالأيام", "Lead time in days"),
              t("مخزون الأمان", "Safety stock"),
            ][i],
          ])}
        />
      </details>
      <p>
        {t(
          "موصلات سلة وShopify مخطط لها لاحقًا.",
          "Salla and Shopify connectors are planned.",
        )}
      </p>
      <button className="danger" onClick={clear}>
        {t("حذف البيانات المحلية", "Delete local data")}
      </button>
    </>
  );
}
