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

  if (events === "loading")
    return (
      <p role="status" className="text-sm text-muted">
        {t("loading")}
      </p>
    );
  if (events === "error")
    return (
      <p
        role="alert"
        className="rounded-xl bg-head-soft px-4 py-3 text-sm text-head"
      >
        {t("error")}
      </p>
    );
  if (events.length === 0)
    return <p className="iq-card text-muted">{t("empty")}</p>;

  const months = new Map<string, CalEvent[]>();
  for (const e of events)
    months.set(e.date.slice(0, 7), [
      ...(months.get(e.date.slice(0, 7)) ?? []),
      e,
    ]);
  return (
    <>
      {!signedIn && (
        <p className="text-sm text-muted">
          {t("signInHint")}{" "}
          <Link href="/signin" className={LINK}>
            {c("signIn")}
          </Link>
        </p>
      )}
      {[...months].map(([month, list]) => (
        <section
          key={month}
          aria-labelledby={`m-${month}`}
          className="iq-card flex flex-col gap-3"
        >
          <h2 id={`m-${month}`} className="text-lg font-semibold">
            {fmtDate(`${month}-01`).replace(/^1 /, "")}
          </h2>
          <ul className="flex flex-col divide-y divide-line">
            {list.map((e) => (
              <li
                key={`${e.date}-${e.title}`}
                className="py-3 first:pt-0 last:pb-0"
              >
                <p className="flex flex-wrap items-center gap-2">
                  <span className="iq-num font-medium">{fmtDate(e.date)}</span>
                  <span className="iq-chip bg-neutral-soft text-neutral">
                    {t(`kind.${e.kind}`)}
                  </span>
                  {!e.confirmed && (
                    <span className="iq-chip border border-line text-muted">
                      {t("notConfirmed")}
                    </span>
                  )}
                </p>
                <p className="mt-1">
                  <a href={e.source_url} className={LINK}>
                    {e.title}
                  </a>
                </p>
                <p className="mt-1 text-sm text-muted">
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
