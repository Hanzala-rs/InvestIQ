"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { fmtDate } from "../market/ui";
import { LINK } from "../sectors/bands";

type Direction = "tailwind" | "headwind";
export type CalEvent = {
  date: string; // Pakistan date, YYYY-MM-DD
  kind: "policy_rate_meeting" | "cpi_release" | "other";
  title: string;
  source_url: string;
  confirmed: boolean;
  affected_groups: { group: string; direction: Direction }[];
  exposure?: { ticker: string; direction: Direction }[];
};

const label = (g: string) => g.replace(/_/g, " ");

export default function Calendar() {
  const t = useTranslations("Calendar");
  const c = useTranslations("Common");
  const [events, setEvents] = useState<CalEvent[] | "loading" | "error">(
    "loading",
  );
  const [signedIn, setSignedIn] = useState(true);

  useEffect(() => {
    (async () => {
      let res = await fetch("/api/me/calendar");
      if (res.status === 401) {
        setSignedIn(false);
        res = await fetch("/api/calendar");
      }
      if (!res.ok) throw new Error(String(res.status));
      setEvents((await res.json()) as CalEvent[]);
    })().catch(() => setEvents("error"));
  }, []);

  if (events === "loading") return <p role="status">{t("loading")}</p>;
  if (events === "error") return <p role="alert">{t("error")}</p>;
  if (events.length === 0) return <p>{t("empty")}</p>;

  const months = new Map<string, CalEvent[]>();
  for (const e of events)
    months.set(e.date.slice(0, 7), [
      ...(months.get(e.date.slice(0, 7)) ?? []),
      e,
    ]);
  return (
    <>
      {!signedIn && (
        <p className="text-sm">
          {t("signInHint")}{" "}
          <Link href="/signin" className={LINK}>
            {c("signIn")}
          </Link>
        </p>
      )}
      {[...months].map(([month, list]) => (
        <section key={month} aria-labelledby={`m-${month}`}>
          <h2 id={`m-${month}`} className="mb-2 text-xl font-semibold">
            {fmtDate(`${month}-01`).replace(/^1 /, "")}
          </h2>
          <ul className="flex flex-col gap-3">
            {list.map((e) => (
              <li
                key={`${e.date}-${e.title}`}
                className="rounded border border-neutral-200 p-3 dark:border-neutral-700"
              >
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{fmtDate(e.date)}</span>
                  <span className="rounded bg-neutral-100 px-2 py-0.5 text-sm dark:bg-neutral-800">
                    {t(`kind.${e.kind}`)}
                  </span>
                  {!e.confirmed && (
                    <span className="rounded border border-amber-700 px-2 py-0.5 text-sm text-amber-800 dark:border-amber-400 dark:text-amber-300">
                      {t("notConfirmed")}
                    </span>
                  )}
                </p>
                <p className="mt-1">
                  <a href={e.source_url} className={LINK}>
                    {e.title}
                  </a>
                </p>
                <p className="mt-1 text-sm">
                  {t("affected")}{" "}
                  {e.affected_groups.length
                    ? e.affected_groups
                        .map((a) => `${label(a.group)} (${t(a.direction)})`)
                        .join(", ")
                    : t("none")}
                </p>
                {e.exposure && (
                  <p className="mt-1 text-sm font-medium">
                    {t("yourWatchlist")}{" "}
                    {e.exposure.length
                      ? e.exposure
                          .map((x) => `${x.ticker} (${t(x.direction)})`)
                          .join(", ")
                      : t("noExposure")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
