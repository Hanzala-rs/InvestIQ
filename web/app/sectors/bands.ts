// Mirrors signal_bands in pipeline/rules/v1.yaml (headwind_below: 40, tailwind_from: 60).
const BANDS = { headwindBelow: 40, tailwindFrom: 60 };

export function band(score: number) {
  if (score < BANDS.headwindBelow) return "Headwind";
  return score >= BANDS.tailwindFrom ? "Tailwind" : "Neutral";
}

// Band tints from the design tokens; the band word is always shown too.
export const BAND_CLASS = {
  Headwind: "bg-head-soft text-head",
  Neutral: "bg-neutral-soft text-neutral",
  Tailwind: "bg-tail-soft text-tail",
};

export type SectorScores = {
  date: string;
  items: {
    sector_id: number;
    name: string;
    total: number;
    rule_version: string;
  }[];
};

export const LINK =
  "font-medium text-blue-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:text-blue-300 dark:focus-visible:outline-blue-300";
export const ruleVersion = () =>
  process.env.SCORES_PUBLIC === "1"
    ? process.env.SCORES_RULE_VERSION || undefined
    : undefined;
