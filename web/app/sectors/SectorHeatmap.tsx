"use client";

import { title } from "../dashboard/data";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { daysAgo, fmtDate, getJson } from "../market/ui";
import { BAND_CLASS, LINK, band, type SectorScores } from "./bands";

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
    return <p role="status">{c("loadingSectorScores")}</p>;
  if (state === "none") return <p>{c("noSectorScores")}</p>;
  if (state === "error") return <p role="alert">{c("sectorScoresError")}</p>;
  return (
    <section aria-labelledby="heatmap" className="flex flex-col gap-3">
      <h2 id="heatmap" className="text-neutral-700 dark:text-neutral-300">
        {t("heatmapHeading", { date: fmtDate(state.date) })}
        {daysAgo(state.date) > 3 ? c("stale") : ""}
      </h2>
      <Link href="/methodology#bands" className={`self-start ${LINK}`}>
        {t("howBands")}
      </Link>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {state.items.map((s) => {
          const b = band(s.total);
          return (
            <li key={s.sector_id}>
              <Link
                href={`/sectors/${s.sector_id}`}
                data-band={b}
                className={`tile flex h-full flex-col justify-between gap-3 rounded-xl p-3 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300 ${BAND_CLASS[b]}`}
              >
                <span className="font-semibold break-words">
                  {title(s.name)}
                </span>
                <span className="flex flex-wrap items-center gap-1 text-xs">
                  <strong className="text-lg">{s.total.toFixed(1)}</strong> ·{" "}
                  {b}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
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
    <p>{c("sectorReview")}</p>
  );
}
