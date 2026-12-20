"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { fmtDate, getJson } from "../market/ui";
import { BAND_CLASS } from "../sectors/bands";

type Result = "hit" | "miss" | "neutral" | "pending";
type Data = {
  summary: {
    count: number;
    hits: number;
    misses: number;
    hit_rate: number | null;
    avg_return: number | null;
  };
  items: {
    created_at: string;
    entity: string;
    signal: string;
    score: number;
    outcome: number | null;
    result: Result;
  }[];
};

const HORIZONS = ["1m", "3m", "6m"] as const;
// Result word is always shown; colour only backs it up.
const RESULT_CLASS: Record<Result, string> = {
  hit: BAND_CLASS.Tailwind,
  miss: BAND_CLASS.Headwind,
  neutral: BAND_CLASS.Neutral,
  pending: BAND_CLASS.Neutral,
};
const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300";
const cell = "border-b border-neutral-200 px-2 py-2 dark:border-neutral-700";
const pkt = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(
    new Date(iso),
  );
const pct = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;

function Body({ ruleVersion }: { ruleVersion: string }) {
  const t = useTranslations("TrackRecord");
  const [horizon, setHorizon] = useState<(typeof HORIZONS)[number]>("3m");
  const [state, setState] = useState<Data | "loading" | "error">("loading");
  useEffect(() => {
    getJson<Data>(
      `/api/track-record?rule_version=${encodeURIComponent(ruleVersion)}&horizon=${horizon}`,
    )
      .then((d) => setState(d ?? "error"))
      .catch(() => setState("error"));
  }, [ruleVersion, horizon]);

  const s = typeof state === "object" ? state.summary : null;
  return (
    <div className="flex flex-col gap-6">
      <div role="group" aria-label={t("horizon")} className="flex gap-2">
        {HORIZONS.map((h) => (
          <button
            key={h}
            type="button"
            aria-pressed={h === horizon}
            onClick={() => {
              setState("loading");
              setHorizon(h);
            }}
            className={`rounded-md border border-neutral-400 px-3 py-2 aria-pressed:bg-neutral-900 aria-pressed:text-white dark:border-neutral-500 dark:aria-pressed:bg-neutral-100 dark:aria-pressed:text-neutral-950 ${focus}`}
          >
            {t(`h${h}`)}
          </button>
        ))}
      </div>
      {state === "loading" && <p role="status">{t("loading")}</p>}
      {state === "error" && <p role="alert">{t("error")}</p>}
      {s && s.count === 0 && <p>{t("empty")}</p>}
      {s && s.count > 0 && typeof state === "object" && (
        <>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              [
                t("hitRate"),
                s.hit_rate === null ? "—" : `${Math.round(s.hit_rate * 100)}%`,
                t("hitsOf", { hits: s.hits, total: s.hits + s.misses }),
              ],
              [t("misses"), String(s.misses), t("missesNote")],
              [
                t("avgReturn"),
                s.avg_return === null ? "—" : pct(s.avg_return),
                t("signals", { count: s.count }),
              ],
            ].map(([k, v, note]) => (
              <div
                key={k}
                className="rounded-md border border-neutral-200 p-3 dark:border-neutral-700"
              >
                <dt className="text-sm text-neutral-700 dark:text-neutral-300">
                  {k}
                </dt>
                <dd className="text-2xl font-semibold">{v}</dd>
                <dd className="text-sm text-neutral-700 dark:text-neutral-300">
                  {note}
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-sm">{t("definition")}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="mb-2 text-left text-neutral-700 dark:text-neutral-300">
                {t("caption", { horizon: t(`h${horizon}`) })}
              </caption>
              <thead>
                <tr>
                  {[
                    t("date"),
                    t("entity"),
                    t("signal"),
                    t("outcome"),
                    t("result"),
                  ].map((h, i) => (
                    <th
                      key={h}
                      scope="col"
                      className={`${cell} font-semibold${i === 0 ? " hidden sm:table-cell" : ""}`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {state.items.map((i, n) => (
                  <tr key={n}>
                    <td className={`${cell} hidden sm:table-cell`}>
                      {fmtDate(pkt(i.created_at))}
                    </td>
                    <th scope="row" className={`${cell} font-medium`}>
                      {i.entity}
                    </th>
                    <td className={cell}>
                      {t(i.signal)} ({i.score.toFixed(1)})
                    </td>
                    <td className={cell}>
                      {i.outcome === null ? "—" : pct(i.outcome)}
                    </td>
                    <td className={cell}>
                      <span
                        className={`rounded px-2 py-0.5 font-medium ${RESULT_CLASS[i.result]}`}
                      >
                        {t(`r_${i.result}`)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export default function TrackRecord({ ruleVersion }: { ruleVersion?: string }) {
  const t = useTranslations("TrackRecord");
  return ruleVersion ? (
    <Body ruleVersion={ruleVersion} />
  ) : (
    <p>{t("review")}</p>
  );
}
