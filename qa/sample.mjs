import { fields, csv, shift } from "../domain.ts";
import { writeFileSync } from "node:fs";
let seed = 17;
function random(n) {
  seed = (seed * 16807) % 2147483647;
  return Math.floor((seed / 2147483647) * n);
}
let rows = [fields];
for (const [store, currency, zone] of [
  ["Riyadh", "SAR", "Asia/Riyadh"],
  ["Dubai", "AED", "Asia/Dubai"],
]) {
  for (let day = 0; day < 90; day++) {
    if (day === 20) continue;
    for (let i = 0; i < 12; i++) {
      let price = [249, 189, 155, 129, 96, 76, 65, 55, 44, 39, 35, 29][i];
      let qty =
        2 +
        random(5) +
        Math.floor(day / 25) +
        (day % 7 === 5 ? 3 : 0) +
        Math.round(Math.sin(day * 1.82)) +
        (store === "Dubai" ? 2 : 0);
      let order = day * 6 + Math.floor(i / 2);
      rows.push([
        store,
        currency,
        zone,
        "SP-" + (1000 + order),
        1 + (i % 2),
        shift("2026-09-01", day),
        [
          "AUR",
          "ORB",
          "ARC",
          "VIA",
          "ZEN",
          "SOL",
          "ION",
          "ECO",
          "AIR",
          "LUX",
          "MIN",
          "POD",
        ][i] +
          "-" +
          (101 + i),
        qty,
        price,
        i === 11 && day === 25
          ? ""
          : Math.round(
              price *
                ([0.9, 0.57, 0.84, 0.64, 0.73, 0.92][i % 6] +
                  (day > 60 ? 0.02 : 0)),
            ),
        random(10),
        random(10) === 1 ? 1 : 0,
        random(60) === 1 ? "cancelled" : "paid",
        "C" + ((order % 87) + 100),
        [8, 54, 0, 22, 65, 14][i % 6],
        4 + (i % 5),
        6 + (i % 4),
      ]);
    }
  }
}
const save = (name, data) =>
  writeFileSync(
    new URL("../public/" + name + ".csv", import.meta.url),
    csv(data),
  );
const names = [
  "Studio",
  "Studio",
  "Orbit",
  "Orbit",
  "Flow",
  "Flow",
  "Pulse",
  "Pulse",
  "Breeze",
  "Breeze",
  "Dot",
  "Dot",
  "Wave",
  "Wave",
  "Lift",
  "Lift",
  "Beam",
  "Beam",
];
const types = [
  "Audio",
  "Audio",
  "Workspace",
  "Power",
  "Cooling",
  "Power",
  "Audio",
  "Workspace",
  "Lighting",
];
const vendors = [
  "Sama Audio",
  "Sama Audio",
  "Madar Office",
  "Volt Works",
  "Madar Office",
  "Volt Works",
  "Sama Audio",
  "Madar Office",
  "Madar Office",
];
const variants = [
  "Graphite",
  "Blue",
  "White",
  "Black",
  "Silver",
  "Blue",
  "20W",
  "30W",
  "Blue",
  "White",
  "USB-C",
  "USB-A",
  "Black",
  "Blue",
  "Silver",
  "Graphite",
  "White",
  "Black",
];
for (const [store, currency, zone] of [
  ["Riyadh", "SAR", "Asia/Riyadh"],
  ["Dubai", "AED", "Asia/Dubai"],
]) {
  for (let i = 12; i < 18; i++)
    for (let day = 0; day < 90; day++) {
      if (day === 20) continue;
      const price = [135, 145, 85, 95, 68, 78][i - 12];
      rows.push([
        store,
        currency,
        zone,
        "EXT-" + day + "-" + i,
        1,
        shift("2026-09-01", day),
        ["WAV", "WAV", "LFT", "LFT", "BEM", "BEM"][i - 12] + "-" + (101 + i),
        1 + random(4),
        price,
        Math.round(price * 0.62),
        random(4),
        0,
        "paid",
        "C" + (100 + random(87)),
        [4, 32, 8, 0, 40, 5][i - 12],
        3 + (i % 5),
        5,
      ]);
    }
}
const enriched = rows.slice(1).map((row) => {
  const i = Number(row[6].split("-")[1]) - 101;
  return [...row, names[i], types[i >> 1], variants[i], vendors[i >> 1]];
});
save("sample", [
  [...fields, "name", "category", "variant", "supplier"],
  ...enriched,
]);
save("errors", [
  fields,
  rows[1],
  rows[1],
  rows[2].with(11, 99),
  rows[3].with(8, ""),
  rows[4].with(5, "2026-02-30"),
]);
