import { Download, Upload, FileSpreadsheet } from "lucide-react";
import type { T } from "./ui";
import { deferredView } from "./deferredView";
import { sample, type Batch, type Source } from "./store";

export const ImportDetails = deferredView(() =>
  import("./ImportDetails").then((m) => m.ImportDetails),
);
export function Importer({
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
  return (
    <section>
      <h2>
        <FileSpreadsheet />
        {t("استيراد ملف محلي", "Import a local file")}
      </h2>
      <p>
        {t(
          "يبقى الملف على جهازك. استخدم معرّفات مجهولة فقط.",
          "Files stay on this device. Use anonymous IDs only.",
        )}{" "}
        CSV · UTF-8 · 5 MB · 30,000
      </p>
      <p>
        {t(
          "يكفي أربعة أعمدة: التاريخ والمنتج والكمية وسعر الوحدة، بعناوين عربية أو إنجليزية. أضف تكلفة الوحدة لترى الربح والهامش.",
          "Four columns are enough: date, product, quantity and unit price, with Arabic or English headers. Add unit cost to see profit and margin.",
        )}
      </p>
      <div className="row">
        <label className="button primary file">
          <Upload />
          {t("اختيار ملف", "Choose CSV")}
          <input
            type="file"
            accept=".csv"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) preview(Promise.resolve({ file, demo: false }));
              e.target.value = "";
            }}
          />
        </label>
        <button onClick={() => preview(sample())}>
          {t("تحميل العينة", "Load sample")}
        </button>
        <a href="/sample.csv" download>
          <Download />
          {t("تنزيل العينة", "Download sample")}
        </a>
        <a download href="/template.csv">
          <Download />
          {t("قالب بسيط", "Simple template")}
        </a>
        <a download href="/errors.csv">
          {t("مثال أخطاء", "Error sample")}
        </a>
      </div>
      <ImportDetails {...{ t, batch, busy, preview, confirm, clear }} />
    </section>
  );
}
