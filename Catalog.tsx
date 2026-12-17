import { useId, useRef, useState } from "react";
import type { Line } from "./domain";
import type { T } from "./ui";
import { Boxes, ChartColumn, Warehouse } from "lucide-react";
const titles: Record<string, [string, string]> = {
  Studio: ["سماعة رأس ستوديو", "Studio headphones"],
  Orbit: ["مكبّر أوربت", "Orbit speaker"],
  Flow: ["موزّع فلو", "Flow hub"],
  Pulse: ["شاحن بالس", "Pulse charger"],
  Breeze: ["مروحة بريز", "Breeze fan"],
  Dot: ["محوّل دوت", "Dot adapter"],
  Wave: ["سماعة ويف", "Wave headphones"],
  Lift: ["حامل ليفت", "Lift stand"],
  Beam: ["مصباح بيم", "Beam lamp"],
  Audio: ["صوتيات", "Audio"],
  Workspace: ["مكتبيات", "Workspace"],
  Power: ["طاقة", "Power"],
  Cooling: ["تبريد", "Cooling"],
  Lighting: ["إضاءة", "Lighting"],
  Blue: ["أزرق", "Blue"],
  Black: ["أسود", "Black"],
  Graphite: ["جرافيت", "Graphite"],
  Silver: ["فضي", "Silver"],
  White: ["أبيض", "White"],
};
export const local = (s: string | undefined, t: T) =>
  s && Object.hasOwn(titles, s) ? t(...titles[s]) : s || "—";
export type Stock = {
  k: string;
  l: Line;
  qty: number;
  demand: number;
  ref: string;
  incoming: number;
  pending: number;
  arrivals: { day: number; qty: number }[];
  sales: number;
  cost: number | null;
};
export function Drawing({ l }: { l: Line }) {
  const id = useId(),
    blue = l.variant === "Blue" || l.variant === "30W",
    light = ["White", "Silver"].includes(l.variant ?? "");
  const fill = "url(#" + id + ")",
    edge = light ? "#76899e" : blue ? "#003890" : "#132337";
  const body = (
    <rect
      x="55"
      y="21"
      width="73"
      height="83"
      rx="17"
      fill={fill}
      stroke={edge}
    />
  );
  return (
    <svg className="drawing" viewBox="0 0 180 124" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="1" y2=".6">
          <stop stopColor={light ? "#fff" : blue ? "#60adff" : "#71859e"} />
          <stop
            offset=".48"
            stopColor={light ? "#e9eef4" : blue ? "#086be5" : "#324661"}
          />
          <stop offset="1" stopColor={edge} />
        </linearGradient>
      </defs>
      <ellipse cx="91" cy="110" rx="51" ry="5" fill="#183452" opacity=".12" />
      {l.name === "Studio" || l.name === "Wave" ? (
        <g transform={l.name === "Wave" ? "rotate(14 90 61)" : ""}>
          <path
            d="M44 78V62a46 46 0 0192 0v16"
            fill="none"
            stroke={edge}
            strokeWidth="12"
          />
          <path
            d="M44 65a46 46 0 0192 0"
            fill="none"
            stroke={fill}
            strokeWidth="13"
            strokeLinecap="round"
          />
          {[1, -1].map((n) => (
            <g
              key={n}
              transform={
                n === 1
                  ? "rotate(-13 53 82)"
                  : "translate(180) scale(-1 1) rotate(-13 53 82)"
              }
            >
              <rect x="48" y="55" width="21" height="52" rx="9" fill={edge} />
              <rect x="32" y="60" width="24" height="42" rx="10" fill={fill} />
              <path d="M37 74v14" stroke="white" opacity=".6" strokeWidth="2" />
            </g>
          ))}
        </g>
      ) : l.name === "Orbit" ? (
        <>
          {body}
          <circle cx="91" cy="69" r="25" fill="#0b1d31" />
          <circle cx="91" cy="69" r="18" stroke="#94a5bb" fill={fill} />
          <circle cx="91" cy="69" r="9" fill="#132337" />
          <rect x="76" y="31" width="30" height="4" rx="2" fill={edge} />
        </>
      ) : l.name === "Flow" ? (
        <g transform="rotate(-20 90 65)">
          <path
            d="M130 63q42 5 10-29"
            fill="none"
            stroke={edge}
            strokeWidth="5"
          />
          <rect x="25" y="46" width="117" height="44" rx="9" fill={fill} />
          {[39, 69, 99].map((x) => (
            <rect
              key={x}
              x={x}
              y="71"
              width="22"
              height="8"
              rx="2"
              fill="#101f32"
              stroke="#c3d6ec"
            />
          ))}
        </g>
      ) : l.name === "Lift" ? (
        <>
          <path
            d="M66 39l37 59H48"
            stroke={edge}
            strokeWidth="12"
            fill="none"
            strokeLinejoin="round"
          />
          <rect
            x="38"
            y="34"
            width="111"
            height="16"
            rx="6"
            transform="rotate(22 93 42)"
            fill={fill}
          />
        </>
      ) : l.name === "Beam" || l.name === "Breeze" ? (
        <>
          <path d="M90 44v57" stroke={edge} strokeWidth="8" />
          <ellipse cx="90" cy="102" rx="35" ry="7" fill={fill} />
          {l.name === "Beam" ? (
            <path d="M42 58L65 16h50l23 42z" fill={fill} />
          ) : (
            <>
              <circle cx="90" cy="50" r="39" fill={fill} />
              {[0, 90, 180, 270].map((n) => (
                <path
                  key={n}
                  transform={"rotate(" + n + " 90 50)"}
                  d="M89 51Q53 20 89 19Q107 22 89 51"
                  fill="#e1eaf4"
                />
              ))}
              <circle cx="90" cy="50" r="7" fill={edge} />
            </>
          )}
        </>
      ) : l.name === "Pulse" || l.name === "Dot" ? (
        <g transform="rotate(-15 90 61) scale(.86) translate(12 13)">
          <path d="M73 25V4m30 21V4" stroke="#7c93ab" strokeWidth="7" />
          {body}
          <rect
            x="76"
            y="69"
            width="30"
            height="10"
            rx="5"
            fill="#07192a"
            stroke="#acc4dc"
          />
        </g>
      ) : (
        <Boxes x="57" y="28" width={66} height={66} stroke="#005bc4" />
      )}
    </svg>
  );
}
export function Catalog({
  stocks,
  t,
  go,
  fmt,
  currency,
  demo,
}: {
  demo: boolean;
  stocks: Stock[];
  t: T;
  go: (s: string) => void;
  fmt: (n: number) => string;
  currency: string;
}) {
  const text = (s: string | undefined) => (demo ? local(s, t) : s || "—");
  const [query, search] = useState(""),
    [vendor, choose] = useState(""),
    [category, filter] = useState(""),
    [limit, more] = useState(24);
  const searchBox = useRef<HTMLInputElement>(null);
  const selected = stocks.filter(
    ({ l, k }) =>
      (!category || l.category === category) &&
      (!vendor || l.supplier === vendor) &&
      [k, l.name, text(l.name), text(l.variant)]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="row catalogFilters">
        <input
          type="search"
          ref={searchBox}
          value={query}
          placeholder={t("اسم المنتج أو رمزه", "Product name or SKU")}
          aria-label={t("بحث", "Search")}
          onChange={(e) => search(e.target.value)}
        />
        <select
          value={category}
          aria-label={t("الفئة", "Category")}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">{t("كل الفئات", "All categories")}</option>
          {[...new Set(stocks.map((s) => s.l.category))]
            .filter(Boolean)
            .map((v) => (
              <option key={v} value={v}>
                {text(v)}
              </option>
            ))}
        </select>
        <select
          value={vendor}
          aria-label={t("المورد", "Supplier")}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">{t("كل الموردين", "All suppliers")}</option>
          {[...new Set(stocks.map((s) => s.l.supplier))]
            .filter(Boolean)
            .map((v) => (
              <option key={v}>{v}</option>
            ))}
        </select>
        <small
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className={category || vendor || query ? "catalogMatch" : undefined}
        >
          {t("النتائج", "Results")}{" "}
          <bdi dir="ltr">
            {selected.length} / {stocks.length}
          </bdi>
        </small>
        {(category || vendor || query) && (
          <button
            onClick={() => {
              searchBox.current?.focus();
              search("");
              filter("");
              choose("");
            }}
          >
            {t("مسح المرشحات", "Clear filters")}
          </button>
        )}
      </div>
      {!selected.length && (
        <p className="supplyEmpty">
          <Boxes aria-hidden="true" />
          {t("لا توجد منتجات مطابقة", "No matching products")}
        </p>
      )}
      <div className="catalog">
        {selected.slice(0, limit).map(({ k, l, ref, sales, qty, incoming }) => (
          <article key={k}>
            <button className="art" onClick={() => go("/products/" + ref)}>
              <Drawing l={demo ? l : { ...l, name: undefined }} />
              <bdi>{k}</bdi>
            </button>
            <div className="caption">
              <small>
                {text(l.category)} · {text(l.variant)}
              </small>
              <h2>{l.name ? text(l.name) : k}</h2>
              <small>
                {l.supplier || t("مورد غير محدد", "Supplier not set")}
              </small>
              <div className="row between">
                <div>
                  <small>{t("صافي المبيعات", "Net sales")}</small>
                  <br />
                  <bdi>
                    {fmt(sales)} {currency}
                  </bdi>
                </div>
                <b className={!l.onHand ? "bad" : qty ? "low" : "good"}>
                  {!l.onHand
                    ? t("نفد", "Out")
                    : t("متاح ", "On hand ") + l.onHand}
                  {incoming ? " · " + t("قادم ", "Inbound ") + incoming : ""}
                </b>
              </div>
              <div className="row">
                <button onClick={() => go("/reports/" + ref)}>
                  <ChartColumn />
                  {t("تقرير", "Report")}
                </button>
                <button onClick={() => go("/stock/" + ref)}>
                  <Warehouse />
                  {t("المخزون", "Stock")}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {limit < selected.length && (
        <button onClick={() => more(limit + 24)}>
          {t("عرض المزيد", "Show more")}
        </button>
      )}
    </>
  );
}
