"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { Item } from "./WatchlistTable";

// Hidden unless the signed-in watchlist loads, so signed-out visitors see nothing.
export default function WatchButton({ ticker }: { ticker: string }) {
  const t = useTranslations("Stock");
  const c = useTranslations("Common");
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState("");
  // A response only counts if no newer request was sent after it.
  const version = useRef(0);

  useEffect(() => {
    const sent = ++version.current;
    fetch("/api/me/watchlist")
      .then(async (res) => {
        if (!res.ok || sent !== version.current) return;
        const list = (await res.json()) as Item[];
        setOn(list.some((i) => i.ticker === ticker));
      })
      .catch(() => {});
  }, [ticker]);

  async function toggle() {
    const sent = ++version.current;
    setBusy(true);
    setAlert("");
    let msg = t("watchError");
    const res = await fetch(`/api/me/watchlist/${encodeURIComponent(ticker)}`, {
      method: on ? "DELETE" : "PUT",
    }).catch(() => null);
    if (res?.ok) msg = "";
    else if (res?.status === 409) msg = t("watchFull");
    else if (res?.status === 401) msg = c("sessionEnded");
    setBusy(false);
    if (sent !== version.current) return;
    if (!msg) setOn(!on);
    setAlert(msg);
  }

  if (on === null) return null;
  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        className="rounded-md border border-blue-700 px-4 py-2 font-medium text-blue-800 hover:bg-blue-50 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:text-blue-300 dark:hover:bg-neutral-800 dark:focus-visible:outline-blue-300"
      >
        {on ? t("watchOn") : t("watchAdd")}
      </button>
      {alert && <p role="alert">{alert}</p>}
    </div>
  );
}
