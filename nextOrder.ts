import type { followup } from "./retention.ts";
export type People = ReturnType<typeof followup>["people"];
export const states = [
  "same",
  "other",
  "returned",
  "miss",
  "pending",
  "excluded",
] as const;
export type Outcome = (typeof states)[number];
type Rank = { sku: string; name: string; count: number };
function add(map: Map<string, Rank>, item: { sku: string; name: string }) {
  const row = map.get(item.sku) ?? { sku: item.sku, name: item.name, count: 0 };
  row.count++;
  map.set(item.sku, row);
}
const ranked = (map: Map<string, Rank>) =>
  Array.from(map.values()).sort(
    (a, b) => b.count - a.count || a.sku.localeCompare(b.sku),
  );
export function choices(people: People) {
  const products = new Map<string, Rank>();
  for (const p of people)
    for (const item of p.first.items.values()) add(products, item);
  return ranked(products);
}
export function secondBasket(people: People, sku: string, newOnly = false) {
  const counts = {
    same: 0,
    other: 0,
    returned: 0,
    miss: 0,
    pending: 0,
    excluded: 0,
  };
  const products = new Map<string, Rank>();
  const records = [];
  for (const p of people) {
    const first = p.first.items.get(sku);
    if (!first) continue;
    const hits: string[] = [];
    let state: Outcome;
    if (!first.kept) state = "excluded";
    else if (!p.complete) state = "pending";
    else if (!p.repeated || !p.next) state = "miss";
    else {
      state =
        p.next.units === p.next.returned
          ? "returned"
          : p.next.items.get(sku)?.kept
            ? "same"
            : "other";
      for (const item of p.next.items.values()) {
        if (!item.kept || (newOnly && p.first.items.get(item.sku)?.kept))
          continue;
        add(products, item);
        hits.push(item.sku);
      }
    }
    counts[state]++;
    records.push({ person: p, state, hits });
  }
  const kept = counts.same + counts.other;
  return {
    counts,
    records,
    kept,
    eligible: kept + counts.returned + counts.miss,
    products: ranked(products),
  };
}
