import { CloudReports } from "./CloudReports";
import { deferredView } from "./deferredView";
import { visits } from "./retention";
import { useBook } from "./useBook";
import { balance, costSource } from "./stockBalance";

import {
  DateRange,
  initial,
  days,
  clearSettings,
} from "./features";
import { Bell } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Boxes,
  Warehouse,
  Users,
  ChartNoAxesCombined,
  Files,
  Upload,
  Download,
  Store,
  CalendarDays,
  ArrowUpRight,
  ArrowDownRight,
  ArrowLeft,
  Languages,
  SlidersHorizontal,
  ChevronRight,
  ChevronLeft,
    Printer,
  Compass,
  Minus,
} from "lucide-react";
import "@fontsource-variable/noto-sans-arabic";
import "./style.css";
import "./supply.css";
import "./basket.css";
import { summary, group, shift, csv, reorder, type Line } from "./domain";
import { storage, read, sample, takeSource, type Source, type Batch } from "./store";
import { Grid, Chart } from "./ui";
import { kpiChange } from "./kpi";
import { CostFocus, cuts } from "./CostRanking";
import { ProductLabel, ProductNames, productTitle } from "./productNames";
import "./navigation.css";
import "./reportRows.css";

import { Importer, ImportDetails } from "./Importer";
const Alerts = deferredView(() => import("./ReportTools").then(m => m.Alerts));
const Views = deferredView(() => import("./ReportTools").then(m => m.Views));
const CustomerReturns = deferredView(() => import("./ReturnsInsights").then(m => m.ReturnsInsights));
const SlowStock = deferredView(() => import("./SlowStockView").then(m => m.SlowStock));
const UnitSimulation = deferredView(() => import("./UnitSimulation").then(m => m.UnitSimulation));
const Historical = deferredView(() => import("./HistoricalView").then(m => m.default));
const ReturnSpeed = deferredView(() => import("./ReturnSpeed").then(m => m.ReturnSpeed));
const Catalog = deferredView(() => import("./Catalog").then(m => m.Catalog));
const BasketAnalysis = deferredView(() => import("./BasketAnalysis").then(m => m.BasketAnalysis));
const Priorities = deferredView(() => import("./PriorityBoard").then(m => m.Priorities));
const StockCount = deferredView(() => import("./StockCount").then(m => m.StockCount));
const SupplierReturns = deferredView(() => import("./SupplierReturns").then(m => m.SupplierReturns));
const purchasing = () => import("./Purchasing");
const Draft = deferredView(() => purchasing().then(m => m.Draft));
const Orders = deferredView(() => purchasing().then(m => m.Orders));
const Timeline = deferredView(() => purchasing().then(m => m.Timeline));
const views = new Map<string, {prepare(): void}>([
  ["returns-insights", CustomerReturns], ["reports", Views], ["alerts", Alerts],
  // These next steps are directly accessible from their parent pages.
  ["slow-stock", SlowStock], ["products", Catalog], ["stock", Draft],
  ["import", ImportDetails], ["customers", ReturnSpeed], ["catalog", Catalog],
  ["pairs", BasketAnalysis], ["priorities", Priorities], ["count", StockCount],
  ["returns", SupplierReturns], ["draft", Draft], ["orders", Orders],
  ["timeline", Timeline], ["impact", Historical], ["coverage", Historical],
]);
const pages = new Set([
  "overview", "products", "stock", "customers", "insights", "alerts", "reports",
  "import", "catalog", "pairs", "priorities", "slow-stock", "orders", "timeline",
  "coverage", "impact", "count", "returns", "draft", "returns-insights",
]);
const path = () => location.pathname.split("/").filter(Boolean);
const get = (k: string) => {
  try {
    return localStorage.getItem("sp1" + k) || "";
  } catch {
    return "";
  }
};
const save = (k: string, v: string) => {
  try {
    localStorage.setItem("sp1" + k, v);
    return true;
  } catch {
    return false;
  }
};

const dailyTools = ["stock", "slow-stock", "orders", "count"];
// A column the file never had is unknown, not zero. Pages built on it say so
// instead of showing figures from a default.
const stockPages = [
  "stock", "orders", "timeline", "draft", "count", "returns", "slow-stock",
  "coverage", "impact", "priorities", "pairs",
];
type Need = "onHand" | "orderId" | "customerKey" | "returnedQty";
function missingFor(page: string, absent: (f: string) => boolean): Need | undefined {
  if (stockPages.includes(page) && absent("onHand")) return "onHand";
  if (["pairs", "customers", "priorities"].includes(page) && absent("orderId")) return "orderId";
  if (page === "customers" && absent("customerKey")) return "customerKey";
  if (page === "returns-insights" && absent("returnedQty")) return "returnedQty";
}
const needText: Record<Need, [[string, string], [string, string]]> = {
  onHand: [
    ["ملفك لا يحتوي على رصيد المخزون", "Your file has no stock balance"],
    [
      "هذه الصفحة تحتاج عمود المتاح من كل منتج. لم نفترض أن الرصيد صفر. المبيعات والهوامش متاحة كالمعتاد.",
      "This page needs an on-hand column for each product. We did not assume zero stock. Sales and margins work as usual.",
    ],
  ],
  orderId: [
    ["ملفك لا يحتوي على رقم الطلب", "Your file has no order number"],
    [
      "نحتاج رقم الطلب لمعرفة ما اشتُري معًا ومن عاد للشراء. المبيعات والهوامش متاحة كالمعتاد.",
      "Order numbers show what was bought together and who came back. Sales and margins work as usual.",
    ],
  ],
  customerKey: [
    ["ملفك لا يحتوي على العميل", "Your file has no customer"],
    [
      "نحتاج معرّف العميل لحساب تكرار الشراء. المبيعات والهوامش متاحة كالمعتاد.",
      "Repeat purchases need a customer ID. Sales and margins work as usual.",
    ],
  ],
  returnedQty: [
    ["ملفك لا يحتوي على المرتجعات", "Your file has no returns"],
    [
      "نحتاج الكمية المرتجعة لكل بند لحساب نسبة المرتجع.",
      "Return rates need the returned quantity on each line.",
    ],
  ],
};

function App() {
  const [menu, menuOpen] = useState(false);
  const toggleMenu = useRef<HTMLButtonElement>(null);
  const [tools, toolsOpen] = useState(false);
  useEffect(() => {
    if (!menu) return;
    const outside = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.("nav")) menuOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [menu]);
  const [en, language] = useState(get("lang") === "en");
  const t = (ar: string, eng: string) => (en ? eng : ar);
  const [route, navigate] = useState(path),
    [page = "overview", id] = route;
  useEffect(() => {
    if (page === "products" && id) UnitSimulation.prepare();
    else views.get(page)?.prepare();
  }, [page, id]);
  const [data, load] = useState<Line[]>([]),
    [demo, label] = useState(true),
    [batch, stage] = useState<Batch & { source: Source }>();
  const [busy, wait] = useState(true),
    [error, warn] = useState(""),
    [identity, identify] = useState<Pick<Batch, "refs" | "fingerprint" | "absent">>({
      absent: [],
      refs: new Map(),
      fingerprint: "",
    });
  const [custom, customize] = useState(false);
  const [filters, update] = useState<typeof initial>(
      () => history.state?.sp ?? (["impact","coverage"].includes(page) &&
        new URLSearchParams(location.search).get("market")==="1"
          ? {...initial,store:1}:initial),
    ),
    { threshold, weak, sort } = filters,
    // Views saved before the ranking existed carry no cut.
    cut = Number.isInteger(filters.cut)
      ? Math.min(cuts.most, Math.max(cuts.least, filters.cut))
      : cuts.start;
  const change = (patch: Partial<typeof initial>) => {
    update({ ...filters, ...patch });
  };
  useEffect(() => {
    history.replaceState({ ...history.state, sp: filters }, "");
  }, [filters]);
  const [omit, exclude] = useState<string[]>([]);
  const [source, show] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  // Leaving import discards only the uncommitted preview, including late reads.
  const previewId = useRef(0);
  function syncRoute() {
    const next = path();
    if (next[0] !== "import") {
      previewId.current++;
      stage(undefined);
    }
    navigate(next);
  }
  function go(url: string, replace = false, trialItem?:string, cost?: number) {
    menuOpen(false);
    if (replace) history.replaceState({ sp: filters }, "", url);
    else
      history.pushState(
        {
          sp: filters,
          trialSource: (url.startsWith("/impact")||url.startsWith("/coverage"))?identity.fingerprint:undefined,
                    trialItem,
          cost,
          fromProducts: page === "products" && !id && url.startsWith("/products/")
            ? JSON.stringify(filters) : undefined,
          ...(url.startsWith("/draft")
            ? { selection: selected.map((s) => s.ref) }
            : {}),
        },
        "",
        url,
      );
    show(false);
    syncRoute();
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    document.documentElement.dir = en ? "ltr" : "rtl";
    document.documentElement.lang = en ? "en" : "ar";
    save("lang", en ? "en" : "ar");
  }, [en]);
  useEffect(() => {
    const back = () => {
      syncRoute();
      update(history.state?.sp ?? initial);
    };
    window.addEventListener("popstate", back);
    start();
    return () => window.removeEventListener("popstate", back);
  }, []);
  useEffect(() => {
    exclude([]);
  }, [filters.store, filters.period, filters.until, filters.day, data]);
  useEffect(() => {
    if (source) dialog.current?.showModal();
  }, [source]);
  async function start() {
    wait(true);
    warn("");
    try {
      const result = await takeSource();
      if (!result) throw Error();
      if (result.storageError) warn("storage");
      const b = result.batch;
      if (!b) {
        go("/import", true);
        return;
      }
      if (b.errors.length) throw Error();
      identify({ refs: b.refs, fingerprint: b.fingerprint, absent: b.absent });
      load(b.lines);
      label(result.demo ?? true);
    } catch {
      warn("load");
      go("/import", true);
    } finally {
      wait(false);
    }
  }
  async function preview(p: Promise<Source>) {
    wait(true);
    warn("");
    try {
      const ticket = ++previewId.current;
      const source = await p;
      const b = await read(source);
      if (ticket === previewId.current) stage({ ...b, source });
    } catch {
      stage(undefined);
      warn("load");
    } finally {
      wait(false);
    }
  }
  async function commit(b?: typeof batch) {
    wait(true);
    warn("");
    try {
      await storage(b && !b.source.demo ? b.source : null, !b);
    } catch {
      warn("storage");
      if (!b) {
        wait(false);
        return;
      }
    }
    save("empty", b ? "" : "yes");
    if (!b) clearSettings();
    identify({ refs: b?.refs ?? new Map(), fingerprint: b?.fingerprint ?? "", absent: b?.absent ?? [] });
    load(b?.lines ?? []);
    label(!!b?.source.demo);
    stage(undefined);
    update(initial);
    go(b ? "/overview" : "/import");
    wait(false);
  }
  const nav = [
    ["overview", t("نظرة عامة", "Overview"), LayoutDashboard],
    ["products", t("المنتجات", "Products"), Boxes],
        ["stock", t("المخزون", "Inventory"), Warehouse],
    ["import", t("استيراد", "Import"), Upload],
    ["reports", t("التقارير", "Reports"), Files],
    ["insights", t("التحليل", "Insights"), ChartNoAxesCombined],
    ["customers", t("العملاء", "Customers"), Users],
    ["alerts", t("التنبيهات", "Alerts"), Bell],
  ] as const;
  const stores = useMemo(() => [...new Set(data.map((l) => l.store))].sort().reverse(), [data]);
  const store = stores[filters.store] ?? stores[0];
  const scope = identity.fingerprint + "-" + stores.indexOf(store);

  const slow = page === "slow-stock";
  const returnReport = page === "returns-insights";
  const historical=page==="coverage"||page==="impact";
  const needsMarket=historical && (!demo || new URLSearchParams(location.search).get("market")==="local") &&
    history.state?.trialSource!==identity.fingerprint;
  const supply = [
    "stock",
    "orders",
    "timeline",
    "draft",
    "count",
    "returns",
  ].includes(page);
  const active = returnReport ? "reports" :
    page === "pairs" || page === "priorities"
      ? "insights"
      : supply || historical || slow
        ? "stock"
        : page === "catalog"
          ? "products"
          : page;
  const all = useMemo(() => data.filter(l => l.store === store), [data, store]);
  const names = useMemo(() => {
    const m = new Map<string, Line>();
    for (const l of all) if (!m.has(l.sku)) m.set(l.sku, l);
    return m;
  }, [all]);
  const title = (k: string) => {
    const l = names.get(k);
    return l ? productTitle(l, t, demo) : k;
  };
  const absent = (field: string) => identity.absent.includes(field);
  const storeName = absent("store") ? t("متجري", "My store") : store;
  const currency = all[0]?.currency ?? "SAR";
  const { first, last } = useMemo(() => {
    let first = all[0]?.date ?? "2026-01-01", last = first;
    for (const l of all) {
      if (l.date < first) first = l.date;
      if (l.date > last) last = l.date;
    }
    return { first, last };
  }, [all]);
  const end =
    filters.until >= first && filters.until <= last ? filters.until : last;
  const period = Math.max(1, Math.min(filters.period, days(first, end), 366));
  const day =
    filters.day >= shift(end, 1 - period) && filters.day <= end
      ? filters.day
      : "";
  const comparable =
    (day ? shift(day, -period) : shift(end, 1 - 2 * period)) >= first;
  const apply = (a: string, b: string) => {
    change({ until: b, period: days(a, b), day: "" });
    customize(false);
  };
  const dates = Array.from({ length: period }, (_, i) =>
      shift(end, i - period + 1),
    ),
    prior = dates.map((d) => shift(d, -period));
  const paid = slow || returnReport ? [] : all.filter((l) => l.status === "paid");
  const byDate = group(paid, "date");
  const series = (ds: string[]) =>
    ds.map((d) => summary(byDate.get(d) ?? []).sales);
  const select = (ds: string[]) => ds.flatMap((d) => byDate.get(d) ?? []);
  const lines = select(day ? [day] : dates),
    before = select(day ? [shift(day, -period)] : prior);
  const customerData =
    page === "customers"
      ? visits(lines, store, day || dates[0], day || end)
      : null;
  const total = summary(lines),
    old = summary(before);
  const locale = en ? "en-GB" : "ar-SA-u-ca-gregory-nu-latn";
  const formats = useMemo(() => ({
    decimal: new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }),
    change: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }),
    money: new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    date: new Intl.DateTimeFormat(locale, {
      day: "numeric", month: "short", timeZone: "UTC",
    }),
  }), [locale]);
  const num = (n: number, d = 2) =>
    (d === 1 ? formats.change : formats.decimal)
      .format(n)
      // Arabic formatting puts a mark before the minus sign that pushes it to
      // the wrong side of the number inside left-to-right figures.
      .replace(/[\u061c\u200e\u200f]/g, "");
  const fmt = (n: number | null) =>
    n === null ? t("غير مكتمل", "Incomplete") : num(n / 100);
  const pct = (n: number | null) => (n === null ? "—" : num(n) + "%");
  const short = (d: string) => formats.date.format(new Date(d));
  const spanLabel = (ds: string[]) =>
    ds.length === 1 ? short(ds[0]) : short(ds[0]) + " – " + short(ds[ds.length - 1]);
  const product = t("المنتج", "Product"),
    sales = t("صافي المبيعات", "Net sales"),
    profit = t("مجمل الربح", "Gross profit"),
    margin = t("هامش الربح", "Margin"),
    costs = t("التكلفة", "Cost"),
    units = t("صافي الوحدات", "Net units"),
    order = t("الطلبات", "Orders"),
    returns = t("المرتجع", "Returns"),
    discount = t("الخصم", "Discount"),
    missing = t("تكلفة ناقصة", "Missing cost");
  const products = group(lines, "sku"),
    unique = useMemo(() => slow || returnReport ? [] : [...new Set(all.map((l) => l.sku))], [all, slow, returnReport]);
  const token = (k: string) => identity.refs.get(JSON.stringify([store, k]));
  const sku = unique.find((k) => token(k) === id);
  const detail = page === "products" && !!id;
  const items = (detail ? products.get(sku ?? "") : lines) ?? [];
  const filtered = weak || page === "insights";
  const list = historical ? [] : Array.from(products, ([k, v]) => ({ k, ...summary(v) }))
    .filter((p) => page !== "reports" || !id || p.k === sku)
    .filter((p) => !filtered || (p.margin !== null && p.margin < threshold))
    .sort((a, b) =>
      sort === "margin" && !filtered
        ? (a.margin ?? Infinity) - (b.margin ?? Infinity)
        : b.sales - a.sales,
    );
  const money = (v: number | null) => (v === null ? null : v / 100);
  function download(rows: (number | string | null)[][], label?: string) {
    try {
      const url = URL.createObjectURL(
        new Blob([csv(rows)], { type: "text/csv;charset=utf-8" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "storepilot-" + (label || page) + "-" + currency + ".csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      warn("unsafe");
    }
  }
  // Keep the location on the originating history entry, never in the URL.
  const saved = history.state?.grid;
  const restoreGrid = saved?.scope === scope && saved.filters === JSON.stringify(filters)
    ? saved : undefined;
  useLayoutEffect(() => {
    if (!restoreGrid || busy) return;
    const grid = document.querySelector<HTMLElement>(".productTable .scroll");
    const button = grid?.querySelectorAll<HTMLButtonElement>("button.link")[restoreGrid.index];
    if (!grid || !button || button.dataset.ref !== restoreGrid.ref) return;
    grid.scrollTop = restoreGrid.top;
    grid.scrollLeft = (en ? 1 : -1) * restoreGrid.left;
    button.focus({ preventScroll: true });
    // Browser scroll restoration runs after popstate. Align once it finishes.
    const frame = requestAnimationFrame(() => {
      window.scrollTo(0, restoreGrid.y);
      const row = button.getBoundingClientRect();
      const header = grid.querySelector("thead th")!.getBoundingClientRect();
      if (row.top < Math.max(0, header.bottom) ||
          row.bottom > Math.min(innerHeight, grid.getBoundingClientRect().bottom))
        button.scrollIntoView({ block: "center", inline: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [route, busy]);
  const open = (k: string) => (
    <button className="link" data-ref={token(k)} onClick={({ currentTarget }) => {
      const grid = currentTarget.closest<HTMLElement>(".productTable .scroll");
      if (grid) {
        const links = Array.from(grid.querySelectorAll("button.link"));
        history.replaceState({ ...history.state, grid: {
          scope, filters: JSON.stringify(filters), ref: token(k),
          index: links.indexOf(currentTarget), count: links.length,
          top: grid.scrollTop, left: Math.abs(grid.scrollLeft), y: window.scrollY,
        } }, "");
      }
      go("/products/" + token(k));
    }}>
            <ProductLabel sku={k} />
      {en ? <ChevronRight /> : <ChevronLeft />}
    </button>
  );
  const ledger = (detail || source) && (
    <>
      <p>
        {t(
          "صافي المبيعات = (الكمية − المرتجع) × سعر الوحدة − الخصم المتبقي. مجمل الربح = المبيعات الصافية − تكلفة الوحدات الصافية، قبل المصروفات. الهامش = مجمل الربح ÷ المبيعات الصافية الموجبة. تستبعد الطلبات الملغاة.",
          "Net sales = (quantity − returns) × unit price − remaining discount. Gross profit = net sales − net cost before expenses. Margin = gross profit / positive sales. Cancelled orders excluded.",
        )}
      </p>
      <Grid
        label={t("بنود الطلبات", "Order lines")}
        t={t}
        head={[
          "#",
          t("التاريخ", "Date"),
          order,
          product,
          t("الكمية", "Qty"),
          returns,
          t("السعر", "Price"),
          discount,
          t("تكلفة الوحدة", "Unit cost"),
          sales,
          profit,
        ]}
        rows={{
          length: items.length,
          render: (index) => {
            const l = items[index];
            const totals = summary([l]);
            return [
              l.row,
              l.date,
              l.orderId,
              detail ? <ProductLabel sku={l.sku} /> : open(l.sku),
              l.qty,
                            absent("returnedQty") ? "—" : l.returnedQty,
              fmt(l.unitPrice),
              absent("netDiscount") ? "—" : fmt(l.netDiscount),
              fmt(l.unitCost),
              fmt(totals.sales),
              fmt(totals.profit),
            ];
          },
        }}
      />
    </>
  );
  const usesStock = supply || ["pairs", "priorities", "alerts", "catalog"].includes(page);
  const inventory = group(usesStock ? all : [], "sku");
  const po = useBook(scope, {
    store,
    currency,
    zone: all[0]?.timezone,
    item: (ref) => {
      const k = unique.find((k) => token(k) === ref);
      return k ? inventory.get(k)?.[0] : undefined;
    },
  }, usesStock || slow);
  const stocks = !usesStock
    ? []
    : unique
        .map((k) => {
          const rows = inventory.get(k)!,
            base = rows[0],
            ref = token(k)!,
            { added, adjusted, vendorNet, pending, incoming, arrivals } =
              balance(po.book, ref);
          const l = {
            ...base,
            onHand: base.onHand + added + adjusted + vendorNet,
          };
          const s = summary(products.get(k) ?? []),
            d = day ? 1 : period;
          const cost = rows.reduce<Line | undefined>(costSource, undefined)?.unitCost ?? null;
          return {
            k,
            l,
            ref,
            incoming,
            pending,
            arrivals,
            demand: s.units / d,
            qty: Math.max(0, reorder(s.units, d, l) - incoming),
            sales: s.sales,
            cost,
          };
        })
        .sort((a, b) =>
          page === "catalog" ? b.sales - a.sales : b.qty - a.qty,
        );
  const displayed =
    (page === "stock" || page === "draft") && id
      ? stocks.filter((s) => s.k === sku)
      : stocks;
  const chosenRefs = new Set<string>(history.state?.selection ?? []);
  const selected = displayed.filter(
    (s) =>
      s.qty && (page === "draft" ? chosenRefs.has(s.ref) : !omit.includes(s.k)),
  );
  const state = (available: number, q: number) =>
    !available ? (
      <b className="bad">{t("نفد المخزون", "Out of stock")}</b>
    ) : q ? (
      <b className="low">{t("مخزون منخفض", "Low stock")}</b>
    ) : (
      <b className="good">{t("كافٍ", "In stock")}</b>
    );
  const productHead = [
    product,
    sales,
    margin,
    profit,
    units,
    returns,
    discount,
    costs,
  ];
  const report = page === "reports";
  const setDay = (d: string) => change({ day: d });
  const main =
    ["overview", "products", "insights", "reports"].includes(page) && !detail;
  const sampleReset = () => {
    go("/import");
    preview(sample());
  };
  const known = route.length < 3 && pages.has(page);
  const blocked = known && !!data.length ? missingFor(page, absent) : undefined;
  const primary = nav.slice(0, 4), more = nav.slice(4);
  const tab = ([key, label, Icon]: (typeof nav)[number]) => (
    <button
      key={key}
      data-page={key}
      onPointerEnter={() => views.get(key)?.prepare()}
      onFocus={() => views.get(key)?.prepare()}
      aria-current={active === key ? "page" : undefined}
      className={active === key ? "active" : ""}
      onClick={() => go("/" + key)}
    >
      <Icon />
      {label}
    </button>
  );
  return (
    <ProductNames value={title}>
      <header>
        <div className="bar">
          <button className="brand" dir="ltr" onClick={() => go("/overview")}>
            <img alt="" src="/brand/mark.svg" width="33" height="33" />
            StorePilot
          </button>
          <nav
            data-open={menu}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                menuOpen(false);
                toggleMenu.current?.focus();
              }
            }}
          >
            {primary.map(tab)}
            <button
              className={
                "moreNav " + (more.some(([k]) => k === active) ? "active" : "")
              }
              ref={toggleMenu}
              aria-expanded={menu}
              onClick={() => {
                menuOpen(!menu);
                if (!menu)
                  requestAnimationFrame(() =>
                    document
                      .querySelector<HTMLButtonElement>(".navMore button")
                      ?.focus(),
                  );
              }}
            >
              {menu ? t("إغلاق", "Close") : t("المزيد", "More")}{" "}
              <span aria-hidden="true">{menu ? "−" : "+"}</span>
            </button>
            <div className="navMore">{more.map(tab)}</div>
          </nav>

          <button className="lang" onClick={() => language(!en)}>
            <Languages />
            {t("English", "العربية")}
          </button>
        </div>
      </header>
      <main>
        {page === "reports" && (
          <p className="printScope">
            <bdi>{storeName}</bdi> · {currency} ·{" "}
            <bdi>{day || dates[0] + " – " + end}</bdi>{" "}
            {filtered &&
              t(" · هامش أقل من ", " · Margin below ") + threshold + "%"}
          </p>
        )}
        <div className="row between context">
          <div className="row">
            <h1>
              {!known ? (
                t("الصفحة غير موجودة", "Page not found")
              ) : detail ? (
                <ProductLabel sku={sku} />
              ) : (
                nav.find((v) => v[0] === active)?.[1]
              )}
            </h1>
            {known && !!data.length && (
              <span className="badge">
                {demo
                  ? t("بيانات تجريبية", "Demo data")
                  : t("ملف محلي", "Local file")}
              </span>
            )}
          </div>
          {known && data.length > 0 && page !== "import" && (
            <div className="row controls">
              <label>
                <Store />
                <span className="filterHint">{t("المتجر", "Store")}</span>
                <select
                  aria-label={t("المتجر", "Store")}
                  value={needsMarket?"":filters.store}
                  onChange={(e) => {
                    change({
                      store: +e.target.value,
                      day: "",
                      until: "",
                      period: 30,
                    });
                    customize(false);
                    if (historical) {
                      const q=new URLSearchParams(location.search);
                      q.delete("item");
                      q.set("market",demo?e.target.value:"local");
                      go("/"+page+(id==="history"?"/history":"")+"?"+q);
                    }
                    else if (id || page === "draft") go("/" + active);
                  }}
                >
                  {needsMarket&&<option value="" disabled>{t("اختر المتجر","Choose store")}</option>}
                  {stores.map((k, i) => (
                    <option value={i} key={k}>
                      {demo
                        ? k === "Dubai"
                          ? t("دبي", "Dubai")
                          : t("الرياض", "Riyadh")
                        : absent("store")
                          ? storeName
                          : k}{" "}
                      · {data.find((l) => l.store === k)?.currency}
                    </option>
                  ))}
                </select>
              </label>
              {!historical && !slow && <><label>
                <CalendarDays />
                <span className="filterHint">{t("الفترة", "Period")}</span>
                <select
                  aria-label={t("الفترة", "Period")}
                  value={
                    filters.until
                      ? "custom"
                      : Math.min(filters.period, days(first, last))
                  }
                  onChange={(e) => {
                    if (e.target.value === "custom") {
                      customize(true);
                      return;
                    }
                    customize(false);
                    change({ period: +e.target.value, until: "", day: "" });
                  }}
                >
                  <option value="custom">{t("مخصّصة", "Custom")}</option>
                  {Array.from(
                    new Set([
                      7,
                      14,
                      30,
                      60,
                      90,
                      Math.min(30, days(first, last)),
                    ]),
                  )
                    .filter((n) => n <= days(first, last))
                    .sort((a, b) => a - b)
                    .map((n) => (
                      <option key={n} value={n}>
                        {n} {t(n < 11 ? "أيام" : "يومًا", "days")}
                      </option>
                    ))}
                </select>
              </label>
              <button
                className="dateButton"
                aria-expanded={custom}
                onClick={() => customize(!custom)}
              >
                {short(dates[0])} – {short(end)} {end.slice(0, 4)}
              </button></>}
            </div>
          )}
        </div>
        <CloudReports
          ready={!busy}
          historical={slow||returnReport?"blocked":historical?(needsMarket||id==="history"?"blocked":"cutoff"):undefined}
          scope={{
            demo,
            currency,
            days: day ? 1 : period,
            start: day || dates[0],
            all,
            lines,
            absent: identity.absent,
          }}
          t={t}
          fmt={fmt}
        />
        {known && custom && !slow && !historical && page !== "import" && page !== "count" && (
          <DateRange
            key={scope + end + period}
            {...{ first, last, start: dates[0], end, apply, t }}
          />
        )}
        {!busy && known && id && !sku && !historical && (
          <p role="alert">
            {t(
              "المرجع غير متاح في هذا الملف والمتجر. اختر المنتج مجددًا.",
              "Reference unavailable for this file and store. Select the product again.",
            )}
          </p>
        )}
        {error && (
          <p role="alert">
            {error === "storage"
              ? t(
                  "تعذر الحفظ المحلي. قد تعود بيانات سابقة عند التحديث.",
                  "Storage unavailable. Previous records may return on reload.",
                )
              : error === "unsafe"
                ? t("تم منع تصدير نص غير آمن", "Unsafe export blocked")
                : t(
                    "تعذر فتح الملف. تحقق من UTF-8 والحجم ثم أعد الاختيار.",
                    "Unable to open. Check UTF-8 and file size then retry.",
                  )}{" "}
            <button onClick={() => warn("")}>×</button>
          </p>
        )}
        {busy && !(page === "import" && batch) ? (
          <p role="status">{t("جارٍ التحقق…", "Validating…")}</p>
        ) : !known ? (
          <section className="notFound">
            <Compass aria-hidden="true" />
            <p>
              {t(
                "لا توجد صفحة بهذا العنوان. بياناتك المحلية لم تتغير.",
                "Nothing lives at this address. Your local data is unchanged.",
              )}{" "}
              <bdi dir="ltr">{"/" + route.join("/")}</bdi>
            </p>
            <div className="row">
              <button className="primary" onClick={() => go("/overview")}>
                {t("نظرة عامة", "Overview")}
              </button>
              <button onClick={() => go("/products")}>
                {t("المنتجات", "Products")}
              </button>
            </div>
          </section>
        ) : page === "import" || !data.length ? (
          <Importer
            t={t}
            batch={batch}
            busy={busy}
            preview={preview}
            confirm={() => commit(batch)}
            clear={() => {
              if (
                confirm(
                  t(
                    "حذف الملف والمناظير والتنبيهات وجميع أوامر التوريد والحركات؟",
                    "Delete file, views, alerts, purchase orders and movements?",
                  ),
                )
              )
                commit();
            }}
          />
        ) : blocked ? (
          <section className="needsColumn">
            <h2>{t(...needText[blocked][0])}</h2>
            <p>{t(...needText[blocked][1])}</p>
            <button className="primary" onClick={() => go("/import")}>
              {t("استيراد ملف آخر", "Import another file")}
            </button>
          </section>
        ) : (
          <>
            {day && !slow && !historical && page !== "count" && (
              <button className="chip" onClick={() => setDay("")}>
                {t("اليوم المحدد", "Selected day")} · <bdi>{day}</bdi> ×
              </button>
            )}
            {page === "overview" && (
              <>
                <CostFocus
                  key={scope}
                  {...{ products, currency, threshold, t, pct }}
                  fmt={(n) => formats.money.format(n / 100)}
                  percent={cut}
                  adjust={(cut) => change({ cut })}
                  simulate={(k, cost) =>
                    go("/products/" + token(k), false, undefined, cost)
                  }
                  addCosts={() => go("/import")}
                />
                <div className="metricWindow">
                  <strong>
                    {day ? t("إجمالي اليوم", "Day total") : t("إجمالي الفترة", "Period total")}
                    {day ? " · " + short(day) : <span className="metricDates"> · {spanLabel(dates)}</span>}
                  </strong>
                  <span>
                    {comparable
                      ? t("مقابل ", "vs ") + (day ? short(shift(day, -period)) : spanLabel(prior))
                      : t("الفترة السابقة غير مكتملة", "Prior period incomplete")}
                  </span>
                </div>
                <section className="stats">
                  {(
                    [
                      ["sales", sales],
                      ["cost", costs],
                      ["profit", profit],
                      ["margin", margin],
                    ] as const
                  ).map(([k, title]) => {
                    const v = total[k],
                      b = old[k],
                      delta = comparable ? kpiChange(k, v, b) : null;
                    return (
                      <button key={k} onClick={() => show(true)}>
                        <span>
                          {title}
                          <ArrowUpRight />
                        </span>
                        <strong dir="ltr">
                          {k === "margin" ? pct(v) : fmt(v)}{" "}
                          {k !== "margin" && v !== null && (
                            <small>{currency}</small>
                          )}
                        </strong>
                        <small>
                          {total.missing && k !== "sales" ? (
                            missing
                          ) : delta === null ? (
                            t("لا مقارنة متاحة", "No comparison")
                          ) : (
                            <>
                              <b className={delta.tone}>
                                {delta.direction === "down" ? (
                                  <ArrowDownRight />
                                ) : delta.direction === "up" ? (
                                  <ArrowUpRight />
                                ) : (
                                  <Minus />
                                )}
                                <bdi dir="ltr">
                                  {delta.value > 0 ? "+" : ""}
                                  {num(delta.value, 1)}
                                  {delta.unit === "percent" && "%"}
                                </bdi>
                                {delta.unit === "points" &&
                                  t("نقطة مئوية", "pp")}
                              </b>{" "}
                              {t("عن السابقة", "vs prior")}
                            </>
                          )}
                        </small>
                      </button>
                    );
                  })}
                </section>
                {prior[0] < first && (
                  <p>
                    {t(
                      "الأيام السابقة خارج نطاق الملف غير متاحة للمقارنة.",
                      "Previous days outside the file are unavailable for comparison.",
                    )}
                  </p>
                )}
                <Chart
                  currency={currency}
                  {...{
                    t,
                    dates,
                    prior,
                    day,
                    setDay,
                    fmt,
                    short,
                    apply,
                    first,
                  }}
                  current={series(dates)}
                  previous={series(prior)}
                />
                <button className="basketLink" onClick={() => go("/pairs")}>
                  <Boxes />
                  {t(
                    "تحليل المنتجات التي تُشترى معًا",
                    "Explore products bought together",
                  )}
                  <ArrowUpRight />
                </button>
                <dialog ref={dialog} onClose={() => show(false)}>
                  <div className="row between">
                    <h2>
                      {t("مصدر المؤشرات", "Metric sources")} · {currency}
                    </h2>
                    <button onClick={() => dialog.current?.close()}>
                      {t("إغلاق", "Close")}
                    </button>
                  </div>
                  {source && ledger}
                </dialog>
              </>
            )}

            {(supply || page === "catalog" || page === "alerts") &&
              po.error &&
              page !== "count" && (
                <p role="alert">
                  {t(
                    "لم تُحفظ العملية. راجع السجل وأعد تحميل الصفحة قبل المحاولة.",
                    "Action not saved. Review the ledger and reload before retrying.",
                  )}
                </p>
              )}
            {(page === "catalog" || (page === "products" && !detail)) && (
              <div className="subnav">
                <button
                  aria-pressed={page === "products"}
                  onClick={() => go("/products")}
                >
                  {t("الأداء", "Performance")}
                </button>
                <button
                  aria-pressed={page === "catalog"}
                  onClick={() => go("/catalog")}
                >
                  {t("الكتالوج", "Catalog")}
                </button>
                {page === "catalog" && <button onClick={() => go("/slow-stock")}>{t("المخزون الراكد", "Slow stock")}</button>}
              </div>
            )}
            {page === "catalog" && (
              <Catalog
                key={scope}
                {...{ stocks, t, fmt, currency, demo }}
                hasStock={!absent("onHand")}
                go={(url) => {
                  if (url.includes("reports")) change({ weak: false });
                  go(url);
                }}
              />
            )}
            {(report || returnReport) && (
              <div className="subnav reportNav">
                <button aria-pressed={report} onClick={() => go("/reports")}>{t("أداء المنتجات","Product performance")}</button>
                <button data-testid="open-returns" aria-pressed={returnReport} onClick={() => go("/returns-insights")}>{t("مرتجعات العملاء","Customer returns")}</button>
              </div>
            )}
            {returnReport && (
              <CustomerReturns key={scope + demo} scope={[demo,scope,currency].join(":")}
                start={day || dates[0]} end={day || end} refs={identity.refs}
                {...{store,currency,t,fmt,download,demo,all}} />
            )}
            {report && id && (
              <button className="chip" onClick={() => go("/reports")}>
                {title(sku ?? "—")} ×
              </button>
            )}
            {needsMarket&&<p role="status">{t("اختر المتجر لتأكيد مصدر التجربة على هذا الجهاز.","Choose a store to confirm the local data source.")}</p>}
            {historical && !needsMarket && !!all.length &&
              <Historical key={JSON.stringify([scope,route])} market={demo?String(stores.indexOf(store)):"local"} go={(url)=>go(url,false,url.includes("market=local")?history.state?.trialItem:undefined)} {...{page,id,all,scope,currency,store,first,last,t,token}} />
            }
            {(supply || slow) && (
              <div className="subnav">
                {[
                  ["stock", t("إعادة الطلب", "Reorder")],
                  ["slow-stock", t("المخزون الراكد", "Slow stock")],
                  ["orders", t("أوامر التوريد", "Purchases")],
                  ["timeline", t("التغطية", "Coverage")],
                  ["coverage", t("اختبار التوريد", "Backtest")],
                  ["count", t("الجرد", "Count")],
                  ["returns", t("الإرجاع", "Returns")],
                ]
                  .filter(
                    ([key]) =>
                      tools || dailyTools.includes(key) || key === page,
                  )
                  .map(([key, title]) => (
                  <button
                    key={key}
                    aria-pressed={page === key}
                    onClick={() =>
                      go("/" + key + (key === "count" && sku ? "/" + id : ""))
                    }
                  >
                    {title}
                  </button>
                ))}
                <button
                  className="subMore"
                  aria-expanded={tools}
                  onClick={() => toolsOpen(!tools)}
                >
                  {tools ? t("أدوات أقل", "Fewer tools") : t("أدوات أخرى", "More tools")}
                </button>
              </div>
            )}
            {slow && (po.error ? (
              <section role="alert">
                <p>{t("تعذّر التحقق من الرصيد المحلي.", "Could not verify local balances.")}</p>
                <button onClick={() => location.reload()}>{t("إعادة التحميل", "Reload")}</button>
              </section>
            ) : po.ready ? (
              <SlowStock key={scope + demo} {...{all, store, currency, last, demo, t, fmt, download}}
                book={po.book} refs={identity.refs} scope={[demo, scope, currency].join(":")} />
            ) : <p role="status">{t("جارٍ التحقق من الرصيد…", "Checking balances…")}</p>)}
            {page === "count" &&
              (!id || sku) &&
              (!po.ready && po.error ? (
                <p role="alert">
                  {t(
                    "تعذّر تحميل السجل. أعد فتح الصفحة.",
                    "Ledger unavailable. Reload the page.",
                  )}
                </p>
              ) : po.ready ? (
                <StockCount
                  key={scope + id}
                  {...{
                    stocks,
                    inventory,
                    t,
                    demo,
                    currency,
                    store,
                    download,
                    ...po,
                  }}
                  selected={id}
                  choose={(ref) => go("/count/" + ref)}
                />
              ) : (
                <p role="status">{t("تحميل الأرصدة…", "Loading balances…")}</p>
              ))}
            {page === "returns" &&
              (po.ready ? (
                <SupplierReturns
                  key={scope}
                  {...{
                    stocks,
                    inventory,
                    t,
                    demo,
                    currency,
                    store,
                    download,
                    ...po,
                  }}
                  initial={history.state?.batch}
                  orders={() => go("/orders")}
                />
              ) : (
                !po.error && (
                  <p role="status">
                    {t("تحميل الإيصالات…", "Loading receipts…")}
                  </p>
                )
              ))}
            {page === "orders" && (
              <Orders
                onReturn={(batch) => {
                  go("/returns");
                  history.replaceState({ ...history.state, batch }, "");
                }}
                onCount={(ref) => go("/count/" + ref)}
                key={scope}
                {...{ stocks, t, fmt, currency, download, ...po }}
              />
            )}
            {page === "timeline" && (
              <Timeline key={scope} {...{ stocks, t, demo }} />
            )}
            {page === "draft" && (!po.blocked || po.book.rev > 0) && (
              <Draft
                key={scope + day + period + end}
                demo={demo}
                rows={selected}
                {...{ t, fmt, currency, ...po }}
                finish={() => go("/orders", true)}
              />
            )}

            {active === "insights" && (
              <div className="subnav insightNav">
                <button
                  aria-pressed={page === "insights"}
                  onClick={() => go("/insights")}
                >
                  {t("هوامش الربح", "Margins")}
                </button>
                <button
                  aria-pressed={page === "pairs"}
                  onClick={() => go("/pairs")}
                >
                  {t("تُشترى معًا", "Bought together")}
                </button>
                <button
                  aria-pressed={page === "priorities"}
                  onClick={() => go("/priorities")}
                >
                  {t("أولويات الباقات", "Priorities")}
                </button>
              </div>
            )}
            {page === "priorities" &&
              (po.ready ? (
                <Priorities
                  ordersPage={() => go("/orders")}
                  key={scope}
                  {...{
                    stocks,
                    lines,
                    t,
                    store,
                    currency,
                    demo,
                    download,
                    fmt,
                    ...po,
                  }}
                  fingerprint={identity.fingerprint}
                  start={day || dates[0]}
                  end={day || end}
                />
              ) : (
                <p role="status">
                  {po.error
                    ? t("تعذر فتح السجل", "Ledger unavailable")
                    : t("تحميل…", "Loading…")}
                </p>
              ))}
            {page === "pairs" &&
              (po.error && !po.ready ? (
                <p role="alert">
                  {t(
                    "تعذر قراءة الأرصدة. أعد التحميل.",
                    "Stock unavailable. Reload the page.",
                  )}
                </p>
              ) : po.ready ? (
                <BasketAnalysis
                  purchasing={{
                    book: po.book,
                    dispatch: po.dispatch,
                    blocked: po.blocked,
                    ordersPage: () => go("/orders"),
                    compare: (seed) => {
                      go("/priorities");
                      history.replaceState({ ...history.state, seed }, "");
                    },
                  }}
                  fingerprint={identity.fingerprint}
                  key={scope}
                  {...{ stocks, lines, t, store, currency, demo, download }}
                  start={day || dates[0]}
                  end={day || end}
                />
              ) : (
                <p role="status">{t("جارٍ تحميل الأرصدة…", "Loading stock…")}</p>
              ))}
            {main && (
              <section className={report ? "productTable reportRows" : "productTable reportRows briefRows"}>
                {report && !id && (
                  <Views
                    key={scope}
                    {...{ scope, filters, first, last, restore: update, t }}
                  />
                )}
                {report && (
                  <div className="row tools">
                    <button onClick={() => window.print()}>
                      <Printer />
                      {t("طباعة", "Print")}
                    </button>
                    <button onClick={sampleReset}>
                      {t("إعادة ضبط العينة", "Reset sample")}
                    </button>
                    <button
                      className="primary"
                      disabled={!list.length}
                      onClick={() =>
                        download([
                          ["SKU", ...productHead],
                          ...list.map((p) => [
                            p.k,
                            title(p.k),
                            money(p.sales),
                            p.margin === null ? null : +p.margin.toFixed(2),
                            money(p.profit),
                            p.units,
                            absent("returnedQty") ? null : p.returns,
                            absent("netDiscount") ? null : money(p.discount),
                            money(p.cost),
                          ]),
                        ])
                      }
                    >
                      <Download />
                      CSV
                    </button>
                  </div>
                )}
                <div className="row between">
                  <h2>
                    {page === "insights"
                      ? t(
                          "ما الأعلى مبيعًا بهامش منخفض؟",
                          "Which top sellers have low margins?",
                        )
                      : t("أداء المنتجات", "Product performance")}{" "}
                    <small>{list.length}</small>
                  </h2>
                  <div className="row">
                    {page !== "insights" && (
                      <button
                        className={weak ? "chip" : ""}
                        aria-pressed={weak}
                        onClick={() => change({ weak: !weak })}
                      >
                        <SlidersHorizontal />
                        {t(
                          "أعلى المبيعات بهامش ضعيف",
                          "Top sales with low margins",
                        )}
                      </button>
                    )}
                    {filtered ? (
                      <label>
                        {t("هامش أقل من", "Margin below")}{" "}
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={threshold}
                          onChange={(e) =>
                            change({
                              threshold: Math.min(
                                100,
                                Math.max(0, +e.target.value),
                              ),
                            })
                          }
                        />
                        %
                      </label>
                    ) : (
                      <select
                        aria-label={t("ترتيب", "Sort")}
                        value={sort}
                        onChange={(e) => change({ sort: e.target.value })}
                      >
                        <option value="sales">
                          {t("الأعلى مبيعًا", "Highest sales")}
                        </option>
                        <option value="margin">
                          {t("الأقل هامشًا", "Lowest margin")}
                        </option>
                      </select>
                    )}
                  </div>
                </div>
                {filtered && (
                  <p>
                    {t(
                      "تحليل محلي بقواعد ثابتة. ترتيب تنازلي بصافي المبيعات، مع استبعاد الهوامش غير المعروفة.",
                      "Local rule-based analysis. Sorted by net sales, excluding unknown margins.",
                    )}
                  </p>
                )}
                <Grid
                  label={t("أداء المنتجات", "Product performance")}
                  labelCells
                  initialLimit={restoreGrid?.count}
                  t={t}
                  head={productHead}
                  rows={{length:list.length, render:(index) => {
                    const p=list[index];
                    return [
                    open(p.k),
                    fmt(p.sales),
                    p.margin === null ? (
                      p.missing ? (
                        missing
                      ) : (
                        "—"
                      )
                    ) : (
                      <b
                        dir="ltr"
                        className={p.margin < threshold ? "bad" : "good"}
                      >
                        {p.margin < threshold ? "↓ " : "✓ "}
                        {pct(p.margin)}
                      </b>
                    ),
                    fmt(p.profit),
                    p.units,
                    absent("returnedQty") ? "—" : p.returns,
                    absent("netDiscount") ? "—" : fmt(p.discount),
                    fmt(p.cost),
                  ];}}}
                />
              </section>
            )}
            {detail && (
              <>
                <div className="row between tools">
                  <button onClick={() => history.state?.fromProducts === JSON.stringify(filters)
                    ? history.back() : go("/products")}>
                    {en ? <ArrowLeft /> : <ChevronRight />}
                    {t("المنتجات", "Products")}
                  </button>
                  <button className="primary" onClick={() => go("/stock")}>
                    <Warehouse />
                    {t("قائمة إعادة الطلب", "Reorder list")}
                  </button>
                </div>
                {sku && (
                  <UnitSimulation
                    key={JSON.stringify([
                      scope,
                      id,
                      currency,
                      day,
                      dates[0],
                      end,
                    ])}
                    {...{ items, t, fmt, pct, currency, sku }}
                    startCost={
                      Number.isSafeInteger(history.state?.cost)
                        ? history.state.cost
                        : undefined
                    }
                  />
                )}
                <section>
                  <h2>{t("كشف بنود الطلبات", "Order lines")}</h2>
                  {ledger}
                </section>
              </>
            )}
            {page === "alerts" && (
              <Alerts
                key={scope}
                scope={scope}
                t={t}
                hasStock={!absent("onHand")}
                signals={stocks.map(({ k, l, qty }) => ({
                  k,
                  qty,
                  onHand: l.onHand,
                  ...summary(products.get(k) ?? []),
                }))}
                visit={(k, stock) => {
                  if (stock) exclude(omit.filter((v) => v !== k));
                  go((stock ? "/stock/" : "/products/") + token(k));
                }}
              />
            )}
            {page === "stock" && (
              <section>
                <div className="row between">
                  <h2>{t("قائمة إعادة الطلب", "Reorder list")}</h2>
                  <button
                    className="primary"
                    disabled={!selected.length || po.blocked}
                    onClick={() => go("/draft" + (id ? "/" + id : ""))}
                  >
                    {t("إنشاء أمر توريد", "Create purchase")}
                  </button>
                  <button
                    disabled={!selected.length}
                    onClick={() =>
                      download([
                        ["sku", "onHand", "leadDays", "safety", "reorder", "product"],
                        ...selected.map(({ k, l, qty }) => [
                          k,
                          l.onHand,
                          l.leadDays,
                          l.safety,
                          qty,
                          title(k),
                        ]),
                      ])
                    }
                  >
                    <Download />
                    {t("تصدير المحدد", "Export selected")} CSV (
                    {selected.length})
                  </button>
                </div>
                <details className="method">
                  <summary>
                    {t("كيف يُحسب المقترح؟", "How is this calculated?")}
                  </summary>
                  <p>
                    {t(
                      "المقترح = متوسط صافي الوحدات لكل يوم × مهلة التوريد + الأمان − المتاح − القادم، مقربًا للأعلى بحد أدنى صفر. المتاح يشمل الاستلام والتسويات وصافي إرجاع المورد. القادم يشمل البدائل المنتظرة.",
                      "Reorder = net daily units × lead days + safety − on hand − incoming, rounded up with a zero floor. On hand includes receipts, counts and net supplier returns. Inbound includes pending replacements.",
                    )}
                  </p>
                </details>
                {id && (
                  <button className="chip" onClick={() => go("/stock")}>
                    {t("إظهار كل المنتجات", "All products")} ×
                  </button>
                )}
                <div className="stockGrid">
                  <Grid
                    label={t("قائمة إعادة الطلب", "Reorder list")}
                    t={t}
                    head={[
                      t("اختيار", "Select"),
                      product,
                      t("المقترح", "Reorder"),
                      t("المتاح", "On hand"),
                      t("طلب يومي", "Daily demand"),
                      t("أيام التغطية", "Days left"),
                      t("المهلة", "Lead days"),
                      t("الأمان", "Safety"),
                      t("الحالة", "Status"),
                      t("قادم", "Inbound"),
                      t("محاكاة", "Simulation"),
                    ]}
                    rows={displayed.map(({ k, l, qty, demand, incoming }) => [
                      <input
                        type="checkbox"
                        aria-label={title(k) + " · " + k}
                        disabled={!qty}
                        checked={!!qty && !omit.includes(k)}
                        onChange={(e) =>
                          exclude(
                            e.target.checked
                              ? omit.filter((v) => v !== k)
                              : [...omit, k],
                          )
                        }
                      />,
                      open(k),
                      <b>{qty}</b>,
                      l.onHand,
                      num(demand),
                      demand ? num(l.onHand / demand) : "—",
                      l.leadDays,
                      l.safety,
                      state(l.onHand, qty),
                      incoming,
                      <button onClick={()=>go("/impact",false,token(k))}>{t("اختبر","Test")}</button>,
                    ])}
                  />
                </div>
                <div className="stockMobile">
                  {displayed.map(({ k, l, qty, demand, incoming }) => (
                    <article key={k}>
                      <div className="row between">
                        <div className="row">
                          <label className="stockCheck">
                            <input
                              type="checkbox"
                              aria-label={title(k) + " · " + k}
                              disabled={!qty}
                              checked={!!qty && !omit.includes(k)}
                              onChange={(e) =>
                                exclude(
                                  e.target.checked
                                    ? omit.filter((v) => v !== k)
                                    : [...omit, k],
                                )
                              }
                            />
                          </label>
                          {open(k)}
                        </div>
                        {state(l.onHand, qty)}
                      </div>
                      <button className="link backtestItem" onClick={()=>go("/impact",false,token(k))}>{t("اختبر قرار التوريد","Backtest reorder")}</button>
                      <div className="stockNumbers">
                        <span>
                          {t("المقترح", "Reorder")} <strong>{qty}</strong>
                        </span>
                        <span>
                          {t("أيام التغطية", "Days left")}{" "}
                          <strong>
                            {demand ? num(l.onHand / demand) : "—"}
                          </strong>
                        </span>
                        <span>
                          {t("المتاح", "On hand")} <strong>{l.onHand}</strong>
                        </span>
                        <span>
                          {t("قادم", "Incoming")} <strong>{incoming}</strong>
                        </span>
                      </div>
                      <details>
                        <summary
                          aria-label={
                            t("تفاصيل التوريد", "Supply details") + " · " + title(k)
                          }
                        >
                          {t("تفاصيل التوريد", "Supply details")}
                        </summary>
                        <div className="row between">
                          <span>
                            {t("طلب يومي", "Daily demand")} {num(demand)}
                          </span>
                          <span>
                            {t("المهلة", "Lead days")} {l.leadDays}
                          </span>
                          <span>
                            {t("الأمان", "Safety")} {l.safety}
                          </span>
                        </div>
                      </details>
                    </article>
                  ))}
                </div>
              </section>
            )}
            {customerData && (
              <>
                <ReturnSpeed
                  key={JSON.stringify([scope, day, dates[0], end])}
                  data={customerData}
                  t={t}
                />
                <section
                  className="customerTable"
                  id="customerTable"
                  tabIndex={-1}
                >
                  <h2>{t("تكرار الشراء", "Repeat purchases")}</h2>
                  <p>
                    {t(
                      "ضمن الفترة المختارة فقط. متوسط السلة = صافي المبيعات ÷ عدد الطلبات المميزة.",
                      "Selected period only. Average basket = net sales / distinct orders.",
                    )}
                  </p>
                  {!demo && (
                    <p>
                      {t(
                        "افتح الاسم المستعار في الجدول لمراجعة معرّف العميل في الملف.",
                        "Expand an alias in the table to see the customer ID from the file.",
                      )}
                    </p>
                  )}
                  <Grid
                    label={t("تكرار الشراء", "Repeat purchases")}
                    t={t}
                    head={[
                      t("العميل", "Customer"),
                      order,
                      t("طلبات متكررة", "Repeat orders"),
                      sales,
                      t("متوسط السلة", "Average basket"),
                    ]}
                    rows={Array.from(group(lines, "customerKey"), ([k, v]) => {
                      const s = summary(v);
                      return [
                        demo ? (
                          <>
                            <bdi>{k}</bdi>{" "}
                            <small>
                              · <bdi>{customerData.aliases.get(k)}</bdi>
                            </small>
                          </>
                        ) : (
                          <details
                            className="spKey"
                            key={JSON.stringify([scope, day, dates[0], end, k])}
                          >
                            <summary>
                              <bdi>{customerData.aliases.get(k)}</bdi>
                            </summary>
                            <bdi>{k}</bdi>
                          </details>
                        ),
                        s.orders,
                        s.orders - 1,
                        fmt(s.sales),
                        fmt(s.sales / s.orders),
                      ];
                    })}
                  />
                </section>
              </>
            )}
          </>
        )}
            </main>
    </ProductNames>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
