"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { fmtDate, getJson } from "../market/ui";
import { BAND_CLASS, LINK, band } from "../sectors/bands";
import { title } from "../text";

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
const input = `min-h-11 rounded-lg border border-line bg-card px-3 py-2 ${focus}`;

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
  const t = useTranslations("Screener");
  const c = useTranslations("Common");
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
    <label className="flex flex-col gap-1 text-sm font-medium text-muted">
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
        className="filters iq-card grid grid-cols-1 items-end gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {field(
          c("sector"),
          <select
            value={form.sector_id}
            onChange={set("sector_id")}
            className={input}
          >
            <option value="">{t("allSectors")}</option>
            {sectors.map((s) => (
              <option key={s.id} value={s.id}>
                {title(s.name)}
              </option>
            ))}
          </select>,
        )}
        {field(
          c("shariah"),
          <select
            value={form.shariah}
            onChange={set("shariah")}
            className={input}
          >
            <option value="">{t("any")}</option>
            <option value="true">{t("shariahOnly")}</option>
            <option value="false">{t("notShariah")}</option>
          </select>,
        )}
        {ruleVersion ? (
          <>
            {field(t("minScore"), score("min_score"))}
            {field(t("maxScore"), score("max_score"))}
          </>
        ) : (
          <p className="text-sm text-muted sm:col-span-2">
            {t("scorePending")}
          </p>
        )}
        {/* shortcut: no fundamentals source yet; add the filters when one is connected */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 sm:col-span-2 lg:col-span-4">
          <button type="submit" className="iq-btn iq-btn-primary">
            {t("apply")}
          </button>
          <p className="text-sm text-muted">{t("fundamentalsPending")}</p>
        </div>
      </form>
      {result === "loading" ? (
        <p role="status" className="text-sm text-muted">
          {t("loadingStocks")}
        </p>
      ) : result === "error" ? (
        <p
          role="alert"
          className="rounded-xl bg-head-soft px-4 py-3 text-sm text-head"
        >
          {t("error")}
        </p>
      ) : result.items.length === 0 ? (
        <p className="iq-card text-muted">{t("noMatch")}</p>
      ) : (
        <div className="iq-card overflow-x-auto max-sm:px-3">
          <table className="iq-table max-sm:[&_td]:px-2 max-sm:[&_th]:px-2">
            <caption className="mb-2 text-left text-sm text-muted">
              {t("caption", {
                count: result.items.length,
                date: fmtDate(result.as_of),
              })}
              {ruleVersion && result.items.every((s) => s.score == null) && (
                <span className="block">{t("stockScoresNote")}</span>
              )}
            </caption>
            <thead>
              <tr>
                {[
                  c("stock"),
                  c("sector"),
                  c("shariah"),
                  ...(ruleVersion ? [c("score")] : []),
                ].map((h, i) => (
                  <th
                    key={i}
                    scope="col"
                    className={i === 1 ? "hidden sm:table-cell" : undefined}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.items.map((s) => (
                <tr key={s.ticker}>
                  <th scope="row" className="font-medium">
                    <Link href={`/stocks/${s.ticker}`} className={LINK}>
                      {s.name}
                    </Link>{" "}
                    <span className="font-mono text-xs text-muted">
                      {s.ticker}
                    </span>
                  </th>
                  <td className="hidden sm:table-cell">
                    {title(s.sector_name)}
                  </td>
                  <td>{s.is_shariah ? c("yes") : c("no")}</td>
                  {ruleVersion && (
                    <td className="iq-num">
                      {s.score == null ? (
                        "—"
                      ) : (
                        <span
                          className={`iq-chip whitespace-nowrap ${BAND_CLASS[band(s.score)]}`}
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
