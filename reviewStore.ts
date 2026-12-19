// Same local store as the ledger so a full local purge also clears reviews.
// Review records contain only opaque product refs, never lines or customer data.
type Review = { rev: number; refs: string[] };
export function reviewStore(
  scope: string,
  area: "slow1" | "returns1",
  change?: Review,
) {
  return new Promise<Review>((resolve, reject) => {
    const req = indexedDB.open("storepilot", 1);
    req.onerror = req.onblocked = () => reject();
    req.onupgradeneeded = () => req.result.createObjectStore("local");
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction("local", change ? "readwrite" : "readonly");
      const table = tx.objectStore("local"),
        key = area + ":" + scope;
      const read = table.get(key);
      let result: Review;
      read.onsuccess = () => {
        const current = read.result ?? { rev: 0, refs: [] };
        if (
          !Number.isSafeInteger(current.rev) ||
          !Array.isArray(current.refs) ||
          current.refs.some(
            (v: unknown) => typeof v !== "string" || !/^[a-f0-9]{32}$/.test(v),
          ) ||
          (change && current.rev !== change.rev)
        ) {
          tx.abort();
          return;
        }
        result = change ? { rev: current.rev + 1, refs: change.refs } : current;
        if (change) table.put(result, key);
      };
      tx.oncomplete = () => {
        db.close();
        resolve(result);
      };
      tx.onabort = tx.onerror = () => {
        db.close();
        reject();
      };
    };
  });
}
