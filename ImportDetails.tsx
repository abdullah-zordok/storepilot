import { Grid, type T } from "./ui";
import { fields } from "./domain";
import type { Batch, Source } from "./store";

export function ImportDetails({
  t,
  batch,
  preview,
  confirm,
  clear,
}: {
  t: T;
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
    number: t("رقم ناقص أو خارج الحدود", "Missing or out-of-range value"),
    returned: t("المرتجع أكبر من المباع", "Returns exceed sales"),
    inventory: t("بيانات المخزون غير متطابقة", "Inconsistent inventory"),
    size: t("المطلوب من 1 إلى 30 ألف بند", "Expected 1–30,000 lines"),
  };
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
          <details open={batch.map.includes(-1)}>
            <summary>{t("ربط الأعمدة", "Column mapping")}</summary>
            <div className="row">
              {fields.map((f, i) => (
                <label key={f}>
                  {f}
                  <select
                    value={batch.map[i]}
                    onChange={(e) =>
                      preview(
                        Promise.resolve({
                          ...batch.source,
                          map: batch.map.map((v, j) =>
                            i === j ? +e.target.value : v,
                          ),
                        }),
                      )
                    }
                  >
                    <option value={-1}>—</option>
                    {batch.headers.map((h, j) => (
                      <option key={j} value={j}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </details>
          {batch.errors.length ? (
            <Grid
              label={t("أخطاء الاستيراد", "Import errors")}
              t={t}
              head={[t("السجل", "Record"), t("السبب", "Reason")]}
              rows={batch.errors.map(([n, key]) => [n, reason[key]])}
            />
          ) : (
            <button className="primary" onClick={confirm}>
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
