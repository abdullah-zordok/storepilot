import { useEffect, useState, useCallback } from "react";
import { blank } from "./stockBalance";
import type { Command } from "./supply";
import type { IncreaseSource } from "./priorities";
import type { write as writeBook } from "./bookStore";

// Resolve the module before opening a transaction so the revision check and write remain atomic.
const write: typeof writeBook = async (...args) =>
  (await import("./bookStore")).write(...args);
export function useBook(
  scope: string,
  source: IncreaseSource,
  needed: boolean,
) {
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
