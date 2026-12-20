"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { getJson, Table } from "../market/ui";
import { title } from "../text";

type SimData = {
  rule_version: string;
  items: {
    sector_id: number;
    name: string;
    base_total: number;
    simulated_total: number;
    delta: number;
    base_band: string;
    simulated_band: string;
  }[];
};

const STEPS = Array.from({ length: 25 }, (_, i) => 300 - i * 25); // +300 … −300 bp
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const signed = (n: number, digits = 1) =>
  `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(digits)}`;

function Sim({ ruleVersion }: { ruleVersion: string }) {
  const t = useTranslations("Simulator");
  const c = useTranslations("Common");
  const [bp, setBp] = useState(-100);
  const [state, setState] = useState<SimData | "loading" | "none" | "error">(
    "loading",
  );
  useEffect(() => {
    let live = true; // drop a slower reply for an older choice
    getJson<SimData>(
      `/api/simulate/policy-rate?change_bp=${bp}&rule_version=${encodeURIComponent(ruleVersion)}`,
    )
      .then((s) => {
        if (live)
          setState(
            s && s.rule_version === ruleVersion && s.items.length ? s : "none",
          );
      })
      .catch(() => live && setState("error"));
    return () => {
      live = false;
    };
  }, [bp, ruleVersion]);
  return (
    <>
      <div className="iq-card flex flex-col gap-3">
        <label className="flex flex-col gap-1 self-start">
          <span className="text-sm font-medium text-muted">
            {t("changeLabel")}
          </span>
          <select
            value={bp}
            onChange={(e) => {
              setState("loading");
              setBp(Number(e.target.value));
            }}
            className="min-h-11 rounded-lg border border-line bg-card px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300"
          >
            {STEPS.map((s) => (
              <option key={s} value={s}>
                {t("option", { pp: signed(s / 100, 2) })}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-muted">{t("note")}</p>
      </div>
      {state === "loading" ? (
        <p role="status" className="text-sm text-muted">
          {c("loadingSectorScores")}
        </p>
      ) : state === "none" ? (
        <p className="iq-card text-muted">{c("noSectorScores")}</p>
      ) : state === "error" ? (
        <p
          role="alert"
          className="rounded-xl bg-head-soft px-4 py-3 text-sm text-head"
        >
          {c("sectorScoresError")}
        </p>
      ) : (
        <div className="iq-card">
          <Table
            caption={t("caption", { pp: signed(bp / 100, 2) })}
            head={[c("sector"), t("now"), t("whatIf"), t("change"), c("band")]}
            mobileHidden={1}
            rows={state.items.map((i) => [
              title(i.name),
              i.base_total.toFixed(1),
              i.simulated_total.toFixed(1),
              signed(i.delta),
              i.base_band === i.simulated_band
                ? t("bandSame", { band: cap(i.base_band) })
                : `${cap(i.base_band)} → ${cap(i.simulated_band)}`,
            ])}
          />
        </div>
      )}
    </>
  );
}

export default function Simulator({ ruleVersion }: { ruleVersion?: string }) {
  const c = useTranslations("Common");
  return ruleVersion ? (
    <Sim ruleVersion={ruleVersion} />
  ) : (
    <p className="iq-card text-muted">{c("sectorReview")}</p>
  );
}
