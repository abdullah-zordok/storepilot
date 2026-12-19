import { useEffect, useRef, useState, useMemo } from "react";
import { reviewStore } from "./reviewStore";

// Consumers key the panel by file, store and currency to discard stale edits.
export function useReview(scope: string, area: "slow1" | "returns1") {
  const [review, setReview] =
    useState<Awaited<ReturnType<typeof reviewStore>>>();
  const [undo, remember] = useState<string[]>();
  const [error, fail] = useState(false),
    [busy, saving] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    let active = true;
    reviewStore(scope, area)
      .then((r) => {
        if (active) setReview(r);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [scope, area]);
  async function change(next: string[], revert = false) {
    if (lock.current || !review || error) return;
    lock.current = true;
    saving(true);
    try {
      const result = await reviewStore(scope, area, {
        rev: review.rev,
        refs: next,
      });
      setReview(result);
      remember(revert ? undefined : review.refs);
    } catch {
      fail(true);
    } finally {
      lock.current = false;
      saving(false);
    }
  }

  const picked = useMemo(() => new Set(review?.refs), [review]);
  return {
    busy,
    error,
    blocked: busy || !review || error,
    picked,
    change,
    undo,
  };
}
