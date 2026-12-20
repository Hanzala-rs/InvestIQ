"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";

type Profile = {
  risk_level: "low" | "medium" | "high";
  horizon: "short" | "medium" | "long";
  shariah_only: boolean;
};
type Me = { email: string; profile: Profile };

// Values double as message keys (Profile.low, Profile.shortHint, …).
const RISK = ["low", "medium", "high"] as const;
const HORIZON = ["short", "medium", "long"] as const;

const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300";

function SignInLink() {
  const c = useTranslations("Common");
  return (
    <Link
      href="/signin"
      className={`font-medium text-blue-800 underline dark:text-blue-300 ${focus}`}
    >
      {c("signIn")}
    </Link>
  );
}

export default function ProfileForm() {
  const t = useTranslations("Profile");
  const c = useTranslations("Common");
  const EXPIRED = c("sessionEnded");
  const [state, setState] = useState<
    "loading" | "ready" | "signedOut" | "error"
  >("loading");
  const [email, setEmail] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  // Bumped on every edit and save; a save response only counts if nothing changed since it was sent.
  const version = useRef(0);

  function edit(next: Profile) {
    version.current++;
    setStatus("");
    setProfile(next);
  }

  useEffect(() => {
    fetch("/api/me")
      .then(async (res) => {
        if (res.status === 401) return setState("signedOut");
        if (!res.ok) return setState("error");
        const me = (await res.json()) as Me;
        setEmail(me.email);
        setProfile(me.profile);
        setState("ready");
      })
      .catch(() => setState("error"));
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    const sent = ++version.current;
    setSaving(true);
    setStatus("");
    let msg = t("saveError");
    try {
      const res = await fetch("/api/me/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      if (res.ok) msg = t("saved");
      else if (res.status === 401) msg = EXPIRED;
    } catch {
      // network error: keep the retry message
    }
    setSaving(false);
    if (sent === version.current) setStatus(msg);
  }

  if (state === "loading") return <p role="status">{t("loading")}</p>;
  if (state === "signedOut")
    return (
      <p>
        {t("signedOut")} <SignInLink />
      </p>
    );
  if (state === "error" || !profile) return <p role="alert">{t("error")}</p>;

  const radio = "h-5 w-5 accent-blue-700";
  const legend = "mb-2 text-lg font-semibold";

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      <p className="text-neutral-700 dark:text-neutral-300">
        {t("signedInAs")} <span className="font-medium">{email}</span>
      </p>

      <fieldset>
        <legend className={legend}>{t("risk")}</legend>
        <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
          {RISK.map((o) => (
            <label key={o} className="flex items-center gap-2">
              <input
                type="radio"
                name="risk_level"
                value={o}
                checked={profile.risk_level === o}
                onChange={() => edit({ ...profile, risk_level: o })}
                className={`${radio} ${focus}`}
              />
              {t(o)}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={legend}>{t("horizon")}</legend>
        <div className="flex flex-col gap-2">
          {HORIZON.map((o) => (
            <label key={o} className="flex items-center gap-2">
              <input
                type="radio"
                name="horizon"
                value={o}
                checked={profile.horizon === o}
                onChange={() => edit({ ...profile, horizon: o })}
                className={`${radio} ${focus}`}
              />
              {t(o)}
              <span className="text-sm text-neutral-600 dark:text-neutral-400">
                ({t(`${o}Hint`)})
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={profile.shariah_only}
          onChange={(e) => edit({ ...profile, shariah_only: e.target.checked })}
          className={`h-5 w-5 accent-blue-700 ${focus}`}
        />
        {t("shariahOnly")}
      </label>

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={saving}
          className={`rounded-md bg-blue-700 px-5 py-2.5 font-medium text-white hover:bg-blue-800 disabled:opacity-60 ${focus}`}
        >
          {saving ? t("saving") : t("save")}
        </button>
        <p aria-live="polite" className="text-sm font-medium">
          {status}
          {status === EXPIRED && (
            <>
              {" "}
              <SignInLink />
            </>
          )}
        </p>
      </div>
    </form>
  );
}
