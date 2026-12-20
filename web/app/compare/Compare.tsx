"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { DAY, fmtDate, todayPkt } from "../market/ui";
import { BAND_CLASS, LINK, band } from "../sectors/bands";

type Item = {
  ticker: string;
  name: string;
  sector_id: number;
  is_shariah: boolean;
  score: { date: string; total: number } | null;
  close: { date: string; close: number } | null;
};
type Result = { as_of: string; items: Item[] };
type State = "idle" | "loading" | { error: string } | Result;

const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300";
const cell = "border-b border-neutral-200 px-2 py-2 dark:border-neutral-700";
const INVALID = "Enter 2 to 4 different tickers, separated by commas.";
const ERROR = "Couldn't load the comparison. Submit again to retry.";

const parse = (s: string) =>
  s
    .split(",")
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean);
const valid = (t: string[]) =>
  t.length >= 2 && t.length <= 4 && new Set(t).size === t.length;

class ApiError extends Error {}
async function get<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (res.status === 404 || res.status === 422) {
    const { detail } = await res.json().catch(() => ({ detail: "" }));
    const unknown = /^unknown ticker (.+)$/.exec(String(detail));
    throw new ApiError(
      res.status === 404 ? `Unknown ticker: ${unknown?.[1] ?? ""}` : INVALID,
    );
  }
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return (await res.json()) as T;
}

// /api/compare needs a rule_version; before scores are public, read info and last close per stock.
async function load(tickers: string[], rv?: string): Promise<Result> {
  if (rv)
    return get<Result>(
      `/api/compare?tickers=${tickers.join(",")}&rule_version=${rv}`,
    );
  const today = todayPkt();
  const start = new Date(Date.parse(today) - 14 * DAY)
    .toISOString()
    .slice(0, 10);
  const items = await Promise.all(
    tickers.map(async (t) => {
      const s = await get<Omit<Item, "score" | "close">>(`/api/stocks/${t}`);
      const p = await get<{ date: string; close: number }[]>(
        `/api/stocks/${t}/prices?start=${start}`,
      );
      return { ...s, score: null, close: p.at(-1) ?? null };
    }),
  );
  return { as_of: today, items };
}

export default function Compare({
  initial,
  ruleVersion,
}: {
  initial: string;
  ruleVersion?: string;
}) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [applied, setApplied] = useState(parse(initial));
  const [state, setState] = useState<State>(
    !applied.length ? "idle" : valid(applied) ? "loading" : { error: INVALID },
  );
  const [sectors, setSectors] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!valid(applied)) return;
    load(applied, ruleVersion)
      .then(setState)
      .catch((e) =>
        setState({ error: e instanceof ApiError ? e.message : ERROR }),
      );
    // Sector names are a nicety; on failure the link shows the id.
    fetch("/api/sectors")
      .then((r) => (r.ok ? r.json() : []))
      .then((s: { id: number; name: string }[]) =>
        setSectors(Object.fromEntries(s.map((x) => [x.id, x.name]))),
      )
      .catch(() => {});
  }, [applied, ruleVersion]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const t = parse(text);
    if (!valid(t)) return setState({ error: INVALID });
    router.replace(`/compare?tickers=${t.join(",")}`);
    setState("loading");
    setApplied(t);
  }

  const row = (label: string, cells: (s: Item) => ReactNode) => (
    <tr>
      <th scope="row" className={`${cell} font-semibold`}>
        {label}
      </th>
      {(state as Result).items.map((s) => (
        <td key={s.ticker} className={cell}>
          {cells(s)}
        </td>
      ))}
    </tr>
  );

  return (
    <>
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Tickers (2 to 4, comma-separated)
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="HBL, MEBL"
            className={`rounded-md border border-neutral-400 bg-white px-2 py-2 dark:border-neutral-500 dark:bg-neutral-900 ${focus}`}
          />
        </label>
        <button
          type="submit"
          className={`self-start rounded-md bg-blue-700 px-5 py-2.5 font-medium text-white hover:bg-blue-800 ${focus}`}
        >
          Compare
        </button>
      </form>
      {!ruleVersion && (
        <p className="text-sm text-neutral-700 dark:text-neutral-300">
          Scores will appear here after the methodology review.
        </p>
      )}
      {state === "idle" ? (
        <p>Enter two to four tickers to see them side by side.</p>
      ) : state === "loading" ? (
        <p role="status">Loading comparison…</p>
      ) : "error" in state ? (
        <p role="alert">{state.error}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="mb-2 text-left text-neutral-700 dark:text-neutral-300">
              Side by side, as of {fmtDate(state.as_of)}
            </caption>
            <thead>
              <tr>
                <th scope="col" className={`${cell} font-semibold`}>
                  Stock
                </th>
                {state.items.map((s) => (
                  <th key={s.ticker} scope="col" className={cell}>
                    <Link href={`/stocks/${s.ticker}`} className={LINK}>
                      {s.ticker}
                    </Link>
                    <span className="block font-normal text-neutral-700 dark:text-neutral-300">
                      {s.name}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {row("Sector", (s) => (
                <Link href={`/sectors/${s.sector_id}`} className={LINK}>
                  {sectors[s.sector_id] ?? `Sector ${s.sector_id}`}
                </Link>
              ))}
              {row("Shariah", (s) => (s.is_shariah ? "Yes" : "No"))}
              {row("Last close", (s) =>
                s.close ? (
                  <>
                    {s.close.close.toFixed(2)}{" "}
                    <span className="block text-neutral-700 dark:text-neutral-300">
                      {fmtDate(s.close.date)}
                    </span>
                  </>
                ) : (
                  "—"
                ),
              )}
              {ruleVersion && (
                <>
                  {row("Score", (s) =>
                    s.score ? (
                      <span
                        className={`rounded px-2 py-1 whitespace-nowrap ${BAND_CLASS[band(s.score.total)]}`}
                      >
                        {s.score.total.toFixed(1)} · {band(s.score.total)}
                      </span>
                    ) : (
                      "—"
                    ),
                  )}
                  {row("Score date", (s) =>
                    s.score ? fmtDate(s.score.date) : "—",
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
