"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { fmtDate, getJson } from "../market/ui";
import { BAND_CLASS, LINK, band } from "../sectors/bands";

export type Filters = {
  sector_id: string;
  shariah: string;
  min_score: string;
  max_score: string;
};
type Sector = { id: number; name: string };
type Item = {
  ticker: string;
  name: string;
  sector_name: string;
  is_shariah: boolean;
  score: number | null;
};
type Result = { as_of: string; items: Item[] };

const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300";
const input = `rounded-md border border-neutral-400 bg-white px-2 py-2 dark:border-neutral-500 dark:bg-neutral-900 ${focus}`;
const cell = "border-b border-neutral-200 px-2 py-2 dark:border-neutral-700";
const ERROR = "Couldn't load the screener. Refresh to try again.";

// Score params only exist once scores are public; the API rejects them without rule_version.
function query(f: Filters, rv?: string) {
  const q = new URLSearchParams();
  if (f.sector_id) q.set("sector_id", f.sector_id);
  if (f.shariah) q.set("shariah", f.shariah);
  if (rv) {
    if (f.min_score) q.set("min_score", f.min_score);
    if (f.max_score) q.set("max_score", f.max_score);
  }
  return q;
}

export default function Screener({
  initial,
  ruleVersion,
}: {
  initial: Filters;
  ruleVersion?: string;
}) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [applied, setApplied] = useState(initial);
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [result, setResult] = useState<Result | "loading" | "error">("loading");

  useEffect(() => {
    getJson<Sector[]>("/api/sectors")
      .then((s) => setSectors(s ?? []))
      .catch(() => setSectors([]));
  }, []);

  useEffect(() => {
    const q = query(applied, ruleVersion);
    if (ruleVersion) q.set("rule_version", ruleVersion);
    q.set("limit", "100");
    getJson<Result>(`/api/screener?${q}`)
      .then((r) => setResult(r ?? { as_of: "", items: [] }))
      .catch(() => setResult("error"));
  }, [applied, ruleVersion]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const q = query(form, ruleVersion).toString();
    router.replace(q ? `/screener?${q}` : "/screener");
    setResult("loading");
    setApplied({ ...form });
  }

  const set = (k: keyof Filters) => (e: { target: { value: string } }) =>
    setForm({ ...form, [k]: e.target.value });
  const field = (label: string, control: ReactNode) => (
    <label className="flex flex-col gap-1 text-sm font-medium">
      {label}
      {control}
    </label>
  );

  const score = (k: "min_score" | "max_score") => (
    <input
      type="number"
      min={0}
      max={100}
      value={form[k]}
      onChange={set(k)}
      className={input}
    />
  );

  return (
    <>
      <form
        onSubmit={onSubmit}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        {field(
          "Sector",
          <select
            value={form.sector_id}
            onChange={set("sector_id")}
            className={input}
          >
            <option value="">All sectors</option>
            {sectors.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>,
        )}
        {field(
          "Shariah",
          <select
            value={form.shariah}
            onChange={set("shariah")}
            className={input}
          >
            <option value="">Any</option>
            <option value="true">Shariah-compliant only</option>
            <option value="false">Not Shariah-compliant</option>
          </select>,
        )}
        {ruleVersion ? (
          <>
            {field("Min score", score("min_score"))}
            {field("Max score", score("max_score"))}
          </>
        ) : (
          <p className="text-sm text-neutral-700 sm:col-span-2 dark:text-neutral-300">
            Score filters will appear after the methodology review.
          </p>
        )}
        {/* shortcut: no fundamentals source yet; add the filters when one is connected */}
        <p className="text-sm text-neutral-700 sm:col-span-2 dark:text-neutral-300">
          Dividend yield and P/E filters will appear once a fundamentals data
          source is connected.
        </p>
        <button
          type="submit"
          className={`self-start justify-self-start rounded-md bg-blue-700 px-5 py-2.5 font-medium text-white hover:bg-blue-800 ${focus}`}
        >
          Apply filters
        </button>
      </form>
      {result === "loading" ? (
        <p role="status">Loading stocks…</p>
      ) : result === "error" ? (
        <p role="alert">{ERROR}</p>
      ) : result.items.length === 0 ? (
        <p>No stocks match these filters.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="mb-2 text-left text-neutral-700 dark:text-neutral-300">
              {result.items.length} stocks, as of {fmtDate(result.as_of)}
            </caption>
            <thead>
              <tr>
                {[
                  "Stock",
                  "Sector",
                  "Shariah",
                  ...(ruleVersion ? ["Score"] : []),
                ].map((h) => (
                  <th
                    key={h}
                    scope="col"
                    className={`${cell} font-semibold${h === "Sector" ? " hidden sm:table-cell" : ""}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.items.map((s) => (
                <tr key={s.ticker}>
                  <th scope="row" className={`${cell} font-medium`}>
                    <Link href={`/stocks/${s.ticker}`} className={LINK}>
                      {s.name}
                    </Link>{" "}
                    <span className="text-neutral-700 dark:text-neutral-300">
                      {s.ticker}
                    </span>
                  </th>
                  <td className={`${cell} hidden sm:table-cell`}>
                    {s.sector_name}
                  </td>
                  <td className={cell}>{s.is_shariah ? "Yes" : "No"}</td>
                  {ruleVersion && (
                    <td className={cell}>
                      {s.score == null ? (
                        "—"
                      ) : (
                        <span
                          className={`rounded px-2 py-1 whitespace-nowrap ${BAND_CLASS[band(s.score)]}`}
                        >
                          {s.score.toFixed(1)} · {band(s.score)}
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
