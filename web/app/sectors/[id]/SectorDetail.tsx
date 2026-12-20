"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Section, Table, fmtDate, getJson } from "../../market/ui";
import { LINK } from "../bands";
import Explanation from "../Explanation";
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

function driverRow(noData: (reason: string) => string, d: Driver): string[] {
  const label = SIGNALS[d.signal] ?? d.signal;
  if (d.missing) return [label, "—", noData(d.missing), "—"];
  const month = d.as_of_month ? fmtDate(`${d.as_of_month}-01`).slice(2) : "—";
  return [label, cap(d.direction ?? "—"), signed(d.contribution ?? 0), month];
}

function Detail({ id, ruleVersion }: { id: string; ruleVersion: string }) {
  const t = useTranslations("Sectors");
  const c = useTranslations("Common");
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
  if (state === "loading")
    return <p role="status">{c("loadingSectorScores")}</p>;
  if (state === "error") return <p role="alert">{c("sectorScoresError")}</p>;
  if (state === "notfound")
    return (
      <>
        <h1 className="text-3xl font-bold tracking-tight">{t("notFound")}</h1>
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
        <p>{c("noSectorScores")}</p>
      ) : (
        <>
          <ScoreBadge latest={latest} />
          <Section id="breakdown" title={c("scoreBreakdown")}>
            <FactorTable latest={latest} />
            <Explanation kind="sector" subject={id} ruleVersion={ruleVersion} />
            <Link href="/methodology#scores" className={`self-start ${LINK}`}>
              {c("howThisScore")}
            </Link>
          </Section>
          <Section id="drivers" title={t("macroDrivers")}>
            {Object.keys(macro).length ? (
              <Table
                caption={t("driversCaption", { date: fmtDate(latest.date) })}
                head={[
                  c("indicator"),
                  c("effect"),
                  t("contribution"),
                  t("dataMonth"),
                ]}
                rows={Object.values(macro).map((d) =>
                  driverRow((reason) => t("noData", { reason }), d),
                )}
                mobileHidden={3}
              />
            ) : (
              <p>{t("noDrivers")}</p>
            )}
          </Section>
          {/* shortcut: table only, no chart; add a line chart when charting lands. */}
          <Section id="recent" title={c("recentScores")}>
            <RecentTable points={state.points} />
          </Section>
        </>
      )}
    </>
  );
}

function BackLink() {
  const t = useTranslations("Sectors");
  return (
    <p>
      <Link href="/sectors" className={LINK}>
        {t("back")}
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
  const c = useTranslations("Common");
  if (ruleVersion) return <Detail id={id} ruleVersion={ruleVersion} />;
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">{c("sector")}</h1>
      <p>{c("sectorReview")}</p>
    </>
  );
}
