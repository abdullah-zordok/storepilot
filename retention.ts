import { shift, type Line } from "./domain.ts";

export const windows = [7, 14, 30] as const;
export type WindowDays = (typeof windows)[number];
type Item = { sku: string; name: string; bought: number; kept: number };
type Visit = {
  items: Map<string, Item>;
  id: string;
  date: string;
  lines: number;
  units: number;
  returned: number;
};
const dayIndex = (d: string) => Date.parse(d) / 86400000;
const monday = (date: string) =>
  shift(date, -((new Date(date).getUTCDay() + 6) % 7));
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// Only orders visible inside the selection establish first and second visits.
export function visits(
  lines: Line[],
  store: string,
  start: string,
  end: string,
) {
  const grouped = new Map<string, Map<string, Visit>>();
  for (const l of lines) {
    if (
      l.store !== store ||
      l.status !== "paid" ||
      l.date < start ||
      l.date > end
    )
      continue;
    let orders = grouped.get(l.customerKey);
    if (!orders) {
      orders = new Map();
      grouped.set(l.customerKey, orders);
    }
    const v = orders.get(l.orderId) ?? {
      items: new Map<string, Item>(),
      id: l.orderId,
      date: l.date,
      lines: 0,
      units: 0,
      returned: 0,
    };
    const item = v.items.get(l.sku) ?? {
      sku: l.sku,
      name: l.name ?? "",
      bought: 0,
      kept: 0,
    };
    item.bought += l.qty;
    item.kept += l.qty - l.returnedQty;
    v.items.set(l.sku, item);
    v.lines++;
    v.units += l.qty;
    v.returned += l.returnedQty;
    orders.set(l.orderId, v);
  }
  const aliases = new Map(
    [...grouped.keys()]
      .sort(compare)
      .map((k, i) => [k, "C-" + String(i + 1).padStart(3, "0")]),
  );
  const people = Array.from(grouped, ([key, orders]) => {
    const [first, next] = [...orders.values()].sort(
      (a, b) => compare(a.date, b.date) || compare(a.id, b.id),
    );
    const gap = next ? dayIndex(next.date) - dayIndex(first.date) : null;
    return {
      alias: aliases.get(key)!,
      first,
      next: next ?? null,
      gap,
      week: monday(first.date),
    };
  }).sort(
    (a, b) => compare(a.first.date, b.first.date) || compare(a.alias, b.alias),
  );
  return { people, aliases, start, end };
}
export type Visits = ReturnType<typeof visits>;
export function followup(data: Visits, days: WindowDays) {
  const people = data.people.map((person) => {
    const due = shift(person.first.date, days);
    const complete = due <= data.end;
    const repeated = person.gap !== null && person.gap <= days;
    return { ...person, due, complete, repeated };
  });
  function counts(list: typeof people) {
    let eligible = 0,
      returned = 0,
      early = 0;
    for (const person of list) {
      if (person.complete) {
        eligible++;
        if (person.repeated) returned++;
      } else if (person.repeated) early++;
    }
    return {
      eligible,
      returned,
      early,
      pending: list.length - eligible,
      rate: eligible ? returned / eligible : null,
    };
  }
  const weeks = new Map<string, typeof people>();
  for (const p of people) {
    if (!weeks.has(p.week)) weeks.set(p.week, []);
    weeks.get(p.week)!.push(p);
  }
  const cohorts = Array.from(weeks, ([date, list]) => {
    const last = shift(date, 6);
    return {
      date,
      from: date < data.start ? data.start : date,
      to: last > data.end ? data.end : last,
      people: list,
      ...counts(list),
    };
  });
  return { people, cohorts, ...counts(people) };
}
