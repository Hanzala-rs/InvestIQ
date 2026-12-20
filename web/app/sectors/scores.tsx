import { useTranslations } from "next-intl";
import { Table, daysAgo, fmtDate } from "../market/ui";
import { BAND_CLASS, band } from "./bands";

// Shared by the sector and stock pages. Keys as written by pipeline/scoring/composer.py.
export type Driver = {
  signal: string;
  missing?: string;
  direction?: string;
  contribution?: number;
  as_of_month?: string;
};
export type Factor = {
  score?: number;
  weight: number;
  missing?: string;
  components?: Record<string, Driver>;
};
export type Point = {
  date: string;
  rule_version: string;
  total: number;
  components: Record<string, Factor>;
};

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function ScoreBadge({ latest }: { latest: Point }) {
  const t = useTranslations("Scores");
  const c = useTranslations("Common");
  return (
    <p
      className={`self-start rounded-md px-3 py-2 ${BAND_CLASS[band(latest.total)]}`}
    >
      {t("badge", {
        score: latest.total.toFixed(1),
        band: band(latest.total),
        date: fmtDate(latest.date),
      })}
      {daysAgo(latest.date) > 3 ? c("stale") : ""}
    </p>
  );
}

export function FactorTable({ latest }: { latest: Point }) {
  const t = useTranslations("Scores");
  const c = useTranslations("Common");
  return (
    <Table
      caption={t("factorCaption", { date: fmtDate(latest.date) })}
      head={[t("factor"), c("score"), t("weight")]}
      rows={Object.entries(latest.components).map(([name, f]) => [
        cap(name),
        f.score == null
          ? t("notScored", { reason: f.missing ?? t("noScore") })
          : f.score.toFixed(1),
        String(f.weight),
      ])}
    />
  );
}

export function RecentTable({ points }: { points: Point[] }) {
  const t = useTranslations("Scores");
  const c = useTranslations("Common");
  return (
    <Table
      caption={t("recentCaption", { count: points.length })}
      head={[c("date"), c("score"), c("band")]}
      rows={points.map((p) => [
        fmtDate(p.date),
        p.total.toFixed(1),
        band(p.total),
      ])}
    />
  );
}
