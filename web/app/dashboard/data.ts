import { band } from "../sectors/bands";

// Pure helpers for the dashboard cards, kept apart so they are easy to test.
export type Hist = {
  id: number;
  name: string;
  points: { date: string; total: number }[]; // oldest first
};
export type MacroPoint = {
  period: string;
  release_date: string;
  value: number;
  unit: string;
};

// API names are upper case ("COMMERCIAL BANKS"); show them in title case.
export const title = (s: string) =>
  s.toLowerCase().replace(/(^|[\s&(/-])(\w)/g, (m) => m.toUpperCase());

export function summary(items: { name: string; total: number }[]) {
  if (!items.length) return null;
  const sorted = [...items].sort((a, b) => b.total - a.total);
  const avg = items.reduce((s, i) => s + i.total, 0) / items.length;
  const count = (b: string) => items.filter((i) => band(i.total) === b).length;
  return {
    avg,
    strongest: sorted[0],
    weakest: sorted[sorted.length - 1],
    tailwind: count("Tailwind"),
    headwind: count("Headwind"),
    neutral: count("Neutral"),
  };
}

// Largest score change between each sector's last two scoring dates.
export function movers(hists: Hist[], n = 5) {
  return hists
    .filter((h) => h.points.length > 1)
    .map((h) => {
      const [prev, last] = h.points.slice(-2);
      return {
        id: h.id,
        name: h.name,
        total: last.total,
        change: last.total - prev.total,
        since: prev.date,
      };
    })
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, n);
}

// CPI index -> YoY %, one value per month that has a reading 12 months earlier.
export function cpiYoy(points: MacroPoint[]): MacroPoint[] {
  const byPeriod = new Map(points.map((p) => [p.period.slice(0, 7), p.value]));
  return points.flatMap((p) => {
    const [y, m] = p.period.split("-");
    const base = byPeriod.get(`${Number(y) - 1}-${m}`);
    return base
      ? [{ ...p, value: (p.value / base - 1) * 100, unit: "pct" }]
      : [];
  });
}
