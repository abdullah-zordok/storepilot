import Papa from "papaparse";
import { fields, parse } from "./domain.ts";
import { decimal } from "./margin.ts";

// Extra columns the strict format reads by exact name.
export const extras = ["name", "category", "variant", "supplier"];
export const targets = [...fields, ...extras];
export const currencies = ["SAR", "AED", "USD", "EUR", "EGP", "QAR", "GBP"];
export type ImportOptions = { currency?: string; dateOrder?: "dmy" | "mdy" };
export type Required = "date" | "product" | "qty" | "unitPrice";
export type ImportInfo = {
  options: { currency: string; dateOrder: "dmy" | "mdy" };
  needs: Required[];
  slashDates: boolean;
  // Every slashed date reads as a valid day and month either way round.
  ambiguous: boolean;
  from: string;
  to: string;
  missingCost: number;
  zeroCost: number;
};
// Used only when the file has no such column. The import screen states each one.
export const defaults = {
  store: "My store",
  timezone: "Asia/Riyadh",
  leadDays: "7",
  safety: "0",
};

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[\u0640\u064b-\u0652\u200b-\u200f\ufeff]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    // A currency in brackets says nothing about the meaning. Any other bracket might.
    .replace(/[([]\s*(sar|aed|usd|eur|egp|qar|gbp|ر\.?س\.?|ريال)\s*[)\]]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");

// Whole headers only. A near match such as "total price" or "available
// quantity" is left for the person to map, because a wrong guess changes profit.
const aliases: Record<string, string> = {
  store: "store|store name|branch|shop|المتجر|اسم المتجر|الفرع|اسم الفرع",
  currency: "currency|العملة",
  timezone: "timezone|time zone|المنطقة الزمنية",
  orderId:
    "orderid|order id|order number|order no|order|invoice number|invoice no|رقم الطلب|الطلب|رقم الفاتورة",
  lineId: "lineid|line id|line number|رقم السطر|رقم البند",
  date: "date|order date|sale date|created at|التاريخ|تاريخ|تاريخ الطلب|تاريخ البيع|تاريخ الفاتورة|تاريخ الإنشاء",
  sku: "sku|product code|item code|product id|رمز المنتج|كود المنتج|رقم المنتج|رمز الصنف|كود الصنف|رمز التخزين",
  qty: "qty|quantity|quantity sold|units|units sold|الكمية|كمية|الكمية المباعة|عدد القطع|عدد الوحدات",
  unitPrice:
    "unitprice|unit price|price|selling price|item price|price per unit|السعر|سعر|سعر الوحدة|سعر القطعة|سعر البيع|سعر المنتج",
  unitCost:
    "unitcost|unit cost|cost|cost price|cost per unit|cost per item|purchase price|التكلفة|تكلفة|تكلفة الوحدة|تكلفة القطعة|سعر التكلفة|سعر الشراء",
  netDiscount:
    "netdiscount|net discount|discount|discount amount|الخصم|قيمة الخصم|مبلغ الخصم",
  returnedQty:
    "returnedqty|returned qty|returned quantity|returned|returns|المرتجع|المرتجعات|الكمية المرتجعة",
  status: "status|order status|الحالة|حالة الطلب",
  customerKey:
    "customerkey|customer key|customer|customer id|customer name|العميل|رقم العميل|معرف العميل|اسم العميل",
  onHand:
    "onhand|on hand|stock|stock quantity|inventory|available|المخزون|المتاح|المتوفر|الكمية المتاحة|الكمية المتوفرة",
  leadDays: "leaddays|lead days|lead time|مهلة التوريد|مدة التوريد",
  safety: "safety|safety stock|مخزون الأمان",
  name: "name|product|product name|item|item name|المنتج|اسم المنتج|الصنف|اسم الصنف",
  category: "category|الفئة|التصنيف|القسم",
  variant: "variant|option|الخيار|المتغير|النوع",
  supplier: "supplier|vendor|المورد|اسم المورد",
};
const lookup = new Map(
  Object.entries(aliases).flatMap(([field, names]) =>
    names.split("|").map((n, i) => [plain(n), { field, order: i }] as const),
  ),
);
export function autoMap(headers: string[]) {
  const found = new Map<string, { column: number; order: number }>();
  headers.forEach((h, column) => {
    const hit = lookup.get(plain(h));
    const prior = hit && found.get(hit.field);
    if (hit && (!prior || hit.order < prior.order))
      found.set(hit.field, { column, order: hit.order });
  });
  return targets.map((f) => found.get(f)?.column ?? -1);
}

const marks: Record<string, string[]> = {
  SAR: ["ريال سعودي", "ر.س.", "ر.س", "ريال", "﷼", "sar", "sr"],
  AED: ["درهم إماراتي", "د.إ.", "د.إ", "درهم", "aed"],
  USD: ["usd", "$"],
  EUR: ["eur", "€"],
  EGP: ["جنيه مصري", "ج.م.", "ج.م", "جنيه", "egp"],
  QAR: ["ريال قطري", "ر.ق.", "ر.ق", "qar"],
  GBP: ["gbp", "£"],
};
const tidy = (s: string) =>
  decimal(s)
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/٬/g, ",")
    .trim();
const ungroup = (s: string) =>
  /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, "") : s;
// Only marks of the row's own currency are removed, so an AED amount in a SAR
// row stays unreadable. Extra decimals are kept for the validator to reject.
export function cleanMoney(raw: string, currency: string) {
  let s = tidy(raw).toLowerCase();
  for (const m of marks[currency] ?? [])
    if (s.startsWith(m) || s.endsWith(m)) {
      s = (s.startsWith(m) ? s.slice(m.length) : s.slice(0, -m.length)).trim();
      break;
    }
  // 249.0000 is exact. 1.250 may mean 1250 elsewhere, so three decimals stay.
  return ungroup(s).replace(/^(\d+\.\d\d)0{2,}$/, "$1");
}
export const cleanCount = (raw: string) =>
  ungroup(tidy(raw)).replace(/^(\d+)\.0+$/, "$1");
function cleanCurrency(raw: string) {
  const s = tidy(raw).toLowerCase();
  return (
    currencies.find((c) => c.toLowerCase() === s || marks[c].includes(s)) ??
    raw
  );
}
const paid = new Set(
  "paid|completed|complete|delivered|fulfilled|مدفوع|مدفوعة|مكتمل|مكتملة|تم التوصيل|تم التنفيذ"
    .split("|")
    .map(plain),
);
const cancelled = new Set(
  "cancelled|canceled|void|voided|ملغي|ملغى|ملغية|ملغاة"
    .split("|")
    .map(plain),
);
const cleanStatus = (raw: string) =>
  paid.has(plain(raw)) ? "paid" : cancelled.has(plain(raw)) ? "cancelled" : raw;

const slashed = /^(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)(?=$|[\sT,])/;
const iso = /^(20\d\d)[/.-](\d{1,2})[/.-](\d{1,2})(?=$|[\sT,])/;
// The calendar day as written. Time and offset are ignored, never converted.
export function cleanDate(raw: string, order: "dmy" | "mdy") {
  const s = tidy(raw);
  const a = iso.exec(s),
    b = slashed.exec(s);
  const [y, m, d] = a
    ? [a[1], a[2], a[3]]
    : b
      ? order === "dmy"
        ? [b[3], b[2], b[1]]
        : [b[3], b[1], b[2]]
      : [];
  return y ? `${y}-${m!.padStart(2, "0")}-${d!.padStart(2, "0")}` : raw;
}

export function parseFile(
  raw: string,
  map?: number[],
  options?: ImportOptions,
): ReturnType<typeof parse> & { absent: string[]; info?: ImportInfo } {
  const text = raw.replace(/^\uFEFF/, "");
  const first = Papa.parse<string[]>(text, { delimiter: ",", preview: 1 });
  const exact = fields.every((f) => (first.data[0] ?? []).includes(f));
  // The documented format, and files mapped before this parser existed, keep
  // their original path: same lines, same fingerprint, same local ledgers.
  if (map ? map.length === fields.length && !map.includes(-1) : exact)
    return { ...parse(raw, map), absent: [] };

  const table = Papa.parse<string[]>(text, {
    skipEmptyLines: "greedy",
    delimitersToGuess: [",", ";", "\t", "|"],
  });
  const headers = (table.data.shift() ?? []).map((h) => h.trim());
  const auto = autoMap(headers);
  const chosen = map
    ? targets.map((_, i) => map[i] ?? auto[i])
    : auto;
  const at = (f: string) => chosen[targets.indexOf(f)];
  const absent = targets.filter((f) => at(f) < 0);
  const rows = table.data;

  const written = rows.flatMap((r) => {
    const m = slashed.exec(tidy(r[at("date")] ?? ""));
    return m ? [[+m[1], +m[2]]] : [];
  });
  const dayFirst = written.some(([a]) => a > 12),
    monthFirst = written.some(([, b]) => b > 12);
  const info: ImportInfo = {
    options: {
      currency: currencies.includes(options?.currency ?? "")
        ? options!.currency!
        : "SAR",
      dateOrder:
        options?.dateOrder ?? (monthFirst && !dayFirst ? "mdy" : "dmy"),
    },
    needs: [],
    slashDates: written.length > 0,
    ambiguous: written.length > 0 && !dayFirst && !monthFirst,
    from: "",
    to: "",
    missingCost: 0,
    zeroCost: 0,
  };
  if (at("date") < 0) info.needs.push("date");
  if (at("sku") < 0 && at("name") < 0) info.needs.push("product");
  if (at("qty") < 0) info.needs.push("qty");
  if (at("unitPrice") < 0) info.needs.push("unitPrice");
  const used = chosen.filter((c) => c >= 0);
  const stop = (key: string) => ({
    lines: [],
    headers,
    map: chosen,
    errors: [[1, key] as const],
    preview: rows.slice(0, 3),
    absent,
    info,
  });
  if (info.needs.length) return stop("required");
  if (new Set(used).size !== used.length) return stop("repeat");

  const known = new Map<string, string[]>();
  const wide = new Set<number>();
  const standard = rows.map((r, i) => {
    const row = i + 2;
    if (r.length > headers.length) wide.add(row);
    const cell = (f: string) => (at(f) < 0 ? "" : (r[at(f)] ?? "").trim());
    const currency =
      at("currency") < 0 ? info.options.currency : cleanCurrency(cell("currency"));
    const store = at("store") < 0 ? defaults.store : cell("store");
    const name = cell("name"),
      sku = cell("sku") || name;
    const orderId = at("orderId") < 0 ? "row-" + row : cell("orderId");
    // Exports repeat descriptive text per line. The first wording names the product.
    const key = JSON.stringify([store, sku]);
    if (!known.has(key))
      known.set(key, [
        at("sku") < 0 || name === sku ? "" : name,
        ...extras.slice(1).map(cell),
      ]);
    const cost = cleanMoney(cell("unitCost"), currency);
    return [
      store,
      currency,
      cell("timezone") || defaults.timezone,
      orderId,
      at("lineId") < 0 ? String(row) : cell("lineId"),
      cleanDate(cell("date"), info.options.dateOrder),
      sku,
      cleanCount(cell("qty")),
      cleanMoney(cell("unitPrice"), currency),
      cost,
      cleanMoney(cell("netDiscount"), currency) || "0",
      cleanCount(cell("returnedQty")) || "0",
      at("status") < 0 ? "paid" : cleanStatus(cell("status")),
      // An order without a customer is never merged with another one.
      cell("customerKey").replace(/^\+(?=\d)/, "") || "guest " + orderId,
      at("onHand") < 0 ? "0" : cleanCount(cell("onHand")),
      cleanCount(cell("leadDays")) || defaults.leadDays,
      cleanCount(cell("safety")) || defaults.safety,
      ...known.get(key)!,
    ];
  });
  const result = parse(
    Papa.unparse([targets, ...standard]),
    undefined,
    // Product names are the identifier when there is no code column.
    160,
  );
  const quotes = table.errors
    .filter((e) => e.type === "Quotes")
    .map((e) => [2 + (e.row ?? 0), "quotes"] as const);
  const lines = result.lines;
  for (const l of lines) {
    if (l.status !== "paid") continue;
    if (l.unitCost === null) info.missingCost++;
    if (l.unitCost === 0) info.zeroCost++;
  }
  for (const l of lines) {
    if (!info.from || l.date < info.from) info.from = l.date;
    if (l.date > info.to) info.to = l.date;
  }
  return {
    lines,
    headers,
    map: chosen,
    errors: [
      ...quotes,
      ...[...wide].map((n) => [n, "text"] as const),
      ...result.errors.filter(([n, k]) => !(k === "text" && wide.has(n))),
    ],
    preview: rows.slice(0, 3),
    absent,
    info,
  };
}
