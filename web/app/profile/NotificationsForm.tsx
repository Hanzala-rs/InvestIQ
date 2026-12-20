"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";

type Prefs = {
  email: boolean;
  push: boolean;
  morning_brief: boolean;
  alerts_for: "watchlist" | "off";
};
const CHANNELS = ["email", "push", "morning_brief"] as const;

const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300";

function toBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const b64 = (b64url + "=".repeat((4 - (b64url.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

export default function NotificationsForm() {
  const t = useTranslations("Notifications");
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState("");
  const [pushStatus, setPushStatus] = useState("");

  useEffect(() => {
    fetch("/api/me/notifications")
      .then(async (res) =>
        res.ok ? setPrefs((await res.json()) as Prefs) : setFailed(true),
      )
      .catch(() => setFailed(true));
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    let msg = t("saveError");
    try {
      const res = await fetch("/api/me/notifications", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prefs),
      });
      if (res.ok) msg = t("saved");
    } catch {
      // network error: keep the retry message
    }
    setStatus(msg);
  }

  async function enablePush() {
    const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!key || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      return setPushStatus(t("pushUnsupported"));
    }
    try {
      if ((await Notification.requestPermission()) !== "granted") {
        return setPushStatus(t("pushDenied"));
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: toBytes(key),
      });
      const res = await fetch("/api/me/push-subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      setPushStatus(res.ok ? t("pushEnabled") : t("saveError"));
    } catch {
      setPushStatus(t("saveError"));
    }
  }

  if (failed) return <p role="alert">{t("error")}</p>;
  if (!prefs) return null; // ProfileForm already shows loading / sign-in states

  return (
    <form
      onSubmit={onSubmit}
      aria-labelledby="notif-title"
      className="flex flex-col gap-4 border-t border-neutral-200 pt-6 dark:border-neutral-800"
    >
      <h2 id="notif-title" className="text-xl font-semibold">
        {t("title")}
      </h2>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-lg font-semibold">{t("channels")}</legend>
        {CHANNELS.map((c) => (
          <label key={c} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs[c]}
              onChange={(e) => {
                setStatus("");
                setPrefs({ ...prefs, [c]: e.target.checked });
              }}
              className={`h-5 w-5 accent-blue-700 ${focus}`}
            />
            {t(c)}
          </label>
        ))}
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={prefs.alerts_for === "watchlist"}
            onChange={(e) => {
              setStatus("");
              setPrefs({
                ...prefs,
                alerts_for: e.target.checked ? "watchlist" : "off",
              });
            }}
            className={`h-5 w-5 accent-blue-700 ${focus}`}
          />
          {t("watchlistAlerts")}
        </label>
      </fieldset>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          className={`rounded-md bg-blue-700 px-5 py-2.5 font-medium text-white hover:bg-blue-800 ${focus}`}
        >
          {t("save")}
        </button>
        <button
          type="button"
          onClick={enablePush}
          className={`rounded-md border border-blue-700 px-5 py-2.5 font-medium text-blue-800 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-neutral-900 ${focus}`}
        >
          {t("enablePush")}
        </button>
      </div>
      <p aria-live="polite" className="text-sm font-medium">
        {status} {pushStatus}
      </p>
    </form>
  );
}
