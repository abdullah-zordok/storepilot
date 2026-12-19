import { useEffect, useRef, useState } from "react";
import { shelf, compare, snapshot, type Shelf, type Trial } from "./trialStore";
import type { Impact, WindowSpec } from "./historical";
import type { T } from "./ui";
export function TrialPanel({
  scope,
  spec,
  result,
  token,
  historyPage,
  t,
  go,
}: {
  scope: string;
  spec: WindowSpec;
  result?: Impact;
  token: (sku: string) => string | undefined;
  historyPage: boolean;
  t: T;
  go: (url: string) => void;
}) {
  const [state, set] = useState<Shelf>();
  const [undo, remember] = useState<Trial[]>();
  const [notice, say] = useState("");
  const [pair, select] = useState<string[]>([]);
  const lock = useRef(false);
  const [busy, wait] = useState(false);
  const fail = t(
    "تعذّر الحفظ المحلي أو القراءة. أعد التحميل.",
    "Local storage failed. Reload to retry.",
  );
  useEffect(() => {
    let alive = true;
    shelf(scope).then(
      (s) => {
        if (alive) set(s);
      },
      () => {
        if (alive) say(fail);
      },
    );
    return () => {
      alive = false;
    };
  }, [scope]);
  async function write(next: Trial[], message: string, revert = false) {
    if (!state || lock.current) return;
    lock.current = true;
    wait(true);
    try {
      const saved = await shelf(scope, {
        expected: state.revision,
        runs: next,
      });
      remember(revert ? undefined : state.runs);
      set(saved);
      select([a?.id, b?.id].filter(Boolean) as string[]);
      say(message);
    } catch (e) {
      if (e instanceof Error && e.message === "conflict") {
        try {
          set(await shelf(scope));
          remember(undefined);
          select([a?.id, b?.id].filter(Boolean) as string[]);
          say(
            t(
              "تغيّر السجل في تبويب آخر. راجع النسخة المحدثة.",
              "History changed in another tab. Review the refreshed list.",
            ),
          );
        } catch {
          say(fail);
        }
      } else say(fail);
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  const runs = state?.runs ?? [];
  const same = runs.some((r) => r.cut === spec.cut && r.days === spec.days);
  const fmt = (v: number | null) => (v === null ? "—" : Number(v.toFixed(2)));
  const name = (r: Trial) =>
    r.cut +
    " · " +
    r.days +
    " " +
    t("يوم", "days") +
    " · #" +
    (runs.indexOf(r) + 1);
  const a = runs.find((r) => r.id === pair[0]) ?? runs[0];
  const b =
    runs.find((r) => r.id === pair[1] && r !== a && r.cut === a.cut) ??
    runs.find((r) => r !== a && r.cut === a.cut);
  const comparison = a && b ? compare(a, b) : null;
  return (
    <div className="btShelf">
      {result ? (
        <div className="row">
          <button
            className="primary"
            disabled={
              !state || busy || same || !result.rows.some((r) => r.metric)
            }
            onClick={() =>
              write(
                [snapshot(scope, spec, result, token), ...runs],
                t("حُفظت على هذا الجهاز", "Saved on device"),
              )
            }
          >
            {same
              ? t("محفوظة محليًا", "Saved locally")
              : t("حفظ التجربة محليًا", "Save locally")}
          </button>
          <small>
            {t(
              "كل الأصناف المؤهلة · دون إرسال",
              "All eligible items · no upload",
            )}
          </small>
        </div>
      ) : (
        <>
          <h3>
            {t(
              "تجارب هذا الملف والمتجر على الجهاز",
              "On-device trials for this file and store",
            )}{" "}
            · {runs.length}
          </h3>
          {state && runs.length < 2 && (
            <p>
              {t(
                "احفظ تجربتين من شاشة القياس للمقارنة.",
                "Save two trials from Impact to compare.",
              )}
            </p>
          )}
          {runs.length >= 2 && (
            <p>
              {t(
                "تقتصر المقارنة على نفس تاريخ القطع. التجارب ذات القطع المختلف مستبعدة.",
                "Only trials sharing the same cutoff can be compared. Other dates are excluded.",
              )}
            </p>
          )}
          {runs.length >= 2 && a && (
            <div className="btFilters">
              <label>
                {t("التجربة", "Trial")} 1
                <select
                  value={a.id}
                  onChange={(e) => select([e.target.value, b?.id ?? ""])}
                >
                  {runs.map((v) => (
                    <option key={v.id} value={v.id}>
                      {name(v)}
                    </option>
                  ))}
                </select>
              </label>
              {b && (
                <label>
                  {t("التجربة", "Trial")} 2
                  <select
                    value={b.id}
                    onChange={(e) => select([a.id, e.target.value])}
                  >
                    {runs.map((v) => (
                      <option
                        key={v.id}
                        disabled={v === a || v.cut !== a.cut}
                        value={v.id}
                      >
                        {name(v)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}
          {comparison && b && (
            <>
              <div className="btCoverage">
                <strong>
                  {t(
                    "متوسط الفرق المطلق بالوحدات",
                    "Mean absolute difference in units",
                  )}
                </strong>
                <span>
                  {t("الأصناف المشتركة", "Shared items")} {comparison.n} ·{" "}
                  {t("خارج المقارنة", "Excluded")} {comparison.omitted}
                </span>
                <div className="btMeans">
                  {[comparison.left, comparison.right].map((value, i) => (
                    <div key={i}>
                      {t("التجربة", "Trial")} {i + 1}
                      <strong>
                        {fmt(value)} {t("وحدة", "units")}
                      </strong>
                    </div>
                  ))}
                </div>
                <small>
                  {t(
                    "لكل صنف مؤهل في التجربتين وزن واحد. الأقل أقرب إلى المبيعات المرصودة.",
                    "Equal weight per item eligible in both trials. Lower is closer to observed sales.",
                  )}
                </small>
              </div>
            </>
          )}
        </>
      )}
      <div role="status">{notice}</div>
      {undo && (
        <button
          disabled={busy}
          onClick={() => write(undo, t("تم التراجع", "Undone"), true)}
        >
          {t("تراجع", "Undo")}
        </button>
      )}
      {historyPage &&
        runs.map((r) => (
          <article className="btEntry" key={r.id}>
            <strong>{name(r)}</strong>
            <p>
              {r.values.length} {t("مؤهل", "eligible")} · {r.excluded}{" "}
              {t("مستبعد", "excluded")} ·{" "}
              {t("متوسط الفرق المطلق", "Mean absolute difference")}{" "}
              {fmt(
                r.values.length
                  ? r.values.reduce(
                      (sum, [, diff]) => sum + Math.abs(diff),
                      0,
                    ) / r.values.length
                  : null,
              )}
            </p>
            <div className="row">
              <button
                onClick={() => go("/impact?cut=" + r.cut + "&days=" + r.days)}
              >
                {t("فتح", "Open")}
              </button>
              <button
                disabled={busy}
                onClick={(e) => {
                  if (e.detail < 2)
                    write(
                      [{ ...r, id: crypto.randomUUID() }, ...runs],
                      t("نُسخت التجربة", "Trial copied"),
                    );
                }}
              >
                {t("نسخ", "Copy")}
              </button>
              <button
                disabled={busy}
                className="danger"
                onClick={(e) =>
                  e.detail < 2 &&
                  write(
                    runs.filter((x) => x !== r),
                    t("حُذفت التجربة", "Trial deleted"),
                  )
                }
              >
                {t("حذف", "Delete")}
              </button>
            </div>
          </article>
        ))}
    </div>
  );
}
