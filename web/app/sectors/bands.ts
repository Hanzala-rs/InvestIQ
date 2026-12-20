// Mirrors signal_bands in pipeline/rules/v1.yaml (headwind_below: 40, tailwind_from: 60).
const BANDS = { headwindBelow: 40, tailwindFrom: 60 };

export function band(score: number) {
  if (score < BANDS.headwindBelow) return "Headwind";
  return score >= BANDS.tailwindFrom ? "Tailwind" : "Neutral";
}

// Tinted backgrounds, each with AA text in light and dark; the band word is always shown too.
export const BAND_CLASS = {
  Headwind: "bg-red-100 text-red-950 dark:bg-red-950 dark:text-red-50",
  Neutral:
    "bg-neutral-100 text-neutral-950 dark:bg-neutral-800 dark:text-neutral-50",
  Tailwind: "bg-green-100 text-green-950 dark:bg-green-950 dark:text-green-50",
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

export const REVIEW =
  "Sector scores will appear here after the methodology review.";
export const LOAD_ERROR = "Couldn't load sector scores. Refresh to try again.";
export const LINK =
  "font-medium text-blue-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:text-blue-300 dark:focus-visible:outline-blue-300";
export const ruleVersion = () =>
  process.env.SCORES_PUBLIC === "1"
    ? process.env.SCORES_RULE_VERSION || undefined
    : undefined;
