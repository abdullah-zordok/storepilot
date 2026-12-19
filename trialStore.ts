import type { Impact, WindowSpec } from "./historical.ts";
export type Trial = WindowSpec & {
  id: string;
  scope: string;
  excluded: number;
  values: [string, number][];
};
export type Shelf = { revision: string; runs: Trial[] };
export function snapshot(
  scope: string,
  spec: WindowSpec,
  result: Impact,
  token: (sku: string) => string | undefined,
): Trial {
  const values: [string, number][] = [];
  for (const r of result.rows) {
    if (!r.metric) continue;
    const ref = token(r.sku);
    if (!ref) throw Error("reference");
    values.push([ref, r.metric.diff]);
  }
  return {
    ...spec,
    id: crypto.randomUUID(),
    scope,
    values,
    excluded: result.rows.length - values.length,
  };
}
export function compare(a: Trial, b: Trial) {
  if (a.scope !== b.scope) throw Error("scope");
  if(a.cut!==b.cut)throw Error("cutoff");
  const others = new Map(b.values);
  let n = 0,
    left = 0,
    right = 0;
  for (const [k, d] of a.values) {
    const other = others.get(k);
    if (other === undefined) continue;
    n++;
    left += Math.abs(d);
    right += Math.abs(other);
  }
  return {
    n,
    left: n ? left / n : null,
    right: n ? right / n : null,
    omitted: a.values.length + a.excluded - n,
  };
}
// Read the current revision and write in one IndexedDB transaction.
export function shelf(key: string, edit?: { expected: string; runs: Trial[] }) {
  return new Promise<Shelf>((resolve, reject) => {
    const req = indexedDB.open("storepilot", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("local");
    req.onerror = req.onblocked = () => reject(Error("storage"));
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction("local", edit ? "readwrite" : "readonly");
      db.close();
      const table = tx.objectStore("local"),
        read = table.get(key);
      let value: Shelf,
        conflict = false;
      read.onsuccess = () => {
        value = read.result ?? { revision: "", runs: [] };
        if (
          !Array.isArray(value.runs) ||
          value.runs.some((r) => r.scope !== key || !Array.isArray(r.values))
        )
          return tx.abort();
        if (!edit) return;
        if (value.revision !== edit.expected) {
          conflict = true;
          tx.abort();
          return;
        }
        value = { revision: crypto.randomUUID(), runs: edit.runs };
        table.put(value, key);
      };
      tx.oncomplete = () => resolve(value);
      tx.onabort = () => reject(Error(conflict ? "conflict" : "storage"));
    };
  });
}
