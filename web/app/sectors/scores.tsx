import { STALE, Table, daysAgo, fmtDate } from "../market/ui";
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
  return (
    <p
      className={`self-start rounded-md px-3 py-2 ${BAND_CLASS[band(latest.total)]}`}
    >
      Score {latest.total.toFixed(1)} · {band(latest.total)}, as of{" "}
      {fmtDate(latest.date)}
      {daysAgo(latest.date) > 3 ? STALE : ""}
    </p>
  );
}

export function FactorTable({ latest }: { latest: Point }) {
  return (
    <Table
      caption={`Factor scores, as of ${fmtDate(latest.date)}`}
      head={["Factor", "Score", "Weight"]}
      rows={Object.entries(latest.components).map(([name, f]) => [
        cap(name),
        f.score == null
          ? `Not scored (${f.missing ?? "no score"})`
          : f.score.toFixed(1),
        String(f.weight),
      ])}
    />
  );
}

export function RecentTable({ points }: { points: Point[] }) {
  return (
    <Table
      caption={`Last ${points.length} scores`}
      head={["Date", "Score", "Band"]}
      rows={points.map((p) => [
        fmtDate(p.date),
        p.total.toFixed(1),
        band(p.total),
      ])}
    />
  );
}
