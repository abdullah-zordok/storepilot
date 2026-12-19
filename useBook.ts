import { useEffect, useState, useCallback } from "react";
import { blank, check, transition, type Book, type Command } from "./supply";
import { recheckIncrease, type IncreaseSource } from "./priorities";
function write(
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
export function useBook(scope: string, source: IncreaseSource, needed: boolean) {
  const [state, set] = useState({ scope: "", book: blank() }),
    [error, fail] = useState(false),
    [saving, busy] = useState(false);
  const ready = state.scope === scope;
  // Defer the first read, then keep the loaded ledger in sync across tabs.
  const enabled = needed || ready;
  const book = ready ? state.book : blank();
  useEffect(() => {
    let mounted = true;
    if (!enabled || scope.length < 10) return;
    const refresh = () =>
      write(scope)
        .then((b) => {
          if (mounted)
            set((prev) =>
              prev.scope === scope && prev.book.rev > b.rev
                ? prev
                : { scope, book: b },
            );
        })
        .catch(() => {
          if (mounted) fail(true);
        });
    fail(false);
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      mounted = false;
      window.removeEventListener("focus", refresh);
    };
  }, [scope, enabled]);
  async function dispatch(c: Command) {
    if (!ready || saving) return false;
    busy(true);
    try {
      const b = await write(scope, book.rev, c, source);
      set({ scope, book: b });
      fail(false);
      return true;
    } catch {
      fail(true);
      try {
        set({ scope, book: await write(scope) });
      } catch {}
      return false;
    } finally {
      busy(false);
    }
  }
  const verifyBook = useCallback(
    async (rev: number) => {
      const current = await write(scope);
      if (current.rev === rev) return true;
      set((prev) =>
        prev.scope === scope && prev.book.rev < current.rev
          ? { scope, book: current }
          : prev,
      );
      return false;
    },
    [scope],
  );
  return {
    book,
    dispatch,
    error,
    ready,
    blocked: !ready || saving,
    verifyBook,
  };
}
