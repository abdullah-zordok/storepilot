// How a headline figure moved against the previous window. The sign of the
// movement and whether it is welcome are separate questions.
export type Metric = "sales" | "cost" | "profit" | "margin";
export type Change = {
  value: number;
  unit: "percent" | "points";
  direction: "up" | "down" | "flat";
  tone: "good" | "bad" | "neutral";
};
export function kpiChange(
  metric: Metric,
  now: number | null,
  before: number | null,
): Change | null {
  if (now === null || before === null) return null;
  // Margin is already a percentage, so its change is a difference in points.
  // Amounts need a positive base for a percentage to mean anything.
  if (metric !== "margin" && before <= 0) return null;
  const raw =
    metric === "margin" ? now - before : ((now - before) / before) * 100;
  const value = Math.round(raw * 10) / 10 || 0;
  const direction = value > 0 ? "up" : value < 0 ? "down" : "flat";
  // Lower total cost may only mean fewer sales, so it earns no green.
  const tone =
    direction === "flat"
      ? "neutral"
      : metric === "cost"
        ? direction === "up"
          ? "bad"
          : "neutral"
        : direction === "up"
          ? "good"
          : "bad";
  return {
    value,
    unit: metric === "margin" ? "points" : "percent",
    direction,
    tone,
  };
}
