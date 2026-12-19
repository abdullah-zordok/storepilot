import type { T } from "./ui";
const titles: Record<string, [string, string]> = {
  Studio: ["سماعة رأس ستوديو", "Studio headphones"],
  Orbit: ["مكبّر أوربت", "Orbit speaker"],
  Flow: ["موزّع فلو", "Flow hub"],
  Pulse: ["شاحن بالس", "Pulse charger"],
  Breeze: ["مروحة بريز", "Breeze fan"],
  Dot: ["محوّل دوت", "Dot adapter"],
  Wave: ["سماعة ويف", "Wave headphones"],
  Lift: ["حامل ليفت", "Lift stand"],
  Beam: ["مصباح بيم", "Beam lamp"],
  Audio: ["صوتيات", "Audio"],
  Workspace: ["مكتبيات", "Workspace"],
  Power: ["طاقة", "Power"],
  Cooling: ["تبريد", "Cooling"],
  Lighting: ["إضاءة", "Lighting"],
  Blue: ["أزرق", "Blue"],
  Black: ["أسود", "Black"],
  Graphite: ["جرافيت", "Graphite"],
  Silver: ["فضي", "Silver"],
  White: ["أبيض", "White"],
};
export const local = (s: string | undefined, t: T) =>
  s && Object.hasOwn(titles, s) ? t(...titles[s]) : s || "—";
