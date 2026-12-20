"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  DAY,
  PageHeader,
  Section,
  Table,
  daysAgo,
  fmtDate,
  getJson,
  todayPkt,
} from "../../market/ui";
import Explanation from "../../sectors/Explanation";
import { LINK } from "../../sectors/bands";
import {
  FactorTable,
  RecentTable,
  ScoreBadge,
  type Point,
} from "../../sectors/scores";
import WatchButton from "../../watchlist/WatchButton";
import LivePrice from "./LivePrice";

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
  const t = useTranslations("Stock");
  if (state === "loading")
    return (
      <p role="status" className="text-sm text-muted">
        {loading}
      </p>
    );
  return (
    <p
      role="alert"
      className="rounded-xl bg-head-soft px-4 py-3 text-sm text-head"
    >
      {t("error")}
    </p>
  );
}

function Chart({ prices }: { prices: Price[] }) {
  const t = useTranslations("Stock");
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
      aria-label={t("chartLabel", {
        from: num(first.close, 2),
        fromDate: fmtDate(first.date),
        to: num(last.close, 2),
        toDate: fmtDate(last.date),
      })}
      viewBox="0 0 300 100"
      preserveAspectRatio="none"
      className="h-40 w-full text-accent"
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
  const t = useTranslations("Stock");
  const c = useTranslations("Common");
  const end = todayPkt();
  const start = new Date(Date.parse(end) - 90 * DAY).toISOString().slice(0, 10);
  const state = useJson<Price[]>(
    `/api/stocks/${encodeURIComponent(ticker)}/prices?start=${start}&end=${end}`,
  );
  if (state === "loading" || state === "error")
    return <Status state={state} loading={t("loadingPrices")} />;
  if (!state?.length) return <p className="text-muted">{t("noPrices")}</p>;
  const prices = [...state].sort((a, b) => a.date.localeCompare(b.date));
  const last = prices[prices.length - 1].date;
  return (
    <>
      <p className="text-sm text-muted">
        {t("dailyCloses", { date: fmtDate(last) })}
        {daysAgo(last) > 5 ? c("stale") : ""}
      </p>
      <Chart prices={prices} />
      <details>
        <summary className="cursor-pointer text-sm font-medium text-accent">
          {t("priceTable")}
        </summary>
        <Table
          caption={t("dailyCloses", { date: fmtDate(last) })}
          head={[c("date"), t("close"), t("volume")]}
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
  const t = useTranslations("Stock");
  const c = useTranslations("Common");
  const state = useJson<Point[]>(
    `/api/stocks/${encodeURIComponent(ticker)}/scores?rule_version=${encodeURIComponent(ruleVersion)}&limit=30`,
  );
  if (state === "loading" || state === "error")
    return <Status state={state} loading={t("loadingScores")} />;
  if (!state?.length) return <p className="text-muted">{t("noScores")}</p>;
  return (
    <>
      <ScoreBadge latest={state[0]} />
      <FactorTable latest={state[0]} />
      <h3 className="font-semibold">{c("recentScores")}</h3>
      <RecentTable points={state} />
    </>
  );
}

function Flows({ sectorId }: { sectorId: number }) {
  const t = useTranslations("Stock");
  const state = useJson<Flow[]>(`/api/sectors/${sectorId}/flows?days=30`);
  if (state === "loading" || state === "error")
    return <Status state={state} loading={t("loadingFlows")} />;
  if (!state?.length) return <p className="text-muted">{t("noFlows")}</p>;
  const sums = new Map<string, number>();
  for (const f of state)
    sums.set(f.investor_type, (sums.get(f.investor_type) ?? 0) + f.net_usd);
  const latest = state.reduce((d, f) => (f.date > d ? f.date : d), "");
  return (
    <Table
      caption={t("flowsCaption", { date: fmtDate(latest) })}
      head={[t("investorType"), t("netFlow")]}
      rows={[...sums].map(([type, v]) => [
        type.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()),
        `${v > 0 ? "+" : v < 0 ? "−" : ""}${num(Math.abs(v))} · ${t(v > 0 ? "inflow" : v < 0 ? "outflow" : "flat")}`,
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
  const t = useTranslations("Stock");
  const c = useTranslations("Common");
  const l = useTranslations("Live");
  const p = useTranslations("PageHead");
  const stock = useJson<Stock>(`/api/stocks/${encodeURIComponent(ticker)}`);
  if (stock === "loading" || stock === "error")
    return <Status state={stock} loading={t("loading")} />;
  if (!stock)
    return (
      <PageHeader eyebrow={p("markets")} title={t("notFound")}>
        <p>
          <Link href="/sectors" className={LINK}>
            {t("browse")}
          </Link>
        </p>
      </PageHeader>
    );
  return (
    <>
      <PageHeader eyebrow={p("markets")} title={stock.name}>
        <p className="text-muted">
          <span className="font-mono text-sm">{stock.ticker}</span> ·{" "}
          <Link href={`/sectors/${stock.sector_id}`} className={LINK}>
            {c("sector")}
          </Link>
          {stock.is_shariah ? ` · ${t("shariahCompliant")}` : ""}
        </p>
        <WatchButton ticker={stock.ticker} />
      </PageHeader>
      <Section id="price" title={t("price")}>
        <h3 className="font-semibold">{l("title")}</h3>
        <LivePrice ticker={stock.ticker} />
        <Prices ticker={stock.ticker} />
      </Section>
      <Section id="score" title={c("scoreBreakdown")}>
        {ruleVersion ? (
          <>
            <Scores ticker={stock.ticker} ruleVersion={ruleVersion} />
            <Explanation
              kind="stock"
              subject={stock.ticker}
              ruleVersion={ruleVersion}
            />
          </>
        ) : (
          <p className="text-muted">{t("review")}</p>
        )}
        <Link href="/methodology#scores" className={`self-start ${LINK}`}>
          {c("howThisScore")}
        </Link>
      </Section>
      <Section id="valuation" title={t("valuation")}>
        {/* shortcut: no fundamentals source yet; wire when one is licensed. */}
        <p className="text-muted">{t("valuationPending")}</p>
      </Section>
      <Section id="flows" title={t("flows")}>
        <Flows sectorId={stock.sector_id} />
      </Section>
    </>
  );
}
