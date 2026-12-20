"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { DAY, fmtDate, getJson, todayPkt } from "../market/ui";
import { LINK, band, type SectorScores } from "../sectors/bands";
import type { Point } from "../sectors/scores";
import type { CalEvent } from "../calendar/Calendar";
import LineChart, { type Series } from "./LineChart";
import {
  cpiYoy,
  movers,
  summary,
  title,
  type Hist,
  type MacroPoint,
} from "./data";

type Load<T> = "loading" | "error" | T;
type Item = { sector_id: number; name: string; total: number };
export type Sectors = { date: string; items: Item[]; hists: Hist[] } | null;
export type Macro = Record<
  "policy" | "cpi" | "usd",
  MacroPoint[] | null | "error"
>;

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300";
const MUTED = "text-sm text-neutral-600 dark:text-neutral-400";
const MACRO = [
  ["policy", "SBP_POLICY_RATE"],
  ["cpi", "PBS_CPI_INDEX"],
  ["usd", "SBP_USDPKR"],
] as const;
// Sign judged on the shown value, so -0.004 prints "0.0", not "−0.0".
const signed = (n: number, d = 1) => {
  const shown = Math.abs(n).toFixed(d);
  const sign = Number(shown) === 0 ? "" : n > 0 ? "+" : "−";
  return sign + shown;
};
const lastOf = <T,>(a: T[]) => a[a.length - 1];

// Five steps from strong headwind to strong tailwind; the band word is always shown too.
const SCALE = [
  [25, "bg-red-200 text-red-950 dark:bg-red-900 dark:text-red-50"],
  [40, "bg-red-50 text-red-950 dark:bg-red-950 dark:text-red-100"],
  [
    60,
    "bg-neutral-100 text-neutral-950 dark:bg-neutral-800 dark:text-neutral-50",
  ],
  [75, "bg-green-50 text-green-950 dark:bg-green-950 dark:text-green-100"],
  [101, "bg-green-200 text-green-950 dark:bg-green-900 dark:text-green-50"],
] as const;
const tone = (score: number) => SCALE.find(([max]) => score < max)![1];

function useLoad<T>(load: (() => Promise<T>) | null, key: string): Load<T> {
  const [state, setState] = useState<Load<T>>("loading");
  useEffect(() => {
    load?.()
      .then(setState)
      .catch(() => setState("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for load
  }, [key]);
  return state;
}

async function loadSectors(rv: string): Promise<Sectors> {
  const q = `rule_version=${encodeURIComponent(rv)}`;
  const latest = await getJson<SectorScores>(`/api/scores/sectors?${q}`);
  // Defensive: never mix rule versions, even if the API returns extra rows.
  const items = (latest?.items ?? [])
    .filter((i) => i.rule_version === rv)
    .map((i) => ({ ...i, name: title(i.name) }));
  if (!latest || !items.length) return null;
  const hists = await Promise.all(
    items.map(async (i) => {
      const pts = await getJson<Point[]>(
        `/api/sectors/${i.sector_id}/scores?${q}&limit=8`,
      ).catch(() => null);
      return {
        id: i.sector_id,
        name: i.name,
        points: (pts ?? [])
          .filter((p) => p.rule_version === rv)
          .map((p) => ({ date: p.date, total: p.total }))
          .reverse(),
      };
    }),
  );
  return { date: latest.date, items, hists };
}

async function loadMacro(): Promise<Macro> {
  const res = await Promise.all(
    MACRO.map(([, id]) =>
      getJson<{ points: MacroPoint[] }>(`/api/macro/${id}`).then(
        (m) => m?.points ?? null,
        () => "error" as const,
      ),
    ),
  );
  if (res.every((r) => r === "error")) throw new Error("macro");
  const [policy, cpi, usd] = res;
  return { policy, cpi: Array.isArray(cpi) ? cpiYoy(cpi) : cpi, usd };
}

function Card({
  id,
  title,
  note,
  action,
  className = "",
  children,
}: {
  id: string;
  title: string;
  note?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={`panel ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div>
          <h2 id={id} className="font-semibold">
            {title}
          </h2>
          {note && <p className={MUTED}>{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Skeleton({ rows = 3 }: { rows?: number }) {
  const t = useTranslations("Dashboard");
  return (
    <div role="status" className="flex flex-col gap-2">
      <span className="sr-only">{t("loading")}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="h-5 rounded bg-neutral-200 motion-safe:animate-pulse dark:bg-neutral-800"
          style={{ width: `${90 - i * 15}%` }}
        />
      ))}
    </div>
  );
}

// Loading / error / empty states shared by every card.
function States<T>({
  state,
  empty,
  rows,
  children,
}: {
  state: Load<T | null>;
  empty: string;
  rows?: number;
  children: (v: T) => ReactNode;
}) {
  const t = useTranslations("Dashboard");
  if (state === "loading") return <Skeleton rows={rows} />;
  if (state === "error")
    return (
      <p role="alert" className={MUTED}>
        {t("error")}
      </p>
    );
  if (state === null) return <p className={MUTED}>{empty}</p>;
  return <>{children(state)}</>;
}

function ViewAll({ href }: { href: string }) {
  const t = useTranslations("Dashboard");
  return (
    <Link href={href} className={`text-sm ${LINK}`}>
      {t("viewAll")}
    </Link>
  );
}

function Kpi({
  balance,
  trace,
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
  trace?: number[];
  balance?: number[];
}) {
  return (
    <div className="kpi">
      <dt className={MUTED}>{label}</dt>
      <dd className="text-2xl font-semibold tracking-tight tabular-nums">
        {value}
      </dd>
      <dd className="break-words">{note}</dd>
      {balance && (
        <dd aria-hidden className="splitbar">
          {balance.map((n, i) => (
            <span key={i} style={{ flex: n }} />
          ))}
        </dd>
      )}
      {trace && trace.length > 1 && (
        <dd aria-hidden className="spark">
          <svg viewBox="0 0 76 34">
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
              points={trace
                .map((v, i) =>
                  [
                    2 + (72 * i) / (trace.length - 1),
                    17 -
                      (13 * (2 * v - Math.min(...trace) - Math.max(...trace))) /
                        (Math.max(...trace) - Math.min(...trace) || 1),
                  ].join(","),
                )
                .join(" ")}
            />
          </svg>
        </dd>
      )}
    </div>
  );
}

export function Kpis({
  sectors,
  macro,
}: {
  sectors: Load<Sectors>;
  macro: Load<Macro>;
}) {
  const t = useTranslations("Dashboard");
  if (sectors === "loading" || macro === "loading")
    return (
      <div className="kpis">
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="h-28 rounded-xl bg-neutral-200 motion-safe:animate-pulse dark:bg-neutral-800"
          />
        ))}
        <span role="status" className="sr-only">
          {t("loading")}
        </span>
      </div>
    );
  const s =
    typeof sectors === "object" && sectors ? summary(sectors.items) : null;
  const na = typeof sectors === "string" ? t("error") : t("noData");
  const macroKpi = (key: "policy" | "cpi", label: string) => {
    const pts = typeof macro === "object" ? macro[key] : "error";
    if (!Array.isArray(pts) || !pts.length)
      return {
        label,
        value: "—",
        note: pts === "error" ? t("error") : t("noData"),
      };
    const last = lastOf(pts);
    const prev = pts[pts.length - 2];
    return {
      label,
      trace: pts.slice(-16).map((p) => p.value),
      value: `${last.value.toFixed(1)}%`,
      note: prev
        ? t("vsPrev", {
            change: signed(
              last.value - prev.value,
              Math.abs(last.value - prev.value) < 0.1 ? 2 : 1,
            ),
            date: fmtDate(prev.period),
          })
        : t("released", { date: fmtDate(last.release_date) }),
    };
  };
  const history = (name: string) =>
    typeof sectors === "object" && sectors
      ? sectors.hists.find((h) => h.name === name)?.points.map((p) => p.total)
      : undefined;
  const cards = [
    s
      ? {
          label: t("mood"),
          value: s.avg.toFixed(1),
          note: `${band(s.avg)} · ${t("moodNote", { count: sectors && typeof sectors === "object" ? sectors.items.length : 0 })}`,
        }
      : { label: t("mood"), value: "—", note: na },
    s
      ? {
          label: t("strongest"),
          value: s.strongest.total.toFixed(1),
          note: s.strongest.name,
          trace: history(s.strongest.name),
        }
      : { label: t("strongest"), value: "—", note: na },
    s
      ? {
          label: t("weakest"),
          value: s.weakest.total.toFixed(1),
          note: s.weakest.name,
          trace: history(s.weakest.name),
        }
      : { label: t("weakest"), value: "—", note: na },
    macroKpi("policy", t("policyRate")),
    macroKpi("cpi", t("cpi")),
    s
      ? {
          label: t("balance"),
          balance: [s.tailwind, s.neutral, s.headwind],
          value: `${s.tailwind} / ${s.headwind}`,
          note: t("balanceNote", {
            tail: s.tailwind,
            head: s.headwind,
            neutral: s.neutral,
          }),
        }
      : { label: t("balance"), value: "—", note: na },
  ];
  return (
    <dl aria-label={t("kpis")} className="kpis">
      {cards.map((c) => (
        <Kpi key={c.label} {...c} />
      ))}
    </dl>
  );
}

function Heatmap({ items }: { items: Item[] }) {
  const t = useTranslations("Dashboard");
  return (
    <>
      <ul className="tiles">
        {items.map((s) => (
          <li key={s.sector_id}>
            <Link
              href={`/sectors/${s.sector_id}`}
              data-band={band(s.total)}
              className={`tile flex h-full flex-col justify-between gap-2 rounded-lg p-3 transition-transform hover:-translate-y-0.5 hover:shadow-md ${FOCUS} ${tone(s.total)}`}
            >
              <span className="text-sm leading-snug font-medium break-words">
                {s.name}
              </span>
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-xl font-semibold tabular-nums">
                  {s.total.toFixed(0)}
                </span>
                <span className="text-xs font-medium tracking-wide">
                  {band(s.total)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={MUTED}>{t("legend")}</span>
        {SCALE.map(([max, cls], i) => (
          <span key={max} className={`rounded px-2 py-0.5 ${cls}`}>
            {i ? SCALE[i - 1][0] : 0}–{Math.min(max, 100)}
          </span>
        ))}
        <Link href="/methodology#bands" className={`ml-auto ${LINK}`}>
          {t("howBands")}
        </Link>
      </div>
    </>
  );
}

function Movers({ hists }: { hists: Hist[] }) {
  const t = useTranslations("Dashboard");
  const list = movers(hists, 6);
  if (!list.length) return <p className={MUTED}>{t("noMovers")}</p>;
  return (
    <ol className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-800">
      {list.map((m) => {
        const dir = m.change > 0.05 ? "up" : m.change < -0.05 ? "down" : "flat";
        return (
          <li key={m.id} className="flex items-center gap-3 py-2.5">
            <Link
              href={`/sectors/${m.id}`}
              className={`min-w-0 flex-1 break-words text-sm font-medium hover:underline ${FOCUS}`}
            >
              {m.name}
            </Link>
            <span className="text-sm text-neutral-600 tabular-nums dark:text-neutral-400">
              {m.total.toFixed(1)}
            </span>
            <span
              className={`min-w-16 rounded-md px-1 py-0.5 text-right text-sm font-medium tabular-nums ${
                dir === "up"
                  ? "bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-200"
                  : dir === "down"
                    ? "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200"
                    : "bg-neutral-100 dark:bg-neutral-800"
              }`}
            >
              <span aria-hidden>
                {dir === "up" ? "▲ " : dir === "down" ? "▼ " : ""}
              </span>
              {signed(m.change)}
              <span className="sr-only"> {t(dir)}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const TOP = [
  "text-emerald-600 dark:text-emerald-400",
  "text-sky-700 dark:text-sky-400",
  "text-violet-700 dark:text-violet-300",
];
const BOTTOM = [
  "text-red-600 dark:text-red-400",
  "text-orange-600 dark:text-orange-400",
  "text-fuchsia-800 dark:text-fuchsia-300",
];

function Trends({ hists }: { hists: Hist[] }) {
  const t = useTranslations("Dashboard");
  const [group, setGroup] = useState<"top" | "bottom" | "all">("top");
  const ranked = hists
    .filter((h) => h.points.length)
    .sort((a, b) => lastOf(b.points).total - lastOf(a.points).total);
  if (!ranked.length) return <p className={MUTED}>{t("noData")}</p>;
  const pick = [
    ...ranked
      .slice(0, 3)
      .map((h, i) => ({ h, className: TOP[i], dashed: false })),
    ...ranked
      .slice(-3)
      .map((h, i) => ({ h, className: BOTTOM[i], dashed: true })),
  ].filter((p, i, a) => a.findIndex((q) => q.h.id === p.h.id) === i);
  const series: Series[] = pick
    .filter(
      (p) =>
        group === "all" ||
        (group === "top" ? !p.dashed : ranked.slice(-3).includes(p.h)),
    )
    .map(({ h, className, dashed }) => ({
      name: h.name,
      className,
      dashed,
      values: h.points.map((p) => ({ x: p.date, y: p.total })),
    }));
  const dates = series.flatMap((s) => s.values.map((v) => v.x)).sort();
  return (
    <>
      <div className="group-tabs">
        {(["top", "bottom", "all"] as const).map((k) => (
          <button
            type="button"
            key={k}
            aria-pressed={group === k}
            onClick={() => setGroup(k)}
          >
            {t(k)}
          </button>
        ))}
      </div>
      <LineChart
        key={group}
        series={series}
        domain={[0, 100]}
        ticks={[0, 40, 60, 100]}
        fmt={(n) => n.toFixed(1)}
        label={t("trendsLabel", {
          from: fmtDate(dates[0]),
          to: fmtDate(lastOf(dates)),
          list: series
            .map((s) => `${s.name} ${lastOf(s.values).y.toFixed(1)}`)
            .join(", "),
        })}
      />
    </>
  );
}

function MacroTile({
  name,
  pts,
  fmt,
  color,
}: {
  name: string;
  pts: MacroPoint[] | null | "error";
  fmt: (n: number) => string;
  color: string;
}) {
  const t = useTranslations("Dashboard");
  const recent = Array.isArray(pts) ? pts.slice(-24) : [];
  const last = lastOf(recent);
  const prev = recent[recent.length - 2];
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
      <h3 className={MUTED}>{name}</h3>
      {pts === "error" ? (
        <p role="alert" className={MUTED}>
          {t("error")}
        </p>
      ) : !last ? (
        <p className={MUTED}>{t("noData")}</p>
      ) : (
        <>
          <p className="flex flex-wrap items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums">
              {fmt(last.value)}
            </span>
            {prev && (
              <span className="text-sm tabular-nums">
                {t("vsPrev", {
                  change: signed(last.value - prev.value, 2),
                  date: fmtDate(prev.period),
                })}
              </span>
            )}
          </p>
          <LineChart
            series={[
              {
                name,
                className: color,
                values: recent.map((p) => ({ x: p.period, y: p.value })),
              },
            ]}
            fmt={(n) => n.toFixed(n >= 100 ? 0 : 1)}
            label={t("macroLabel", {
              name,
              from: fmt(recent[0].value),
              fromDate: fmtDate(recent[0].period),
              to: fmt(last.value),
              toDate: fmtDate(last.period),
            })}
          />
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            {t("released", { date: fmtDate(last.release_date) })}
          </p>
        </>
      )}
    </div>
  );
}

function Watchlist() {
  const t = useTranslations("Dashboard");
  const c = useTranslations("Common");
  const state = useLoad(async () => {
    const res = await fetch("/api/me/watchlist");
    if (res.status === 401) return "signedOut" as const;
    if (!res.ok) throw new Error(String(res.status));
    const items = (await res.json()) as { ticker: string; name: string }[];
    const end = todayPkt();
    const start = new Date(Date.parse(end) - 14 * DAY)
      .toISOString()
      .slice(0, 10);
    return Promise.all(
      items.slice(0, 5).map(async (i) => {
        const prices = await getJson<{ date: string; close: number }[]>(
          `/api/stocks/${encodeURIComponent(i.ticker)}/prices?start=${start}&end=${end}`,
        ).catch(() => null);
        const sorted = [...(prices ?? [])].sort((a, b) =>
          a.date.localeCompare(b.date),
        );
        return { ...i, last: lastOf(sorted), prev: sorted[sorted.length - 2] };
      }),
    );
  }, "watchlist");
  if (state === "signedOut")
    return (
      <p className={MUTED}>
        {t("signedOut")}{" "}
        <Link href="/signin" className={LINK}>
          {c("signIn")}
        </Link>
      </p>
    );
  return (
    <States state={state} empty={t("watchEmpty")}>
      {(items) =>
        items.length === 0 ? (
          <p className={MUTED}>{t("watchEmpty")}</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className={MUTED}>
              <tr>
                <th scope="col" className="pb-2 font-medium">
                  {c("stock")}
                </th>
                <th scope="col" className="pb-2 text-right font-medium">
                  {t("lastClose")}
                </th>
                <th scope="col" className="pb-2 text-right font-medium">
                  {t("change")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {items.map((i) => (
                <tr key={i.ticker}>
                  <th scope="row" className="py-2 font-medium">
                    <Link
                      href={`/stocks/${encodeURIComponent(i.ticker)}`}
                      className={LINK}
                    >
                      {i.ticker}
                    </Link>
                  </th>
                  <td className="py-2 text-right tabular-nums">
                    {i.last ? i.last.close.toFixed(2) : "—"}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {i.last && i.prev
                      ? `${signed(((i.last.close - i.prev.close) / i.prev.close) * 100, 1)}%`
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      }
    </States>
  );
}

function Events() {
  const t = useTranslations("Dashboard");
  const k = useTranslations("Calendar");
  const state = useLoad(async () => {
    const list = await getJson<CalEvent[]>("/api/calendar");
    const next = (list ?? []).filter((e) => e.date >= todayPkt()).slice(0, 3);
    return next.length ? next : null;
  }, "events");
  return (
    <States state={state} empty={t("noEvents")}>
      {(events) => (
        <ul className="flex flex-col gap-3">
          {events.map((e) => {
            const [, day, mon] = fmtDate(e.date).match(/^(\d+) (\w+)/) ?? [];
            return (
              <li key={`${e.date}-${e.title}`} className="flex gap-3">
                <span
                  aria-hidden
                  className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg bg-blue-50 text-blue-900 dark:bg-blue-950 dark:text-blue-100"
                >
                  <span className="text-lg leading-none font-semibold">
                    {day}
                  </span>
                  <span className="text-xs">{mon}</span>
                </span>
                <div className="min-w-0 text-sm">
                  <p className="font-medium">{e.title}</p>
                  <p className={MUTED}>
                    <span className="sr-only">{fmtDate(e.date)} · </span>
                    {k(`kind.${e.kind}`)}
                    {!e.confirmed && ` · ${t("notConfirmed")}`}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </States>
  );
}

type Track = {
  summary: { count: number; with_outcome?: number; hit_rate: number | null };
  items: {
    created_at: string;
    entity: string;
    signal: string;
    score: number;
  }[];
};

function Signals({ ruleVersion }: { ruleVersion: string }) {
  const t = useTranslations("Dashboard");
  const state = useLoad(
    () =>
      getJson<Track>(
        `/api/track-record?rule_version=${encodeURIComponent(ruleVersion)}&horizon=3m`,
      ),
    `track-${ruleVersion}`,
  );
  return (
    <States state={state} empty={t("noData")}>
      {(d) => (
        <>
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-semibold tabular-nums">
              {d.summary.hit_rate === null
                ? t("pending")
                : `${Math.round(d.summary.hit_rate * 100)}%`}
            </span>
            <span className={MUTED}>{t("hitRate")}</span>
          </div>
          <p className={MUTED}>
            {t("signalsLogged", {
              count: d.summary.count,
              done: d.summary.with_outcome ?? 0,
            })}
          </p>
          <ul className="flex flex-col divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
            {d.items.slice(0, 4).map((i, n) => (
              <li key={n} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1 truncate capitalize">
                  {i.entity.replace(/_/g, " ")}
                </span>
                <span
                  className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${tone(i.score)}`}
                >
                  {i.signal}
                </span>
                <span className="w-10 text-right tabular-nums">
                  {i.score.toFixed(0)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </States>
  );
}

export default function Dashboard({
  ruleVersion,
  demo,
}: {
  ruleVersion?: string; // set only when scores are public; the approved rule version
  demo?: boolean;
}) {
  const t = useTranslations("Dashboard");
  const c = useTranslations("Common");

  const sectors = useLoad(
    ruleVersion ? () => loadSectors(ruleVersion) : null,
    ruleVersion ?? "",
  );
  const macro = useLoad(loadMacro, "macro");
  const sec = ruleVersion ? sectors : null; // null = scores not public yet
  const review = <p className={MUTED}>{c("sectorReview")}</p>;
  const asOf = typeof sec === "object" && sec ? sec.date : null;
  return (
    <div className="dashboard">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
          <p className={MUTED}>
            {demo ? (
              <>
                <strong className="demo">{t("demoTitle")}</strong> {t("demo")}
              </>
            ) : (
              t("subtitle")
            )}
          </p>
        </div>
        {asOf && (
          <span className="asof">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              aria-hidden
              stroke="currentColor"
              fill="none"
              strokeWidth="1.7"
            >
              <path d="M3 5h18v16H3zM3 10h18M8 3v4m8-4v4" />
            </svg>
            {t("asOf", { date: fmtDate(asOf) })}
          </span>
        )}
      </header>
      <Kpis sectors={sec === null ? null : sectors} macro={macro} />
      <div className="panels">
        <Card
          id="d-trends"
          title={t("trends")}

          className="lg:col-span-2"
        >
          {ruleVersion ? (
            <States state={sectors} empty={c("noSectorScores")} rows={6}>
              {(s) => <Trends hists={s.hists} />}
            </States>
          ) : (
            review
          )}
        </Card>
        <Card id="d-movers" title={t("movers")} note={t("moversNote")}>
          {ruleVersion ? (
            <States state={sectors} empty={c("noSectorScores")} rows={5}>
              {(s) => <Movers hists={s.hists} />}
            </States>
          ) : (
            review
          )}
        </Card>
        <Card
          id="d-heatmap"
          title={t("heatmap")}
          note={t("heatmapNote")}
          action={<ViewAll href="/sectors" />}
          className="lg:col-span-2"
        >
          {ruleVersion ? (
            <States state={sectors} empty={c("noSectorScores")} rows={6}>
              {(s) => <Heatmap items={s.items} />}
            </States>
          ) : (
            review
          )}
        </Card>
        <Card
          id="d-signals"
          title={t("signals")}
          action={<ViewAll href="/track-record" />}
        >
          {ruleVersion ? <Signals ruleVersion={ruleVersion} /> : review}
        </Card>
        <Card
          id="d-macro"
          title={t("macro")}
          note={t("macroNote")}
          action={<ViewAll href="/market" />}
          className="lg:col-span-3"
        >
          <States state={macro} empty={t("noData")} rows={4}>
            {(m) => (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <MacroTile
                  name={t("policyRate")}
                  pts={m.policy}
                  fmt={(n) => `${n.toFixed(2)}%`}
                  color="text-blue-700 dark:text-blue-300"
                />
                <MacroTile
                  name={t("cpi")}
                  pts={m.cpi}
                  fmt={(n) => `${n.toFixed(1)}%`}
                  color="text-amber-700 dark:text-amber-300"
                />
                <MacroTile
                  name={t("usdPkr")}
                  pts={m.usd}
                  fmt={(n) => n.toFixed(2)}
                  color="text-violet-700 dark:text-violet-300"
                />
              </div>
            )}
          </States>
        </Card>
        <Card
          id="d-watchlist"
          title={t("watchlist")}
          action={<ViewAll href="/watchlist" />}
        >
          <Watchlist />
        </Card>
        <Card
          id="d-events"
          title={t("events")}
          action={<ViewAll href="/calendar" />}
          className="lg:col-span-2"
        >
          <Events />
        </Card>
      </div>
    </div>
  );
}
