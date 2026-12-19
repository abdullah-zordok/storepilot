import { blank, check, transition, type Book, type Command } from "./supply";
import { recheckIncrease, type IncreaseSource } from "./priorities";
export function write(
  scope: string,
  rev?: number,
  c?: Command,
  source?: IncreaseSource,
) {
  return new Promise<Book>((resolve, reject) => {
    const req = indexedDB.open("storepilot", 1);
    req.onerror = req.onblocked = () => reject();
    req.onupgradeneeded = () => req.result.createObjectStore("local");
    req.onsuccess = () => {
      const db = req.result,
        key = "po1:" + scope,
        tx = db.transaction("local", c ? "readwrite" : "readonly"),
        table = tx.objectStore("local");
      const read = table.get(key);
      let result: Book;
      read.onsuccess = () => {
        try {
          const current = check(read.result ?? blank());
          const now = Date.now();
          const context =
            c?.op === "increase" && source
              ? recheckIncrease(current, c, source, now)
              : undefined;
          result = c ? transition(current, rev!, c, now, context) : current;
          if (c) table.put(result, key);
        } catch {
          tx.abort();
        }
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
