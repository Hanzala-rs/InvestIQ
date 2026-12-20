"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fmtDate } from "../market/ui";
import { LINK } from "../sectors/bands";

export type Item = { ticker: string; name: string; added_at: string };

const pktDate = (iso: string) =>
  fmtDate(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(
      new Date(iso),
    ),
  );
const cell = "border-b border-neutral-200 px-2 py-2 dark:border-neutral-700";

export default function WatchlistTable() {
  const [items, setItems] = useState<
    Item[] | "loading" | "signedOut" | "error"
  >("loading");
  const [status, setStatus] = useState("");
  const [alert, setAlert] = useState("");

  useEffect(() => {
    fetch("/api/me/watchlist")
      .then(async (res) => {
        if (res.status === 401) return setItems("signedOut");
        if (!res.ok) return setItems("error");
        setItems((await res.json()) as Item[]);
      })
      .catch(() => setItems("error"));
  }, []);

  async function remove(ticker: string) {
    setStatus("");
    setAlert("");
    const res = await fetch(`/api/me/watchlist/${encodeURIComponent(ticker)}`, {
      method: "DELETE",
    }).catch(() => null);
    if (res?.status === 401)
      return setAlert("Your session has ended. Please sign in again.");
    if (!res?.ok) return setAlert(`Couldn't remove ${ticker}. Try again.`);
    setItems((cur) =>
      Array.isArray(cur) ? cur.filter((i) => i.ticker !== ticker) : cur,
    );
    setStatus(`Removed ${ticker}.`);
  }

  if (items === "loading") return <p role="status">Loading your watchlist…</p>;
  if (items === "signedOut")
    return (
      <p>
        Please sign in to see your watchlist.{" "}
        <Link href="/signin" className={LINK}>
          Sign in
        </Link>
      </p>
    );
  if (items === "error")
    return (
      <p role="alert">
        Couldn&apos;t load your watchlist. Refresh to try again.
      </p>
    );

  return (
    <>
      <p aria-live="polite" className="text-sm font-medium">
        {status}
      </p>
      {alert && <p role="alert">{alert}</p>}
      {items.length === 0 ? (
        <p>
          Your watchlist is empty. Add stocks from their pages or the{" "}
          <Link href="/screener" className={LINK}>
            screener
          </Link>
          .
        </p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              {["Stock", "Added", ""].map((h, i) => (
                <th key={i} scope="col" className={`${cell} font-semibold`}>
                  {h || <span className="sr-only">Actions</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.ticker}>
                <td className={cell}>
                  <Link
                    href={`/stocks/${encodeURIComponent(i.ticker)}`}
                    className={LINK}
                  >
                    {i.name}
                  </Link>{" "}
                  <span className="text-neutral-600 dark:text-neutral-400">
                    {i.ticker}
                  </span>
                </td>
                <td className={cell}>{pktDate(i.added_at)}</td>
                <td className={`${cell} text-right`}>
                  <button
                    type="button"
                    onClick={() => remove(i.ticker)}
                    aria-label={`Remove ${i.ticker}`}
                    className="rounded-md border border-neutral-400 px-3 py-1.5 font-medium hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:hover:bg-neutral-800 dark:focus-visible:outline-blue-300"
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
