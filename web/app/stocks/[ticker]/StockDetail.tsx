"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  DAY,
  STALE,
  Section,
  Table,
  daysAgo,
  fmtDate,
  getJson,
  todayPkt,
} from "../../market/ui";
import { LINK } from "../../sectors/bands";
import {
  FactorTable,
  RecentTable,
  ScoreBadge,
  type Point,
} from "../../sectors/scores";
import WatchButton from "../../watchlist/WatchButton";

type Stock = {
  ticker: string;
  name: string;
  sector_id: number;
  is_shariah: boolean;
};
type Price = { date: string; close: number; volume: number };
type Flow = { date: string; investor_type: string; net_usd: number };
// "loading" | "error" | null (404) | data
type Load<T> = "loading" | "error" | T | null;

const ERROR = "Couldn't load this section. Refresh to try again.";
const num = (n: number, digits = 0) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

function useJson<T>(url: string | null): Load<T> {
  const [state, setState] = useState<Load<T>>("loading");
  useEffect(() => {
    if (!url) return;
    getJson<T>(url)
      .then(setState)
      .catch(() => setState("error"));
  }, [url]);
  return state;
}

function Status({ state, loading }: { state: unknown; loading: string }) {
  if (state === "loading") return <p role="status">{loading}</p>;
  return <p role="alert">{ERROR}</p>;
}

function Chart({ prices }: { prices: Price[] }) {
  const closes = prices.map((p) => p.close);
  const [lo, hi] = [Math.min(...closes), Math.max(...closes)];
  const x = (i: number) =>
    prices.length > 1 ? (i / (prices.length - 1)) * 300 : 150;
  const y = (c: number) => (hi === lo ? 50 : 95 - ((c - lo) / (hi - lo)) * 90);
  const first = prices[0];
  const last = prices[prices.length - 1];
  return (
    <svg
      role="img"
      aria-label={`Closing price from ${num(first.close, 2)} on ${fmtDate(first.date)} to ${num(last.close, 2)} on ${fmtDate(last.date)}`}
      viewBox="0 0 300 100"
      preserveAspectRatio="none"
      className="h-40 w-full text-blue-800 dark:text-blue-300"
    >
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        points={closes.map((c, i) => `${x(i)},${y(c)}`).join(" ")}
      />
    </svg>
  );
}

function Prices({ ticker }: { ticker: string }) {
  const end = todayPkt();
  const start = new Date(Date.parse(end) - 90 * DAY).toISOString().slice(0, 10);
  const state = useJson<Price[]>(
    `/api/stocks/${encodeURIComponent(ticker)}/prices?start=${start}&end=${end}`,
  );
  if (state === "loading" || state === "error")
    return <Status state={state} loading="Loading prices…" />;
  if (!state?.length)
    return (
      <p>
        No price data yet. Prices appear once the licensed feed is connected.
      </p>
    );
  const prices = [...state].sort((a, b) => a.date.localeCompare(b.date));
  const last = prices[prices.length - 1].date;
  return (
    <>
      <p className="text-neutral-700 dark:text-neutral-300">
        Daily closes, as of {fmtDate(last)}
        {daysAgo(last) > 5 ? STALE : ""}
      </p>
      <Chart prices={prices} />
      <details>
        <summary className="cursor-pointer">Price data as a table</summary>
        <Table
          caption={`Daily closes, as of ${fmtDate(last)}`}
          head={["Date", "Close", "Volume"]}
          rows={prices.map((p) => [
            fmtDate(p.date),
            num(p.close, 2),
            num(p.volume),
          ])}
        />
      </details>
    </>
  );
}

function Scores({
  ticker,
  ruleVersion,
}: {
  ticker: string;
  ruleVersion: string;
}) {
  const state = useJson<Point[]>(
    `/api/stocks/${encodeURIComponent(ticker)}/scores?rule_version=${encodeURIComponent(ruleVersion)}&limit=30`,
  );
  if (state === "loading" || state === "error")
    return <Status state={state} loading="Loading stock scores…" />;
  if (!state?.length) return <p>No stock scores yet.</p>;
  return (
    <>
      <ScoreBadge latest={state[0]} />
      <FactorTable latest={state[0]} />
      <h3 className="text-lg font-semibold">Recent scores</h3>
      <RecentTable points={state} />
    </>
  );
}

function Flows({ sectorId }: { sectorId: number }) {
  const state = useJson<Flow[]>(`/api/sectors/${sectorId}/flows?days=30`);
  if (state === "loading" || state === "error")
    return <Status state={state} loading="Loading flows…" />;
  if (!state?.length) return <p>No flow data yet.</p>;
  const sums = new Map<string, number>();
  for (const f of state)
    sums.set(f.investor_type, (sums.get(f.investor_type) ?? 0) + f.net_usd);
  const latest = state.reduce((d, f) => (f.date > d ? f.date : d), "");
  return (
    <Table
      caption={`Net flows into the sector, as of ${fmtDate(latest)}`}
      head={["Investor type", "Net flow (USD), 30 days"]}
      rows={[...sums].map(([type, v]) => [
        type.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()),
        `${v > 0 ? "+" : v < 0 ? "−" : ""}${num(Math.abs(v))} · ${v > 0 ? "inflow" : v < 0 ? "outflow" : "flat"}`,
      ])}
    />
  );
}

export default function StockDetail({
  ticker,
  ruleVersion,
}: {
  ticker: string;
  ruleVersion?: string;
}) {
  const stock = useJson<Stock>(`/api/stocks/${encodeURIComponent(ticker)}`);
  if (stock === "loading" || stock === "error")
    return <Status state={stock} loading="Loading stock…" />;
  if (!stock)
    return (
      <>
        <h1 className="text-3xl font-bold tracking-tight">Stock not found.</h1>
        <p>
          <Link href="/sectors" className={LINK}>
            Browse sectors
          </Link>
        </p>
      </>
    );
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight">{stock.name}</h1>
        <p className="text-neutral-700 dark:text-neutral-300">
          {stock.ticker} ·{" "}
          <Link href={`/sectors/${stock.sector_id}`} className={LINK}>
            Sector
          </Link>
          {stock.is_shariah ? " · Shariah-compliant" : ""}
        </p>
        <WatchButton ticker={stock.ticker} />
      </div>
      <Section id="price" title="Price">
        <Prices ticker={stock.ticker} />
      </Section>
      <Section id="score" title="Score breakdown">
        {ruleVersion ? (
          <Scores ticker={stock.ticker} ruleVersion={ruleVersion} />
        ) : (
          <p>Stock scores will appear here after the methodology review.</p>
        )}
        <Link href="/methodology#scores" className={`self-start ${LINK}`}>
          How this score works
        </Link>
      </Section>
      <Section id="valuation" title="Valuation">
        {/* shortcut: no fundamentals source yet; wire when one is licensed. */}
        <p>
          Valuation figures (P/E, dividend yield) will appear once a
          fundamentals data source is connected.
        </p>
      </Section>
      <Section id="flows" title="Sector flows">
        <Flows sectorId={stock.sector_id} />
      </Section>
    </>
  );
}
