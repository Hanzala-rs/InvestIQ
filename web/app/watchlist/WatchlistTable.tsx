"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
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

export default function WatchlistTable() {
  const t = useTranslations("Watchlist");
  const c = useTranslations("Common");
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
    if (res?.status === 401) return setAlert(c("sessionEnded"));
    if (!res?.ok) return setAlert(t("removeError", { ticker }));
    setItems((cur) =>
      Array.isArray(cur) ? cur.filter((i) => i.ticker !== ticker) : cur,
    );
    setStatus(t("removed", { ticker }));
  }

  if (items === "loading")
    return (
      <p role="status" className="text-sm text-muted">
        {t("loading")}
      </p>
    );
  if (items === "signedOut")
    return (
      <p className="iq-card text-muted">
        {t("signedOut")}{" "}
        <Link href="/signin" className={LINK}>
          {c("signIn")}
        </Link>
      </p>
    );
  if (items === "error")
    return (
      <p
        role="alert"
        className="rounded-xl bg-head-soft px-4 py-3 text-sm text-head"
      >
        {t("error")}
      </p>
    );

  return (
    <>
      <p aria-live="polite" className="text-sm font-medium">
        {status}
      </p>
      {alert && (
        <p
          role="alert"
          className="rounded-xl bg-head-soft px-4 py-3 text-sm text-head"
        >
          {alert}
        </p>
      )}
      {items.length === 0 ? (
        <p className="iq-card text-muted">
          {t.rich("empty", {
            link: (chunks) => (
              <Link href="/screener" className={LINK}>
                {chunks}
              </Link>
            ),
          })}
        </p>
      ) : (
        <div className="iq-card overflow-x-auto">
          <table className="iq-table max-sm:[&_td]:px-2 max-sm:[&_th]:px-2">
            <thead>
              <tr>
                {[c("stock"), t("added"), ""].map((h, i) => (
                  <th key={i} scope="col">
                    {h || <span className="sr-only">{t("actions")}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.ticker}>
                  <td>
                    <Link
                      href={`/stocks/${encodeURIComponent(i.ticker)}`}
                      className={LINK}
                    >
                      {i.name}
                    </Link>{" "}
                    <span className="font-mono text-xs text-muted">
                      {i.ticker}
                    </span>
                  </td>
                  <td className="iq-num">{pktDate(i.added_at)}</td>
                  <td className="text-right">
                    <button
                      type="button"
                      onClick={() => remove(i.ticker)}
                      aria-label={t("removeLabel", { ticker: i.ticker })}
                      className="iq-btn"
                    >
                      {t("remove")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
