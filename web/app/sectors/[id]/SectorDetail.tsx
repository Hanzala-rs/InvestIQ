"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  STALE,
  Section,
  Table,
  daysAgo,
  fmtDate,
  getJson,
} from "../../market/ui";
import { BAND_CLASS, LINK, LOAD_ERROR, REVIEW, band } from "../bands";

// Keys as written by pipeline/scoring/composer.py (factors) and macro.py (per-rule drivers).
type Driver = {
  signal: string;
  missing?: string;
  direction?: string;
  contribution?: number;
  as_of_month?: string;
};
type Factor = {
  score?: number;
  weight: number;
  missing?: string;
  components?: Record<string, Driver>;
};
type Point = {
  date: string;
  rule_version: string;
  total: number;
  components: Record<string, Factor>;
};
type Sector = { id: number; name: string };
type State =
  "loading" | "error" | "notfound" | { name: string; points: Point[] };

const SIGNALS: Record<string, string> = {
  policy_rate: "Policy rate",
  cpi_inflation: "CPI inflation",
  usd_pkr: "USD/PKR",
  remittances: "Remittances",
  private_credit: "Private credit",
  fx_reserves: "FX reserves",
  brent: "Brent crude",
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const signed = (n: number) =>
  (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toFixed(2);

function driverRow(d: Driver): string[] {
  const label = SIGNALS[d.signal] ?? d.signal;
  if (d.missing) return [label, "—", `No data (${d.missing})`, "—"];
  const month = d.as_of_month ? fmtDate(`${d.as_of_month}-01`).slice(2) : "—";
  return [label, cap(d.direction ?? "—"), signed(d.contribution ?? 0), month];
}

function Detail({ id, ruleVersion }: { id: string; ruleVersion: string }) {
  const [state, setState] = useState<State>("loading");
  useEffect(() => {
    Promise.all([
      getJson<Sector[]>("/api/sectors"),
      getJson<Point[]>(
        `/api/sectors/${encodeURIComponent(id)}/scores?limit=30`,
      ),
    ])
      .then(([sectors, history]) => {
        const sector = sectors?.find((s) => String(s.id) === id);
        if (!sector) return setState("notfound");
        // The history endpoint has no rule_version filter, so keep only the approved one.
        const points = (history ?? []).filter(
          (p) => p.rule_version === ruleVersion,
        );
        setState({ name: sector.name, points });
      })
      .catch(() => setState("error"));
  }, [id, ruleVersion]);
  if (state === "loading") return <p role="status">Loading sector scores…</p>;
  if (state === "error") return <p role="alert">{LOAD_ERROR}</p>;
  if (state === "notfound")
    return (
      <>
        <h1 className="text-3xl font-bold tracking-tight">Sector not found.</h1>
        <BackLink />
      </>
    );
  const [latest] = state.points;
  const macro = latest?.components.macro?.components ?? {};
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">{state.name}</h1>
      <BackLink />
      {!latest ? (
        <p>No sector scores yet.</p>
      ) : (
        <>
          <p
            className={`self-start rounded-md px-3 py-2 ${BAND_CLASS[band(latest.total)]}`}
          >
            Score {latest.total.toFixed(1)} · {band(latest.total)}, as of{" "}
            {fmtDate(latest.date)}
            {daysAgo(latest.date) > 3 ? STALE : ""}
          </p>
          <Section id="breakdown" title="Score breakdown">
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
          </Section>
          <Section id="drivers" title="Macro drivers">
            {Object.keys(macro).length ? (
              <Table
                caption={`Each indicator's pull on the macro score (−1 to +1), as of ${fmtDate(latest.date)}`}
                head={["Indicator", "Effect", "Contribution", "Data month"]}
                rows={Object.values(macro).map(driverRow)}
                mobileHidden={3}
              />
            ) : (
              <p>No macro drivers for this score.</p>
            )}
          </Section>
          {/* shortcut: table only, no chart; add a line chart when charting lands. */}
          <Section id="recent" title="Recent scores">
            <Table
              caption={`Last ${state.points.length} scores`}
              head={["Date", "Score", "Band"]}
              rows={state.points.map((p) => [
                fmtDate(p.date),
                p.total.toFixed(1),
                band(p.total),
              ])}
            />
          </Section>
        </>
      )}
    </>
  );
}

function BackLink() {
  return (
    <p>
      <Link href="/sectors" className={LINK}>
        Back to all sectors
      </Link>
    </p>
  );
}

export default function SectorDetail({
  id,
  ruleVersion,
}: {
  id: string;
  ruleVersion?: string;
}) {
  if (ruleVersion) return <Detail id={id} ruleVersion={ruleVersion} />;
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Sector</h1>
      <p>{REVIEW}</p>
    </>
  );
}
