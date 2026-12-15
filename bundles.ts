import type { Line } from "./domain";
export type Input = {
  a: number;
  b: number;
  mode: "price" | "discount";
  value: number;
};
export type Saved = Input & { name: string; when: number; capacity: number };
export type Part = {
  k: string;
  price: number;
  cost: number | null;
  available: number;
  incoming: number;
};
export function latest(lines: Line[], k: string) {
  let best: Line | undefined;
  for (const l of lines) {
    if (l.sku !== k || l.status !== "paid" || l.qty <= l.returnedQty) continue;
    if (
      !best ||
      l.date > best.date ||
      (l.date === best.date &&
        (l.orderId > best.orderId ||
          (l.orderId === best.orderId && l.lineId > best.lineId)))
    )
      best = l;
  }
  return best;
}
export function simulate(a: Part, b: Part, input: Input) {
  const { mode, value } = input;
  if (
    ![input.a, input.b].every(
      (v) => Number.isInteger(v) && v >= 1 && v <= 999,
    ) ||
    !Number.isInteger(value) ||
    value < 0 ||
    (mode !== "price" && mode !== "discount") ||
    value > (mode === "price" ? 999999999999 : 10000)
  )
    return null;
  const before = a.price * input.a + b.price * input.b;
  const after =
    mode === "price" ? value : Math.round((before * (10000 - value)) / 10000);
  const cost =
    a.cost === null || b.cost === null
      ? null
      : a.cost * input.a + b.cost * input.b;
  const stats = (price: number) => ({
    price,
    cost,
    profit: cost === null ? null : price - cost,
    margin:
      cost === null || price === 0 ? null : ((price - cost) * 100) / price,
  });
  const left = Math.floor(a.available / input.a),
    right = Math.floor(b.available / input.b);
  return {
    before: stats(before),
    after: stats(after),
    capacity: Math.min(left, right),
    limiter: left === right ? "both" : left < right ? "a" : "b",
    difference: after - before,
  };
}
export async function scenarios(key: string, item?: Saved) {
  return new Promise<Saved[]>((resolve, reject) => {
    const req = indexedDB.open("storepilot", 1);
    req.onerror = req.onblocked = () => reject();
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("local", item ? "readwrite" : "readonly"),
        table = tx.objectStore("local");
      const read = table.get(key);
      let rows: Saved[] = [];
      read.onsuccess = () => {
        rows = read.result ?? [];
        if (
          !Array.isArray(rows) ||
          rows.some(
            (r) =>
              !r ||
              typeof r.name !== "string" ||
              !Number.isSafeInteger(r.capacity) ||
              !Number.isSafeInteger(r.when),
          )
        ) {
          tx.abort();
          return;
        }
        if (item) {
          if (rows.some((r) => r.name === item.name)) {
            tx.abort();
            return;
          }
          rows = [item, ...rows];
          table.put(rows, key);
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve(rows);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        reject();
      };
    };
  });
}
