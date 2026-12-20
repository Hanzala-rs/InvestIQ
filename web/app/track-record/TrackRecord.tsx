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
      <div
        role="group"
        aria-label={t("horizon")}
        className="flex self-start rounded-full border border-line p-0.5"
      >
        {HORIZONS.map((h) => (
          <button
            key={h}
            type="button"
            aria-pressed={h === horizon}
            className="min-h-11 rounded-full px-4 text-sm font-medium text-muted transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-card"
            onClick={() => {
              setState("loading");
              setHorizon(h);
            }}
          >
            {t(`h${h}`)}
          </button>
        ))}
      </div>
      {state === "loading" && (
        <p role="status" className="text-sm text-muted">
          {t("loading")}
        </p>
      )}
      {state === "error" && (
        <p
          role="alert"
          className="rounded-xl bg-head-soft px-4 py-3 text-sm text-head"
        >
          {t("error")}
        </p>
      )}
      {s && s.count === 0 && <p className="iq-card text-muted">{t("empty")}</p>}
      {s && s.count > 0 && typeof state === "object" && (
        <>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
              <div key={k} className="iq-card flex flex-col gap-1">
                <dt className="iq-eyebrow">{k}</dt>
                <dd className="iq-num text-3xl font-semibold tracking-tight">
                  {v}
                </dd>
                <dd className="text-sm text-muted">{note}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-muted">{t("definition")}</p>
          <div className="iq-card overflow-x-auto max-sm:px-3">
            <table className="iq-table max-sm:[&_td]:px-2 max-sm:[&_th]:px-2">
              <caption className="mb-2 text-left text-sm text-muted">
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
                      className={i === 0 ? "hidden sm:table-cell" : undefined}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {state.items.map((i, n) => (
                  <tr key={n}>
                    <td className="iq-num hidden sm:table-cell">
                      {fmtDate(pkt(i.created_at))}
                    </td>
                    <th scope="row" className="font-medium">
                      {i.entity.replace(/_/g, " ")}
                    </th>
                    <td className="iq-num">
                      {t(i.signal)} ({i.score.toFixed(1)})
                    </td>
                    <td className="iq-num">
                      {i.outcome === null ? "—" : pct(i.outcome)}
                    </td>
                    <td>
                      <span
                        className={`iq-chip font-medium ${RESULT_CLASS[i.result]}`}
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
    <p className="iq-card text-muted">{t("review")}</p>
  );
}
