"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { DAY, fmtDate, getJson, todayPkt } from "../market/ui";
import { LINK, band, type SectorScores } from "../sectors/bands";
import type { Point } from "../sectors/scores";
import type { CalEvent } from "../calendar/Calendar";
import { title } from "../text";
import LineChart, { type Series } from "./LineChart";
import { cpiYoy, movers, summary, type Hist, type MacroPoint } from "./data";

type Load<T> = "loading" | "error" | T;
type Item = { sector_id: number; name: string; total: number };
export type Sectors = { date: string; items: Item[]; hists: Hist[] } | null;
export type Macro = Record<
  "policy" | "cpi" | "usd",
  MacroPoint[] | null | "error"
>;

const MUTED = "text-sm text-muted";
const LABEL =
  "font-mono text-[11px] font-medium tracking-[0.14em] text-muted uppercase";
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
  [25, "bg-head text-card dark:bg-head/80"],
  [40, "bg-head-soft text-head"],
  [60, "bg-neutral-soft text-ink"],
  [75, "bg-tail-soft text-tail"],
  [101, "bg-tail text-card dark:bg-tail/80"],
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

// Latest release date over every macro series: the "as of" date when no scores are shown.
export function latestRelease(m: Load<Macro>) {
  if (typeof m !== "object") return null;
  const dates = Object.values(m).flatMap((v) =>
    Array.isArray(v) ? v.map((p) => p.release_date) : [],
  );
  return dates.length ? dates.sort()[dates.length - 1] : null;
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
    <section
      aria-labelledby={id}
      className={`iq-card flex min-w-0 flex-col gap-5 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h2 id={id} className="text-base font-semibold tracking-tight">
            {title}
          </h2>
          {note && <p className={`mt-1 ${MUTED}`}>{note}</p>}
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
    <div role="status" className="flex flex-col gap-2.5">
      <span className="sr-only">{t("loading")}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="h-4 rounded-chip bg-neutral-soft motion-safe:animate-pulse"
          style={{ width: `${90 - i * 12}%` }}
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
      <p role="alert" className="text-sm text-head">
        {t("error")}
      </p>
    );
  if (state === null) return <p className={MUTED}>{empty}</p>;
  return <>{children(state)}</>;
}

function ViewAll({ href }: { href: string }) {
  const t = useTranslations("Dashboard");
  return (
    <Link
      href={href}
      className="-my-2 -mr-2 inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-medium text-accent transition-colors hover:bg-accent-soft"
    >
      {t("viewAll")}
      <span aria-hidden>→</span>
    </Link>
  );
}

function Spark({ trace }: { trace: number[] }) {
  const lo = Math.min(...trace),
    hi = Math.max(...trace);
  return (
    <svg
      aria-hidden
      viewBox="0 0 80 24"
      preserveAspectRatio="none"
      className="h-6 w-20 min-w-0 shrink text-accent"
    >
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        points={trace
          .map(
            (v, i) =>
              `${(80 * i) / (trace.length - 1)},${22 - (20 * (v - lo)) / (hi - lo || 1)}`,
          )
          .join(" ")}
      />
    </svg>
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
    <div className="flex min-w-0 flex-col gap-2 rounded-3xl border border-line bg-card p-4 shadow-[var(--highlight)] sm:p-5">
      <dt className={LABEL}>{label}</dt>
      <dd className="flex min-w-0 items-end justify-between gap-2">
        <span className="iq-num text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">
          {value}
        </span>
        {trace && trace.length > 1 && <Spark trace={trace} />}
      </dd>
      {balance && (
        <dd
          aria-hidden
          className="flex h-1.5 gap-0.5 overflow-hidden rounded-full"
        >
          {balance.map((n, i) => (
            <span
              key={i}
              style={{ flex: n }}
              className={["bg-tail", "bg-neutral", "bg-head"][i]}
            />
          ))}
        </dd>
      )}
      <dd className={`${MUTED} break-words`}>{note}</dd>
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
  const grid = "grid grid-cols-2 gap-3 md:grid-cols-3";
  if (sectors === "loading" || macro === "loading")
    return (
      <div className={grid}>
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="h-32 rounded-3xl border border-line bg-card motion-safe:animate-pulse"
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
    <dl aria-label={t("kpis")} className={grid}>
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
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {items.map((s) => (
          <li key={s.sector_id} className="min-w-0">
            <Link
              href={`/sectors/${s.sector_id}`}
              className={`flex h-full min-h-24 flex-col justify-between gap-3 rounded-xl p-3 transition-transform duration-200 ease-out motion-safe:hover:-translate-y-0.5 ${tone(s.total)}`}
            >
              <span className="text-sm leading-snug font-medium break-words">
                {s.name}
              </span>
              <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="iq-num text-2xl font-semibold tracking-tight">
                  {s.total.toFixed(0)}
                </span>
                <span className="font-mono text-[11px] tracking-[0.08em] uppercase">
                  {band(s.total)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={LABEL}>{t("legend")}</span>
        {SCALE.map(([max, cls], i) => (
          <span key={max} className={`iq-num rounded-chip px-2 py-0.5 ${cls}`}>
            {i ? SCALE[i - 1][0] : 0}–{Math.min(max, 100)}
          </span>
        ))}
        <Link href="/methodology#bands" className={`ml-auto text-sm ${LINK}`}>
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
    <ol className="-my-2 flex flex-col divide-y divide-line">
      {list.map((m) => {
        const dir = m.change > 0.05 ? "up" : m.change < -0.05 ? "down" : "flat";
        return (
          <li key={m.id} className="flex items-center gap-3 py-2">
            <Link
              href={`/sectors/${m.id}`}
              className="flex min-h-11 min-w-0 flex-1 items-center text-sm font-medium break-words hover:underline"
            >
              {m.name}
            </Link>
            <span className="iq-num text-sm text-muted">
              {m.total.toFixed(1)}
            </span>
            <span
              className={`iq-num min-w-16 rounded-chip px-1.5 py-0.5 text-right font-mono text-xs font-medium ${
                dir === "up"
                  ? "bg-tail-soft text-tail"
                  : dir === "down"
                    ? "bg-head-soft text-head"
                    : "bg-neutral-soft text-ink"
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

// Restrained palette: top three solid, bottom three dashed, so lines never differ by colour alone.
const TOP = ["text-accent", "text-ink", "text-muted"];
const BOTTOM = ["text-head", "text-ink", "text-muted"];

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
      <div
        role="group"
        aria-label={t("trends")}
        className="flex self-start rounded-full border border-line p-0.5"
      >
        {(["top", "bottom", "all"] as const).map((k) => (
          <button
            type="button"
            key={k}
            aria-pressed={group === k}
            onClick={() => setGroup(k)}
            className="min-h-11 rounded-full px-4 text-sm font-medium text-muted transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-card"
          >
            {t(k)}
          </button>
        ))}
      </div>
      <LineChart
        key={group}
        series={series}
        domain={[0, 100]}
        ticks={[0, 25, 50, 75, 100]}
        fmt={(n) => n.toFixed(1)}
        tickFmt={(n) => n.toFixed(0)}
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
}: {
  name: string;
  pts: MacroPoint[] | null | "error";
  fmt: (n: number) => string;
}) {
  const t = useTranslations("Dashboard");
  const recent = Array.isArray(pts) ? pts.slice(-24) : [];
  const last = lastOf(recent);
  const prev = recent[recent.length - 2];
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line p-4">
      <h3 className={LABEL}>{name}</h3>
      {pts === "error" ? (
        <p role="alert" className="text-sm text-head">
          {t("error")}
        </p>
      ) : !last ? (
        <p className={MUTED}>{t("noData")}</p>
      ) : (
        <>
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="iq-num text-2xl font-semibold tracking-tight">
              {fmt(last.value)}
            </span>
            {prev && (
              <span className="iq-num text-sm text-muted">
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
                className: "text-accent",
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
          <p className="font-mono text-[11px] text-muted">
            {t("released", { date: fmtDate(last.release_date) })}
          </p>
        </>
      )}
    </div>
  );
}

// Ask the session first, so a signed-out visitor never triggers a 401 in the console.
async function signedIn() {
  const res = await fetch("/api/auth/session").catch(() => null);
  if (!res?.ok) return false;
  const s = (await res.json().catch(() => null)) as { user?: unknown } | null;
  return Boolean(s?.user);
}

function Watchlist() {
  const t = useTranslations("Dashboard");
  const c = useTranslations("Common");
  const state = useLoad(async () => {
    if (!(await signedIn())) return "signedOut" as const;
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
          <table className="iq-table">
            <thead>
              <tr>
                <th scope="col">{c("stock")}</th>
                <th scope="col" className="text-right!">
                  {t("lastClose")}
                </th>
                <th scope="col" className="text-right!">
                  {t("change")}
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.ticker}>
                  <th scope="row" className="font-medium">
                    <Link
                      href={`/stocks/${encodeURIComponent(i.ticker)}`}
                      className={LINK}
                    >
                      {i.ticker}
                    </Link>
                  </th>
                  <td className="iq-num text-right!">
                    {i.last ? i.last.close.toFixed(2) : "—"}
                  </td>
                  <td className="iq-num text-right!">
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
                  className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl border border-line bg-ground"
                >
                  <span className="iq-num text-lg leading-none font-semibold">
                    {day}
                  </span>
                  <span className="font-mono text-[10px] tracking-[0.14em] text-muted uppercase">
                    {mon}
                  </span>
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
          <div className="flex flex-col gap-1">
            <p className="flex items-baseline gap-3">
              <span className="iq-num text-3xl font-semibold tracking-tight">
                {d.summary.hit_rate === null
                  ? "—"
                  : `${Math.round(d.summary.hit_rate * 100)}%`}
              </span>
              <span className={LABEL}>{t("hitRate")}</span>
            </p>
            <p className={MUTED}>
              {d.summary.hit_rate === null
                ? t("noResults")
                : t("signalsLogged", {
                    count: d.summary.count,
                    done: d.summary.with_outcome ?? 0,
                  })}
            </p>
          </div>
          <ul className="-my-1 flex flex-col divide-y divide-line text-sm">
            {d.items.slice(0, 4).map((i, n) => (
              <li key={n} className="flex items-center gap-2 py-2.5">
                <span className="min-w-0 flex-1 break-words">
                  {title(i.entity.replace(/_/g, " "))}
                </span>
                <span
                  className={`rounded-chip px-2 py-0.5 font-mono text-[11px] tracking-[0.08em] uppercase ${tone(i.score)}`}
                >
                  {i.signal}
                </span>
                <span className="iq-num w-8 text-right">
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
  const asOf = typeof sec === "object" && sec ? sec.date : latestRelease(macro);
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        {asOf && (
          <p className="iq-eyebrow">{t("asOf", { date: fmtDate(asOf) })}</p>
        )}
        <h1 className="iq-h1">{t("title")}</h1>
        <p className="text-muted">{t("subtitle")}</p>
        {demo && (
          <p
            role="note"
            className="mt-2 flex flex-wrap items-center gap-2 self-start rounded-2xl border border-line bg-card px-3 py-2 text-sm"
          >
            <span className="iq-chip font-mono tracking-[0.08em] uppercase">
              {t("demoTitle")}
            </span>
            {t("demo")}
          </p>
        )}
      </header>
      <Kpis sectors={sec === null ? null : sectors} macro={macro} />
      <div className="grid grid-flow-row-dense grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card
          id="d-trends"
          title={t("trends")}
          note={t("trendsNote")}
          className="md:col-span-2"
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
          className="md:col-span-2"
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
          className="self-start"
        >
          {ruleVersion ? <Signals ruleVersion={ruleVersion} /> : review}
        </Card>
        <Card
          id="d-macro"
          title={t("macro")}
          note={t("macroNote")}
          action={<ViewAll href="/market" />}
          className="md:col-span-2 lg:col-span-3"
        >
          <States state={macro} empty={t("noData")} rows={4}>
            {(m) => (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <MacroTile
                  name={t("policyRate")}
                  pts={m.policy}
                  fmt={(n) => `${n.toFixed(2)}%`}
                />
                <MacroTile
                  name={t("cpi")}
                  pts={m.cpi}
                  fmt={(n) => `${n.toFixed(1)}%`}
                />
                <MacroTile
                  name={t("usdPkr")}
                  pts={m.usd}
                  fmt={(n) => n.toFixed(2)}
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
