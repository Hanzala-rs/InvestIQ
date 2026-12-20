"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { STALE, daysAgo, fmtDate, getJson } from "../market/ui";
import {
  BAND_CLASS,
  LINK,
  LOAD_ERROR,
  REVIEW,
  band,
  type SectorScores,
} from "./bands";

function Heatmap({ ruleVersion }: { ruleVersion: string }) {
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
  if (state === "loading") return <p role="status">Loading sector scores…</p>;
  if (state === "none") return <p>No sector scores yet.</p>;
  if (state === "error") return <p role="alert">{LOAD_ERROR}</p>;
  return (
    <section aria-labelledby="heatmap" className="flex flex-col gap-3">
      <h2 id="heatmap" className="text-neutral-700 dark:text-neutral-300">
        Sector scores, as of {fmtDate(state.date)}
        {daysAgo(state.date) > 3 ? STALE : ""}
      </h2>
      <Link href="/methodology#bands" className={`self-start ${LINK}`}>
        How the bands work
      </Link>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {state.items.map((s) => {
          const b = band(s.total);
          return (
            <li key={s.sector_id}>
              <Link
                href={`/sectors/${s.sector_id}`}
                className={`flex h-full flex-col gap-1 rounded-md p-3 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300 ${BAND_CLASS[b]}`}
              >
                <span className="font-semibold break-words">{s.name}</span>
                <span>
                  {s.total.toFixed(1)} · {b}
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
  return ruleVersion ? <Heatmap ruleVersion={ruleVersion} /> : <p>{REVIEW}</p>;
}
