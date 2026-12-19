import { useEffect, useState, type ComponentType } from "react";
import type { T } from "./ui";

// Start the import on navigation, in parallel with the local file/ledger read.
// Keep the surrounding navigation usable if a chunk is slow or unavailable.
export function deferredView<P extends { t: T }>(
  load: () => Promise<ComponentType<P>>,
) {
  let loaded: ComponentType<P> | undefined;
  let pending: Promise<ComponentType<P>> | undefined;
  function request() {
    return (pending ??= load().then(
      (view) => (loaded = view),
      (error) => {
        pending = undefined;
        throw error;
      },
    ));
  }
  function View(props: P) {
    const [Screen, setScreen] = useState(() => loaded);
    const [failed, fail] = useState(false);
    useEffect(() => {
      if (Screen) return;
      let active = true;
      request().then(
        (view) => {
          if (active) setScreen(() => view);
        },
        () => {
          if (active) fail(true);
        },
      );
      return () => {
        active = false;
      };
    }, [Screen]);
    if (Screen) return <Screen {...props} />;
    const { t } = props;
    return failed ? (
      <section role="alert">
        <p>
          {t(
            "تعذّر تحميل هذه الشاشة. بياناتك المحلية لم تتغير.",
            "This view could not load. Your local data is unchanged.",
          )}
        </p>
        <button onClick={() => location.reload()}>
          {t("إعادة تحميل الصفحة", "Reload page")}
        </button>
      </section>
    ) : (
      <p role="status">{t("جارٍ تحميل الشاشة…", "Loading view…")}</p>
    );
  }
  View.prepare = () => {
    void request().catch(() => {});
  };
  return View;
}
