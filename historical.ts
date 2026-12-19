import { group, shift, summary, reorder, type Line } from "./domain.ts";
export type WindowSpec = { cut: string; days: number };
export function coverage(lines: Line[], { cut, days }: WindowSpec) {
  if (
    ![7, 14, 30].includes(days) ||
    !/^20\d\d-\d\d-\d\d$/.test(cut) ||
    shift(cut, 0) !== cut
  )
    throw Error("window");
  const dates = [...new Set(lines.map((l) => l.date))].sort();
  if (
    lines.some(
      (l) => l.store !== lines[0].store || l.currency !== lines[0].currency,
    )
  )
    throw Error("mixed scope");
  const seen = new Set(dates);
  const start = shift(cut, 1 - days),
    last = dates.at(-1) ?? cut;
  const gaps = Array.from({ length: days }, (_, i) => shift(start, i)).filter(
    (d) => !seen.has(d),
  );
  const remaining = (Date.parse(last) - Date.parse(cut)) / 86400000;
  // First missing date in the contiguous follow-up. Never loop to a raw CSV lead.
  let full = 0;
  while (full < remaining && seen.has(shift(cut, full + 1))) full++;
  const rows = Array.from(group(lines, "sku"), ([sku, items]) => {
    const past = items.filter((l) => l.date <= cut);
    // CSV validation enforces one inventory snapshot per item and store.
    const { leadDays: lead, safety, onHand } = past[0] ?? items[0];
    const inWindow = past.filter((l) => l.date >= start);
    const issue: "zero" | "new" | "past" | "end" | "gap" | null = !lead
      ? "zero"
      : !past.length
        ? "new"
        : gaps.length
          ? "past"
          : lead > remaining
            ? "end"
            : lead > full
              ? "gap"
              : null;
    const units = summary(inWindow).units;
    return {
      sku,
      lead,
      safety,
      onHand,
      issue,
      proposed: issue
        ? null
        : reorder(units, days, { leadDays: lead, safety, onHand }),
      units,
      zeroDays:
        days -
        gaps.length -
        new Set(
          inWindow
            .filter((l) => l.status === "paid" && l.qty > l.returnedQty)
            .map((l) => l.date),
        ).size,
    };
  }).sort((a, b) => a.sku.localeCompare(b.sku));
  return { start, last, first: dates[0], seen: dates.length, gaps, full, rows };
}
export type Covered = ReturnType<typeof coverage>["rows"][number];

export function impact(lines: Line[], spec: WindowSpec, reveal = true) {
  const c = coverage(lines, spec);
  const bySku = group(lines, "sku");
  const rows = c.rows.map((r) => {
    if (!reveal || r.proposed === null) return { ...r, metric: null };
    const end = shift(spec.cut, r.lead);
    const future = bySku
      .get(r.sku)!
      .filter((l) => l.date > spec.cut && l.date <= end);
    const observed = summary(future).units;
    const fixed = { leadDays: r.lead, safety: r.safety, onHand: r.onHand };
    const proposed = r.proposed;
    const matched = reorder(observed, r.lead, fixed);
    return {
      ...r,
      metric: { end, observed, proposed, matched, diff: proposed - matched },
    };
  });
  return { ...c, rows };
}
export type Impact = ReturnType<typeof impact>;
export function daily(lines: Line[], sku: string, start: string, end: string) {
  const grouped = group(
    lines.filter((l) => l.sku === sku),
    "date",
  );
  return Array.from(
    { length: (Date.parse(end) - Date.parse(start)) / 86400000 + 1 },
    (_, i) => {
      const date = shift(start, i);
      return { date, units: summary(grouped.get(date) ?? []).units };
    },
  );
}
