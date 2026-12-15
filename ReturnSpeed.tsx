import { useMemo, useState } from "react";
import {
  UsersRound,
  ChevronDown,
  ArrowDown,
  Search,
  CalendarDays,
} from "lucide-react";
import type { T } from "./ui";
import { followup, windows, type Visits, type WindowDays } from "./retention";
import "./retention.css";
import { NextBasket } from "./NextBasket";

type Cohort = ReturnType<typeof followup>["cohorts"][number];
type Person = Cohort["people"][number];
const pct = (n: number | null) =>
  n === null ? "—" : Number((100 * n).toFixed(1)) + "%";
export function ReturnSpeed({ data, t }: { data: Visits; t: T }) {
  const [basket, setBasket] = useState(false);
  const [days, pick] = useState<WindowDays>(7),
    [open, expand] = useState("");
  const result = useMemo(() => followup(data, days), [data, days]);
  const { eligible, returned, early, pending, rate, cohorts } = result;
  const dateFormat = new Intl.DateTimeFormat(t("ar-EG-u-nu-latn", "en-GB"), {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const short = (s: string) => dateFormat.format(new Date(s));
  const range = (g: Cohort) =>
    g.from === g.to ? short(g.from) : short(g.from) + " – " + short(g.to);
  return (
    <section className="speed">
      <div className="spTop">
        <h2>
          <UsersRound />
          {t("متى يعود العملاء؟", "Time to repeat purchase")}
        </h2>
        <button
          className="spJump"
          onClick={() => {
            const table = document.getElementById("customerTable");
            table?.focus({ preventScroll: true });
            table?.scrollIntoView({ block: "start" });
          }}
        >
          {t("جدول العملاء", "Customer table")}
          <ArrowDown />
        </button>
      </div>
      <div className="nbTabs">
        <button aria-pressed={!basket} onClick={() => setBasket(false)}>
          {t("سرعة العودة", "Return speed")}
        </button>
        <button aria-pressed={basket} onClick={() => setBasket(true)}>
          {t("أصناف الطلب الثاني", "Second order items")}
        </button>
      </div>
      <div className="spIntro">
        {basket ? (
          t(
            "نقارن أول طلبين مدفوعين للعميل داخل الفترة، ونستبعد الوحدات المرتجعة. هذا تحليل لطلبين مختلفين.",
            "Compare the first two paid orders in this period, excluding returned units. These are separate orders, not one basket.",
          )
        ) : (
          <>
            {t(
              "نبدأ بأول طلب مدفوع داخل الفترة ونعدّ العودة بطلب مدفوع آخر حتى آخر يوم في المهلة.",
              "From the first paid order in this period, count a different paid order up to and including the last day of follow-up.",
            )}
          </>
        )}
      </div>
      <div
        className="spPicker"
        role="group"
        aria-label={t("مدة المتابعة", "Follow-up window")}
      >
        {windows.map((d) => (
          <button
            key={d}
            data-window={d}
            aria-pressed={days === d}
            onClick={() => pick(d)}
          >
            {d} {t(d === 7 ? "أيام" : "يومًا", "days")}
          </button>
        ))}
      </div>
      {basket ? (
        <NextBasket people={result.people} t={t} days={days} />
      ) : (
        <>
          <div className="spSummary" aria-live="polite">
            <div className="spRate">
              <span>
                {t("نسبة العودة خلال", "Returned within")} {days}{" "}
                {t(days === 7 ? "أيام" : "يومًا", "days")}
              </span>
              <strong dir="ltr" data-testid="rate">
                {pct(rate)}
              </strong>
              <span>
                {eligible ? (
                  <>
                    {t("عاد", "Returned")} <bdi>{returned}</bdi>{" "}
                    {t("من أصل", "of")} {eligible}
                  </>
                ) : (
                  t("لم تكتمل مهلة أي عميل", "No complete follow-up yet")
                )}
              </span>
            </div>
            <div>
              <span>{t("اكتملت المتابعة", "Complete follow-up")}</span>
              <strong data-testid="eligible">{eligible}</strong>
              <small>
                {t("لم يعودوا خلال المهلة", "No return in time")} ·{" "}
                {eligible - returned}
              </small>
            </div>
            <div>
              <span>{t("لم تكتمل بعد", "Still in follow-up")}</span>
              <strong data-testid="pending">{pending}</strong>
              <small>
                {t("عادوا قبل اكتمالها", "Already back")} · {early}
              </small>
            </div>
          </div>
          <p className="spNote">
            {t(
              "تشمل النسبة من اكتملت مهلتهم بحلول",
              "Only follow-ups completed by",
            )}{" "}
            <bdi>{data.end}</bdi>
            {t(".", " count toward the rate.")}{" "}
            {eligible === 0 && pending > 0 && (
              <strong className="spSuggest">
                {t(
                  " وسّع الفترة أو اختر مهلة أقصر.",
                  " Select a longer period or a shorter window.",
                )}
              </strong>
            )}
          </p>
          <div className="spSection">
            <h3>{t("حسب أسبوع الطلب الأول", "First order by week")}</h3>
            <span>
              <CalendarDays />
              {t("بداية الأسبوع الاثنين", "Weeks start Monday")}
            </span>
          </div>
          {!cohorts.length ? (
            <p>
              {t(
                "لا طلبات مدفوعة في هذا الاختيار.",
                "No paid orders in this selection.",
              )}
            </p>
          ) : (
            <>
              <div className="spRow spLegend" aria-hidden="true">
                {[
                  t("الأسبوع", "Week"),
                  t("العائدون من المؤهلين", "Returned / eligible"),
                  t("نسبة العودة", "Return rate"),
                  t("متابعة جارية", "Pending"),
                ].map((label) => (
                  <span key={label}>{label}</span>
                ))}
              </div>
              {cohorts.map((g) => (
                <div className="spGroup" key={g.date}>
                  <button
                    className="spRow spWeek"
                    aria-expanded={open === g.date}
                    aria-controls={"audit" + g.date}
                    aria-label={[
                      range(g),
                      g.eligible
                        ? t("عاد من المؤهلين", "Returned / eligible") +
                          " " +
                          g.returned +
                          " / " +
                          g.eligible +
                          " · " +
                          pct(g.rate)
                        : t("لا مؤهلين", "No eligible customers"),
                      t("متابعة جارية", "Pending") + " " + g.pending,
                      t("كشف الطلبات", "Order breakdown"),
                    ].join(" · ")}
                    onClick={() => expand(open === g.date ? "" : g.date)}
                  >
                    <strong>{range(g)}</strong>
                    <span
                      className="spCount"
                      aria-label={
                        t("العائدون من المؤهلين", "Returned / eligible") +
                        " " +
                        g.returned +
                        " / " +
                        g.eligible
                      }
                    >
                      <span className="spMobile">
                        {t("عاد من المؤهلين", "Returned")}
                      </span>
                      <bdi dir="ltr">
                        {g.eligible ? g.returned + " / " + g.eligible : "—"}
                      </bdi>
                    </span>
                    <span className="spBar">
                      <span
                        aria-hidden="true"
                        className={
                          g.rate === null ? "spTrack waiting" : "spTrack"
                        }
                      >
                        <i style={{ width: (g.rate ?? 0) * 100 + "%" }} />
                      </span>
                      <bdi dir="ltr">
                        {g.rate === null
                          ? t("لم تكتمل", "Not yet due")
                          : pct(g.rate)}
                      </bdi>
                    </span>
                    <span
                      className="spPending"
                      aria-label={
                        t("متابعة جارية", "Pending") + " " + g.pending
                      }
                    >
                      <span className="spMobile">
                        {t("متابعة جارية", "Pending")}
                      </span>
                      {g.pending}
                    </span>
                    <ChevronDown />
                  </button>
                  <div id={"audit" + g.date} hidden={open !== g.date}>
                    {open === g.date && <WeekAudit key={days} {...{ g, t }} />}
                  </div>
                </div>
              ))}
            </>
          )}
          <div className="spPolicy">
            {t(
              "يُحسب الطلب مرة واحدة مهما تعددت بنوده. الطلب المدفوع يُحسب حتى لو أُعيدت كل وحداته، ويُستبعد الملغى. طلبان مختلفان في اليوم نفسه يعنيان عودة بعد صفر يوم. عند تساوي التاريخ نرتّب برقم الطلب.",
              "Each paid order counts once, even after a full return. Cancelled orders are excluded. Two orders on one day count as a zero-day return. Order IDs break date ties.",
            )}
          </div>
        </>
      )}
    </section>
  );
}
function WeekAudit({ g, t }: { g: Cohort; t: T }) {
  const [status, filter] = useState("all"),
    [text, search] = useState(""),
    [page, turn] = useState(0);
  const q = text.trim().toLowerCase();
  const visible = g.people.filter(
    (p) =>
      (status === "all" ||
        status === (!p.complete ? "pending" : p.repeated ? "back" : "miss")) &&
      (!q ||
        [p.alias, p.first.id, p.next?.id].some((v) =>
          v?.toLowerCase().includes(q),
        )),
  );
  const size = 10;
  function visit(v: Person["first"] | null, label: string) {
    return (
      <div>
        <small>{label}</small>
        {v ? (
          <>
            <bdi>{v.id}</bdi>
            <bdi>{v.date}</bdi>
            <small>
              {t("بنود", "Lines")} {v.lines}
              {v.returned > 0 &&
                " · " +
                  (v.units === v.returned
                    ? t("مرتجع كامل", "Fully returned")
                    : t("مرتجع جزئي", "Partial return"))}
            </small>
          </>
        ) : (
          <span>—</span>
        )}
      </div>
    );
  }
  return (
    <div className="spAudit">
      <div className="spTools">
        <label>
          <Search />
          <input
            type="search"
            aria-label={t(
              "بحث بالاسم المستعار أو رقم أحد الطلبين",
              "Search alias or first two orders",
            )}
            placeholder={t("الاسم المستعار أو الطلب", "Alias or order ID")}
            value={text}
            onChange={(e) => {
              search(e.target.value);
              turn(0);
            }}
          />
        </label>
        <select
          aria-label={t("حالة المتابعة", "Follow-up status")}
          value={status}
          onChange={(e) => {
            filter(e.target.value);
            turn(0);
          }}
        >
          <option value="all">
            {t("جميع العملاء", "All customers")} ({g.people.length})
          </option>
          <option value="back">
            {t("عاد خلال المهلة", "Returned in time")} ({g.returned})
          </option>
          <option value="miss">
            {t("لم يعد خلال المهلة", "No return in time")} (
            {g.eligible - g.returned})
          </option>
          <option value="pending">
            {t("متابعة جارية", "Pending")} ({g.pending})
          </option>
        </select>
        <span aria-live="polite">
          {t("النتائج", "Results")} · {visible.length}
        </span>
      </div>
      <small>
        {t(
          "الأسماء المستعارة لهذا الاختيار فقط. البحث في أول طلبين، ولا يغير النسبة.",
          "Aliases are local to this selection. Search checks the first two orders and does not change the rate.",
        )}
      </small>
      {visible.slice(page * size, page * size + size).map((p) => (
        <div className="spPerson" key={p.alias}>
          <strong>
            <bdi>{p.alias}</bdi>
          </strong>
          {visit(p.first, t("أول طلب", "First order"))}
          {visit(p.next, t("الطلب التالي", "Next order"))}
          <div>
            <small>{t("نهاية المهلة", "Window ends")}</small>
            <bdi>{p.due}</bdi>
            {p.gap !== null && (
              <span>
                {t("الفارق بالأيام", "Days apart")} · {p.gap}
              </span>
            )}
          </div>
          <span
            className={
              "spState " + (!p.complete ? "spWait" : p.repeated ? "spWon" : "")
            }
          >
            {!p.complete
              ? p.repeated
                ? t("عاد · المتابعة جارية", "Returned · still pending")
                : t("متابعة جارية", "Pending")
              : p.repeated
                ? t("عاد خلال المهلة", "Returned in time")
                : p.next
                  ? t("عاد بعد المهلة", "Returned late")
                  : t("لم يعد خلال المهلة", "No return in time")}
          </span>
        </div>
      ))}
      {!visible.length && (
        <p className="spNone">
          {t("لا نتائج لهذا البحث.", "No matches.")}{" "}
          <button
            onClick={() => {
              search("");
              filter("all");
              turn(0);
            }}
          >
            {t("مسح البحث", "Clear filters")}
          </button>
        </p>
      )}
      {visible.length > size && (
        <div className="spPages">
          <button disabled={!page} onClick={() => turn(page - 1)}>
            {t("السابق", "Previous")}
          </button>
          <bdi dir="ltr">
            {page + 1} / {Math.ceil(visible.length / size)}
          </bdi>
          <button
            disabled={(page + 1) * size >= visible.length}
            onClick={() => turn(page + 1)}
          >
            {t("التالي", "Next")}
          </button>
        </div>
      )}
    </div>
  );
}
