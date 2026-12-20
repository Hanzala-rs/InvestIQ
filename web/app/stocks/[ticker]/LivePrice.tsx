"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

type Tick = {
  ticker: string;
  ts: string;
  price: number;
  volume: number;
  source: string;
};
type State = "connecting" | "unavailable" | Tick;

const ANNOUNCE_MS = 30_000; // screen readers hear at most one price per 30 s
const timePkt = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(iso));

export default function LivePrice({ ticker }: { ticker: string }) {
  const t = useTranslations("Live");
  const [state, setState] = useState<State>("connecting");
  const [announce, setAnnounce] = useState("");
  const [attempt, setAttempt] = useState(0);
  const lastAnnounced = useRef(0);

  useEffect(() => {
    if (typeof EventSource === "undefined") return; // jsdom; every target browser has it
    const es = new EventSource(`/api/live/${encodeURIComponent(ticker)}`);
    const fail = () => {
      es.close();
      setState("unavailable");
    };
    es.addEventListener("tick", (e) => {
      const tick = JSON.parse((e as MessageEvent<string>).data) as Tick;
      setState(tick);
      if (Date.now() - lastAnnounced.current >= ANNOUNCE_MS) {
        lastAnnounced.current = Date.now();
        setAnnounce(
          t("price", { price: tick.price.toFixed(2), time: timePkt(tick.ts) }),
        );
      }
    });
    es.addEventListener("unavailable", fail);
    // Dropped streams auto-reconnect; give up only once the browser has (bad status/type).
    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) fail();
    };
    return () => es.close();
  }, [ticker, attempt, t]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {state === "connecting" ? (
        <p role="status">{t("connecting")}</p>
      ) : state === "unavailable" ? (
        <>
          <p role="alert">{t("unavailable")}</p>
          <button
            type="button"
            className="rounded border border-neutral-400 px-3 py-1 hover:bg-neutral-100 focus-visible:outline-2 dark:hover:bg-neutral-800"
            onClick={() => {
              setState("connecting");
              setAttempt((n) => n + 1);
            }}
          >
            {t("retry")}
          </button>
        </>
      ) : (
        <>
          <p className="text-lg font-semibold tabular-nums">
            {t("price", {
              price: state.price.toFixed(2),
              time: timePkt(state.ts),
            })}
          </p>
          {state.source === "mock" && (
            <span className="rounded bg-amber-100 px-2 py-0.5 text-sm font-medium text-amber-900 dark:bg-amber-900 dark:text-amber-100">
              {t("mockFeed")}
            </span>
          )}
        </>
      )}
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>
    </div>
  );
}
