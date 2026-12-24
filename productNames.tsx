import { createContext, useContext } from "react";
import { local } from "./catalogNames";
import type { Line } from "./domain";
import type { T } from "./ui";

// People read the name. The code stays beside it, because two variants of one
// product share a name and exports are matched by code.
export const productTitle = (
  l: Pick<Line, "sku" | "name" | "variant">,
  t: T,
  demo: boolean,
) =>
  l.name
    ? [l.name, l.variant]
        .filter((v): v is string => !!v)
        .map((v) => (demo ? local(v, t) : v))
        .join(" · ")
    : l.sku;
const Names = createContext<(sku: string) => string>((sku) => sku);
export const ProductNames = Names.Provider;
export const useTitle = () => useContext(Names);
export function ProductLabel({ sku = "—" }: { sku?: string }) {
  const title = useTitle()(sku);
  return title === sku ? (
    <bdi>{sku}</bdi>
  ) : (
    <bdi className="productName">
      <span>{title}</span> <small dir="ltr">{sku}</small>
    </bdi>
  );
}
// Native options cannot hold markup.
export function useOptionLabel() {
  const title = useTitle();
  return (sku: string) =>
    title(sku) === sku ? sku : title(sku) + " (" + sku + ")";
}
