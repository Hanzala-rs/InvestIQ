"use client";

import { useEffect, useState, type ReactNode } from "react";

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
  ["SBP_POLICY_RATE", "Policy rate"],
  ["PBS_CPI_INDEX", "CPI index"],
  ["SBP_USDPKR", "USD/PKR"],
  ["SBP_FX_RESERVES", "FX reserves"],
] as const;
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const DAY = 86_400_000;
const STALE = " (may be out of date)";
const num = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 });

const todayPkt = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(
    new Date(),
  );
const daysAgo = (iso: string) =>
  (Date.parse(todayPkt()) - Date.parse(iso)) / DAY;
// yyyy-mm-dd -> d MMM yyyy, built by hand so every locale/ICU prints the same text
function fmtDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
function fmtChange(diff: number, fmt: (n: number) => string) {
  const shown = fmt(Math.abs(diff));
  // Judge direction on the shown value, so 0.04 at 1 decimal reads "0.0 no change".
  const d = /[1-9]/.test(shown) ? diff : 0;
  const word = d > 0 ? "up" : d < 0 ? "down" : "no change";
  const sign = d > 0 ? "+" : d < 0 ? "−" : "";
  return `${sign}${shown} ${word}`;
}

// null = 404 (nothing published yet); throws on any other failure.
async function getJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return (await res.json()) as T;
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Table({
  caption,
  head,
  rows,
  mobileHidden = -1,
}: {
  caption: string;
  head: string[];
  rows: string[][];
  mobileHidden?: number; // column index hidden below 640px so the table fits 360px
}) {
  const hide = (i: number) =>
    i === mobileHidden ? " hidden sm:table-cell" : "";
  const cell = "border-b border-neutral-200 px-2 py-2 dark:border-neutral-700";
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="mb-2 text-left text-neutral-700 dark:text-neutral-300">
          {caption}
        </caption>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th
                key={h}
                scope="col"
                className={`${cell} font-semibold${hide(i)}`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([first, ...rest]) => (
            <tr key={first}>
              <th scope="row" className={`${cell} font-medium`}>
                {first}
              </th>
              {rest.map((v, i) => (
                <td key={i} className={`${cell}${hide(i + 1)}`}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function macroRow(label: string, m: Macro | null | "error"): string[] {
  if (m === "error") return [label, "Couldn't load", "—", "—", "—"];
  const last = m?.points.at(-1);
  if (!last) return [label, "Not released yet", "—", "—", "—"];
  const pts = m!.points;
  const prev = pts.at(-2);
  return [
    label,
    `${num.format(last.value)} ${last.unit}`,
    prev ? fmtChange(last.value - prev.value, (n) => num.format(n)) : "—",
    fmtDate(last.period),
    fmtDate(last.release_date) + (daysAgo(last.release_date) > 60 ? STALE : ""),
  ];
}

function KeyMacro() {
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
  if (rows === "loading") return <p role="status">Loading macro data…</p>;
  if (rows === "error")
    return (
      <p role="alert">Couldn&apos;t load macro data. Refresh to try again.</p>
    );
  return (
    <Table
      caption={`Latest released values, as of ${fmtDate(todayPkt())}`}
      head={["Indicator", "Latest", "Change", "Period", "Released"]}
      rows={SERIES.map(([, label], i) => macroRow(label, rows[i]))}
      mobileHidden={3}
    />
  );
}

function SectorMoves({ ruleVersion }: { ruleVersion: string }) {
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
          .map((s) => ({ name: s.name, total: s.total, change: null }))
          .sort((a, b) => a.name.localeCompare(b.name));
        return setState({ date: latest.date, moves: byName, prev });
      }
      const moves = items
        .map((s) => {
          const p = before.get(s.sector_id);
          return {
            name: s.name,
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
  if (state === "loading") return <p role="status">Loading sector scores…</p>;
  if (state === "none") return <p>No sector scores yet.</p>;
  if (state === "error")
    return (
      <p role="alert">
        Couldn&apos;t load sector scores. Refresh to try again.
      </p>
    );
  const asOf = `as of ${fmtDate(state.date)}${daysAgo(state.date) > 3 ? STALE : ""}`;
  if (state.prev !== "ok")
    return (
      <>
        {state.prev === "first" ? (
          <p>No earlier run to compare with yet.</p>
        ) : state.prev === "nomatch" ? (
          <p>No sectors match the earlier run, so changes aren&apos;t shown.</p>
        ) : (
          <p role="alert">
            Couldn&apos;t load the earlier run, so changes aren&apos;t shown.
            Refresh to try again.
          </p>
        )}
        <Table
          caption={`Sector scores, ${asOf}`}
          head={["Sector", "Score"]}
          rows={state.moves.map((m) => [m.name, m.total.toFixed(1)])}
        />
      </>
    );
  return (
    <Table
      caption={`Biggest score changes, ${asOf}`}
      head={["Sector", "Score", "Change"]}
      rows={state.moves.map((m) => [
        m.name,
        m.total.toFixed(1),
        m.change === null ? "—" : fmtChange(m.change, (n) => n.toFixed(1)),
      ])}
    />
  );
}

export default function MarketOverview({
  ruleVersion,
}: {
  ruleVersion?: string; // set only when scores are public; the approved rule version
}) {
  return (
    <div className="flex flex-col gap-8">
      <Section id="kse100" title="KSE-100">
        {/* shortcut: no index feed yet (no scraping), wire it when the licensed PSX feed lands (P2.5). */}
        <p>KSE-100 data will appear once a licensed price feed is connected.</p>
      </Section>
      <Section id="macro" title="Key macro">
        <KeyMacro />
      </Section>
      <Section id="sectors" title="Sector moves">
        {ruleVersion ? (
          <SectorMoves ruleVersion={ruleVersion} />
        ) : (
          <p>Sector scores will appear here after the methodology review.</p>
        )}
      </Section>
    </div>
  );
}
