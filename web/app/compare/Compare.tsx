"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { DAY, fmtDate, todayPkt } from "../market/ui";
import { BAND_CLASS, LINK, band } from "../sectors/bands";
import { title } from "../text";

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

const parse = (s: string) =>
  s
    .split(",")
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean);
const valid = (t: string[]) =>
  t.length >= 2 && t.length <= 4 && new Set(t).size === t.length;

// message is "invalid" or the unknown ticker; the component turns it into text.
class ApiError extends Error {}
async function get<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (res.status === 404 || res.status === 422) {
    const { detail } = await res.json().catch(() => ({ detail: "" }));
    const unknown = /^unknown ticker (.+)$/.exec(String(detail));
    throw new ApiError(res.status === 404 ? (unknown?.[1] ?? "") : "invalid");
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
  const t = useTranslations("Compare");
  const c = useTranslations("Common");
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [applied, setApplied] = useState(parse(initial));
  const [state, setState] = useState<State>(
    !applied.length
      ? "idle"
      : valid(applied)
        ? "loading"
        : { error: t("invalid") },
  );
  const [sectors, setSectors] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!valid(applied)) return;
    load(applied, ruleVersion)
      .then(setState)
      .catch((e) =>
        setState({
          error: !(e instanceof ApiError)
            ? t("error")
            : e.message === "invalid"
              ? t("invalid")
              : t("unknown", { ticker: e.message }),
        }),
      );
    // Sector names are a nicety; on failure the link shows the id.
    fetch("/api/sectors")
      .then((r) => (r.ok ? r.json() : []))
      .then((s: { id: number; name: string }[]) =>
        setSectors(Object.fromEntries(s.map((x) => [x.id, title(x.name)]))),
      )
      .catch(() => {});
  }, [applied, ruleVersion, t]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const list = parse(text);
    if (!valid(list)) return setState({ error: t("invalid") });
    router.replace(`/compare?tickers=${list.join(",")}`);
    setState("loading");
    setApplied(list);
  }

  const row = (label: string, cells: (s: Item) => ReactNode) => (
    <tr>
      <th scope="row" className="font-medium">
        {label}
      </th>
      {(state as Result).items.map((s) => (
        <td key={s.ticker} className="iq-num">
          {cells(s)}
        </td>
      ))}
    </tr>
  );

  return (
    <>
      <form
        onSubmit={onSubmit}
        className="iq-card flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <label className="flex flex-1 flex-col gap-1 text-sm font-medium text-muted">
          {t("label")}
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="HBL, MEBL"
            className={`min-h-11 rounded-lg border border-line bg-card px-3 py-2 text-ink ${focus}`}
          />
        </label>
        <button type="submit" className="iq-btn iq-btn-primary self-start">
          {t("submit")}
        </button>
      </form>
      {!ruleVersion && <p className="text-sm text-muted">{t("review")}</p>}
      {state === "idle" ? (
        <p className="iq-card text-muted">{t("idle")}</p>
      ) : state === "loading" ? (
        <p role="status" className="text-sm text-muted">
          {t("loading")}
        </p>
      ) : "error" in state ? (
        <p
          role="alert"
          className="rounded-xl bg-head-soft px-4 py-3 text-sm text-head"
        >
          {state.error}
        </p>
      ) : (
        <div className="iq-card overflow-x-auto max-sm:px-3">
          <table className="iq-table max-sm:[&_td]:px-2 max-sm:[&_th]:px-2">
            <caption className="mb-2 text-left text-sm text-muted">
              {t("caption", { date: fmtDate(state.as_of) })}
            </caption>
            <thead>
              <tr>
                <th scope="col">{c("stock")}</th>
                {state.items.map((s) => (
                  <th
                    key={s.ticker}
                    scope="col"
                    className="font-sans text-sm tracking-normal normal-case"
                  >
                    <Link href={`/stocks/${s.ticker}`} className={LINK}>
                      {s.ticker}
                    </Link>
                    <span className="block font-normal text-muted">
                      {s.name}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {row(c("sector"), (s) => (
                <Link href={`/sectors/${s.sector_id}`} className={LINK}>
                  {sectors[s.sector_id] ?? t("sectorId", { id: s.sector_id })}
                </Link>
              ))}
              {row(c("shariah"), (s) => (s.is_shariah ? c("yes") : c("no")))}
              {row(t("lastClose"), (s) =>
                s.close ? (
                  <>
                    {s.close.close.toFixed(2)}{" "}
                    <span className="block text-xs text-muted">
                      {fmtDate(s.close.date)}
                    </span>
                  </>
                ) : (
                  "—"
                ),
              )}
              {ruleVersion && (
                <>
                  {row(c("score"), (s) =>
                    s.score ? (
                      <span
                        className={`iq-chip whitespace-nowrap ${BAND_CLASS[band(s.score.total)]}`}
                      >
                        {s.score.total.toFixed(1)} · {band(s.score.total)}
                      </span>
                    ) : (
                      "—"
                    ),
                  )}
                  {row(t("scoreDate"), (s) =>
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
