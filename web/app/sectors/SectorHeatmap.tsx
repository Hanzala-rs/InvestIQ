"use client";

import { title } from "../text";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { daysAgo, fmtDate, getJson } from "../market/ui";
import { LINK, band, type SectorScores } from "./bands";

// Five steps from strong headwind to strong tailwind, as on the dashboard; the band word is always shown too.
const SCALE = [
  [25, "bg-head text-card"],
  [40, "bg-head-soft text-head"],
  [60, "bg-neutral-soft text-ink"],
  [75, "bg-tail-soft text-tail"],
  [101, "bg-tail text-card"],
] as const;
const tone = (score: number) => SCALE.find(([max]) => score < max)![1];

function Heatmap({ ruleVersion }: { ruleVersion: string }) {
  const t = useTranslations("Sectors");
  const c = useTranslations("Common");
  const [state, setState] = useState<
    SectorScores | "loading" | "none" | "error"
  >("loading");
  useEffect(() => {
    getJson<SectorScores>(
      `/api/scores/sectors?rule_version=${encodeURIComponent(ruleVersion)}`,
    )
      .then((s) => {
        // Defensive: never mix rule versions, even if the API returns extra rows.
        const items =
          s?.items.filter((i) => i.rule_version === ruleVersion) ?? [];
        setState(s && items.length ? { date: s.date, items } : "none");
      })
      .catch(() => setState("error"));
  }, [ruleVersion]);
  if (state === "loading")
    return (
      <p role="status" className="text-sm text-muted">
        {c("loadingSectorScores")}
      </p>
    );
  if (state === "none")
    return <p className="text-muted">{c("noSectorScores")}</p>;
  if (state === "error")
    return (
      <p
        role="alert"
        className="rounded-xl bg-head-soft px-4 py-3 text-sm text-head"
      >
        {c("sectorScoresError")}
      </p>
    );
  return (
    <section aria-labelledby="heatmap" className="iq-card flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="heatmap" className="text-lg font-semibold">
          {t("heatmapHeading", { date: fmtDate(state.date) })}
          {daysAgo(state.date) > 3 ? c("stale") : ""}
        </h2>
        <Link href="/methodology#bands" className={`text-sm ${LINK}`}>
          {t("howBands")}
        </Link>
      </div>
      {/* Same tile look as the dashboard heatmap. */}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {state.items.map((s) => (
          <li key={s.sector_id} className="min-w-0">
            <Link
              href={`/sectors/${s.sector_id}`}
              data-band={band(s.total)}
              className={`flex h-full min-h-24 flex-col justify-between gap-3 rounded-xl p-3 transition-transform duration-200 ease-out motion-safe:hover:-translate-y-0.5 ${tone(s.total)}`}
            >
              <span className="text-sm leading-snug font-medium break-words">
                {title(s.name)}
              </span>
              <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="iq-num text-2xl font-semibold tracking-tight">
                  {s.total.toFixed(1)}
                </span>
                <span className="font-mono text-[11px] tracking-[0.08em] uppercase">
                  {band(s.total)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {SCALE.map(([max, cls], i) => (
          <span key={max} className={`iq-num rounded-chip px-2 py-0.5 ${cls}`}>
            {i ? SCALE[i - 1][0] : 0}–{Math.min(max, 100)}
          </span>
        ))}
      </div>
    </section>
  );
}

export default function SectorHeatmap({
  ruleVersion,
}: {
  ruleVersion?: string;
}) {
  const c = useTranslations("Common");
  return ruleVersion ? (
    <Heatmap ruleVersion={ruleVersion} />
  ) : (
    <p className="iq-card text-muted">{c("sectorReview")}</p>
  );
}
