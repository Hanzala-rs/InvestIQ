"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { DAY, Section, Table, daysAgo, fmtDate, getJson, todayPkt } from "./ui";
import { title } from "../text";

type Point = {
  period: string;
  release_date: string;
  value: number;
  unit: string;
};
type Macro = { points: Point[] };
type SectorScores = {
  date: string;
  items: {
    sector_id: number;
    name: string;
    total: number;
    rule_version: string;
  }[];
};
type Move = { name: string; total: number; change: number | null };
// "first" = no earlier run (404); "error" = the earlier run failed to load.
type Prev = "ok" | "first" | "error" | "nomatch";

const SERIES = [
  ["SBP_POLICY_RATE", "policyRate"],
  ["PBS_CPI_INDEX", "cpiIndex"],
  ["SBP_USDPKR", "usdPkr"],
  ["SBP_FX_RESERVES", "fxReserves"],
] as const;
type T = (key: string) => string;
const num = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 });

function fmtChange(t: T, diff: number, fmt: (n: number) => string) {
  const shown = fmt(Math.abs(diff));
  // Judge direction on the shown value, so 0.04 at 1 decimal reads "0.0 no change".
  const d = /[1-9]/.test(shown) ? diff : 0;
  const word = t(d > 0 ? "up" : d < 0 ? "down" : "noChange");
  const sign = d > 0 ? "+" : d < 0 ? "−" : "";
  return `${sign}${shown} ${word}`;
}

function macroRow(
  t: T,
  stale: string,
  label: string,
  m: Macro | null | "error",
): string[] {
  if (m === "error") return [label, t("couldntLoad"), "—", "—", "—"];
  const last = m?.points.at(-1);
  if (!last) return [label, t("notReleased"), "—", "—", "—"];
  const pts = m!.points;
  const prev = pts.at(-2);
  return [
    label,
    `${num.format(last.value)} ${last.unit}`,
    prev ? fmtChange(t, last.value - prev.value, (n) => num.format(n)) : "—",
    fmtDate(last.period),
    fmtDate(last.release_date) + (daysAgo(last.release_date) > 60 ? stale : ""),
  ];
}

function KeyMacro() {
  const t = useTranslations("Market");
  const c = useTranslations("Common");
  const [rows, setRows] = useState<
    (Macro | null | "error")[] | "loading" | "error"
  >("loading");
  useEffect(() => {
    Promise.allSettled(
      SERIES.map(([id]) => getJson<Macro>(`/api/macro/${id}`)),
    ).then((res) =>
      setRows(
        res.every((r) => r.status === "rejected")
          ? "error"
          : res.map((r) => (r.status === "fulfilled" ? r.value : "error")),
      ),
    );
  }, []);
  if (rows === "loading")
    return (
      <p role="status" className="text-sm text-muted">
        {t("loadingMacro")}
      </p>
    );
  if (rows === "error")
    return (
      <p
        role="alert"
        className="rounded-xl bg-head-soft px-4 py-3 text-sm text-head"
      >
        {t("macroError")}
      </p>
    );
  return (
    <Table
      caption={t("macroCaption", { date: fmtDate(todayPkt()) })}
      head={[
        c("indicator"),
        t("latest"),
        t("change"),
        t("period"),
        t("released"),
      ]}
      rows={SERIES.map(([, key], i) =>
        macroRow(t, c("stale"), t(key), rows[i]),
      )}
      mobileHidden={3}
    />
  );
}

function SectorMoves({ ruleVersion }: { ruleVersion: string }) {
  const t = useTranslations("Market");
  const c = useTranslations("Common");
  const [state, setState] = useState<
    { date: string; moves: Move[]; prev: Prev } | "loading" | "none" | "error"
  >("loading");
  useEffect(() => {
    const rv = `rule_version=${encodeURIComponent(ruleVersion)}`;
    // Defensive: never mix rule versions, even if the API returns extra rows.
    const only = (s: SectorScores | null) =>
      s?.items.filter((i) => i.rule_version === ruleVersion);
    (async () => {
      const latest = await getJson<SectorScores>(`/api/scores/sectors?${rv}`);
      const items = only(latest);
      if (!latest || !items?.length) return setState("none");
      const prevDate = new Date(Date.parse(latest.date) - DAY)
        .toISOString()
        .slice(0, 10);
      const earlier = await getJson<SectorScores>(
        `/api/scores/sectors?date=${prevDate}&${rv}`,
      ).then(
        (d) => d ?? ("first" as const),
        () => "error" as const,
      );
      const before = new Map(
        (typeof earlier === "string" ? [] : (only(earlier) ?? [])).map((s) => [
          s.sector_id,
          s.total,
        ]),
      );
      // No shared sector with the earlier run: nothing to compare, so don't rank.
      const prev: Prev =
        typeof earlier === "string"
          ? earlier
          : items.some((s) => before.has(s.sector_id))
            ? "ok"
            : "nomatch";
      if (prev !== "ok") {
        const byName = items
          .map((s) => ({ name: title(s.name), total: s.total, change: null }))
          .sort((a, b) => a.name.localeCompare(b.name));
        return setState({ date: latest.date, moves: byName, prev });
      }
      const moves = items
        .map((s) => {
          const p = before.get(s.sector_id);
          return {
            name: title(s.name),
            total: s.total,
            change: p === undefined ? null : s.total - p,
          };
        })
        .sort(
          (a, b) =>
            (b.change === null ? -1 : Math.abs(b.change)) -
            (a.change === null ? -1 : Math.abs(a.change)),
        )
        .slice(0, 5);
      setState({ date: latest.date, moves, prev });
    })().catch(() => setState("error"));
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
  const asOf =
    t("asOf", { date: fmtDate(state.date) }) +
    (daysAgo(state.date) > 3 ? c("stale") : "");
  if (state.prev !== "ok")
    return (
      <>
        {state.prev === "first" ? (
          <p>{t("firstRun")}</p>
        ) : state.prev === "nomatch" ? (
          <p>{t("noMatch")}</p>
        ) : (
          <p
            role="alert"
            className="rounded-xl bg-head-soft px-4 py-3 text-sm text-head"
          >
            {t("prevError")}
          </p>
        )}
        <Table
          caption={t("scoresCaption", { asOf })}
          head={[c("sector"), c("score")]}
          rows={state.moves.map((m) => [m.name, m.total.toFixed(1)])}
        />
      </>
    );
  return (
    <Table
      caption={t("movesCaption", { asOf })}
      head={[c("sector"), c("score"), t("change")]}
      rows={state.moves.map((m) => [
        m.name,
        m.total.toFixed(1),
        m.change === null ? "—" : fmtChange(t, m.change, (n) => n.toFixed(1)),
      ])}
    />
  );
}

export default function MarketOverview({
  ruleVersion,
}: {
  ruleVersion?: string; // set only when scores are public; the approved rule version
}) {
  const t = useTranslations("Market");
  const c = useTranslations("Common");
  return (
    <div className="flex flex-col gap-6">
      <Section id="kse100" title="KSE-100">
        {/* shortcut: no index feed yet (no scraping), wire it when the licensed PSX feed lands (P2.5). */}
        <p className="text-muted">{t("kse100Pending")}</p>
      </Section>
      <Section id="macro" title={t("keyMacro")}>
        <KeyMacro />
      </Section>
      <Section id="sectors" title={t("sectorMoves")}>
        {ruleVersion ? (
          <SectorMoves ruleVersion={ruleVersion} />
        ) : (
          <p className="text-muted">{c("sectorReview")}</p>
        )}
      </Section>
    </div>
  );
}
