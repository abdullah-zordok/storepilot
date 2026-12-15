import { saved } from "../reportSchema.ts";
import { z } from "zod";
import { reorder } from "../domain.ts";

const nat = (max: number) => z.int().min(0).max(max);
const filters = z.strictObject({
  days: z.int().min(1).max(366),
  currency: z.enum(["SAR", "AED", "USD", "EUR", "EGP", "QAR", "GBP"]),
});
const amounts = {
  units: nat(30000000),
  returns: nat(30000000),
  sales: z.int().min(-3000000000000).max(3000000000000000),
  cost: nat(3000000000000000).nullable(),
};
const orderCount = nat(30000);
const personal = z.strictObject({
  source: z.literal("aggregate"),
  filters,
  sales: z.strictObject({ ...amounts, orders: orderCount }).optional(),
  inventory: z
    .strictObject({
      products: z.int().min(1).max(30000),
      low: nat(30000),
      onHand: nat(30000000000),
      suggested: nat(31000000000000),
    })
    .optional(),
});
const demo = z.strictObject({
  source: z.literal("demo"),
  filters,
  weeks: z
    .array(
      z.strictObject({
        orders: orderCount,
        items: z.array(z.strictObject(amounts)).min(1).max(32),
      }),
    )
    .min(1)
    .max(13)
    .optional(),
  inventory: z
    .array(
      z.strictObject({
        onHand: nat(999999),
        leadDays: nat(999999),
        safety: nat(999999),
        units: amounts.units,
      }),
    )
    .min(1)
    .max(32)
    .optional(),
});
const schema = z.discriminatedUnion("source", [personal, demo]);
type Totals = NonNullable<z.infer<typeof personal>["sales"]>;
function check(valid: boolean) {
  if (!valid) throw new Error("Invalid report");
}
function validate(a: Omit<Totals, "orders">, orders?: number) {
  check(
    a.units + a.returns <= 30000000 &&
      a.sales <= a.units * 99999999 &&
      a.sales >= -Math.min(a.units, 30000) * 99999999,
  );
  check(a.cost === null || a.cost <= a.units * 99999999);
  if (!a.units) check(a.cost === 0);
  if (orders !== undefined)
    check(
      orders <= a.units + a.returns &&
        a.units + a.returns <= orders * 30000 * 1000,
    );
}
const ratio = (n: number, d: number) =>
  d > 0 ? Math.round((n / d) * 10000) / 100 : null;
function kpis(a: Totals) {
  validate(a, a.orders);
  const profit = a.cost === null ? null : a.sales - a.cost;
  return {
    ...a,
    profit,
    margin: profit === null ? null : ratio(profit, a.sales),
    average: a.orders ? Math.round(a.sales / a.orders) : null,
    returnRate: ratio(a.returns, a.units + a.returns),
  };
}
function sum(items: Omit<Totals, "orders">[], orders: number) {
  const a: Totals = { orders, units: 0, returns: 0, cost: 0, sales: 0 };
  for (const item of items) {
    validate(item);
    a.units += item.units;
    a.returns += item.returns;
    a.sales += item.sales;
    a.cost = a.cost === null || item.cost === null ? null : a.cost + item.cost;
    check(
      Number.isSafeInteger(a.sales) &&
        (a.cost === null || Number.isSafeInteger(a.cost)),
    );
  }
  return kpis(a);
}
function within(value: unknown) {
  check(Buffer.byteLength(JSON.stringify(value)) <= 512 * 1024);
}
// A save replaces the selection; never carry a previously selected report forward.
export function project(
  input: unknown,
  _previous: unknown | null,
): { state: unknown; tables: Record<string, unknown[]> } {
  within(input);
  const data = schema.parse(input);
  const { source, filters } = data;
  const products: unknown[] = [],
    demo_orders: (ReturnType<typeof kpis> & { week: number })[] = [],
    order_items: unknown[] = [],
    inventory: unknown[] = [],
    restock_plans: unknown[] = [];
  let sales: ReturnType<typeof kpis> | undefined;
  let stock: z.infer<typeof personal>["inventory"];
  if (data.source === "aggregate") {
    if (data.sales) sales = kpis(data.sales);
    if (data.inventory) {
      stock = data.inventory;
      check(
        stock.low <= stock.products &&
          stock.onHand <= stock.products * 999999 &&
          stock.suggested >= stock.low &&
          (stock.low > 0 || stock.suggested === 0),
      );
      inventory.push({ products: stock.products, onHand: stock.onHand });
      restock_plans.push({ low: stock.low, suggested: stock.suggested });
    }
  } else {
    check(filters.days <= 90 && ["SAR", "AED"].includes(filters.currency));
    const size = data.inventory?.length ?? data.weeks?.[0].items.length ?? 0;
    const demand = Array<number>(size).fill(0);
    if (data.weeks) {
      check(data.weeks.length === Math.ceil(filters.days / 7));
      for (const [week, bucket] of data.weeks.entries()) {
        check(bucket.items.length === size);
        const totals = sum(bucket.items, bucket.orders);
        demo_orders.push({ ...totals, week: week + 1 });
        for (const [index, item] of bucket.items.entries()) {
          demand[index] += item.units;
          if (item.units + item.returns)
            order_items.push({ week: week + 1, position: index + 1, ...item });
        }
      }
      sales = sum(
        demo_orders,
        demo_orders.reduce((n, b) => n + b.orders, 0),
      );
      check(sales.orders <= 30000);
    }
    if (data.inventory) {
      stock = { products: size, low: 0, onHand: 0, suggested: 0 };
      for (const [index, item] of data.inventory.entries()) {
        if (data.weeks) check(item.units === demand[index]);
        demand[index] = item.units;
        const suggested = reorder(item.units, filters.days, item);
        stock.onHand += item.onHand;
        stock.suggested += suggested;
        if (suggested) stock.low++;
        inventory.push({ position: index + 1, ...item });
        restock_plans.push({ position: index + 1, suggested });
      }
      check(demand.reduce((a, b) => a + b, 0) <= 30000000);
    }
    demand.forEach((units, i) => products.push({ position: i + 1, units }));
  }
  check(!!sales || !!stock);
  const reports = [
    ...(sales ? [{ type: "sales", ...sales }] : []),
    ...(stock
      ? [{ type: "stock", ...stock, lowRate: ratio(stock.low, stock.products) }]
      : []),
  ];
  const state = saved.parse({ source, filters, reports });
  const tables = {
    products,
    demo_orders,
    order_items,
    inventory,
    reports,
    saved_filters: [filters],
    restock_plans,
  };
  within(state);
  check(Object.values(tables).reduce((n, a) => n + a.length, 0) <= 2500);
  return { state, tables };
}
