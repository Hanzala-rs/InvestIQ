"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Section, Table, fmtDate, getJson } from "../../market/ui";
import { LINK, LOAD_ERROR, REVIEW } from "../bands";
import {
  FactorTable,
  RecentTable,
  ScoreBadge,
  cap,
  type Driver,
  type Point,
} from "../scores";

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
        `/api/sectors/${encodeURIComponent(id)}/scores?limit=30&rule_version=${encodeURIComponent(ruleVersion)}`,
      ),
    ])
      .then(([sectors, history]) => {
        const sector = sectors?.find((s) => String(s.id) === id);
        if (!sector) return setState("notfound");
        // The API filters by version before its limit; keep the client check as a guard.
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
          <ScoreBadge latest={latest} />
          <Section id="breakdown" title="Score breakdown">
            <FactorTable latest={latest} />
            <Link href="/methodology#scores" className={`self-start ${LINK}`}>
              How this score works
            </Link>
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
            <RecentTable points={state.points} />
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
