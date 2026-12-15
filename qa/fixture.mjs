export function fixture() {
  return {
    source: "demo",
    filters: { currency: "SAR", days: 7 },
    weeks: [
      {
        orders: 2,
        items: [
          { units: 7, returns: 1, sales: 14000, cost: 7000 },
          { units: 2, returns: 0, sales: 6000, cost: 5000 },
        ],
      },
    ],
    inventory: [
      { units: 7, onHand: 1, leadDays: 4, safety: 2 },
      { units: 2, onHand: 10, leadDays: 2, safety: 1 },
    ],
  };
}
