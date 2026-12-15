import { z } from "zod";
const n = z.int().nonnegative(),
  money = z.int().nullable(),
  percent = z.number().nullable();
export const saved = z.strictObject({
  source: z.enum(["demo", "aggregate"]),
  filters: z.strictObject({
    days: n.min(1).max(366),
    currency: z.enum(["SAR", "AED", "USD", "EUR", "EGP", "QAR", "GBP"]),
  }),
  reports: z
    .array(
      z.discriminatedUnion("type", [
        z.strictObject({
          type: z.literal("sales"),
          units: n,
          returns: n,
          orders: n,
          cost: money,
          sales: z.int(),
          profit: money,
          average: money,
          margin: percent,
          returnRate: percent,
        }),
        z.strictObject({
          type: z.literal("stock"),
          products: n,
          low: n,
          onHand: n,
          suggested: n,
          lowRate: percent,
        }),
      ]),
    )
    .min(1)
    .max(2),
});
export type SavedReport = z.infer<typeof saved>;
