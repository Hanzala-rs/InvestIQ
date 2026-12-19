"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

type Profile = {
  risk_level: "low" | "medium" | "high";
  horizon: "short" | "medium" | "long";
  shariah_only: boolean;
};
type Me = { email: string; profile: Profile };

const RISK = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
] as const;
const HORIZON = [
  { value: "short", label: "Short", hint: "under 1 year" },
  { value: "medium", label: "Medium", hint: "1–5 years" },
  { value: "long", label: "Long", hint: "over 5 years" },
] as const;

const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700";

export default function ProfileForm() {
  const [state, setState] = useState<
    "loading" | "ready" | "signedOut" | "error"
  >("loading");
  const [email, setEmail] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);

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
    setSaving(true);
    setStatus("");
    try {
      const res = await fetch("/api/me/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      setStatus(res.ok ? "Saved." : "Couldn't save. Try again.");
    } catch {
      setStatus("Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (state === "loading") return <p role="status">Loading your profile…</p>;
  if (state === "signedOut")
    return (
      <p>
        Please sign in to see your profile.{" "}
        <Link
          href="/signin"
          className={`font-medium text-blue-800 underline ${focus}`}
        >
          Sign in
        </Link>
      </p>
    );
  if (state === "error" || !profile)
    return (
      <p role="alert">Couldn&apos;t load your profile. Refresh to try again.</p>
    );

  const radio = "h-5 w-5 accent-blue-700";
  const legend = "mb-2 text-lg font-semibold";

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      <p className="text-neutral-700 dark:text-neutral-300">
        Signed in as <span className="font-medium">{email}</span>
      </p>

      <fieldset>
        <legend className={legend}>Risk level</legend>
        <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
          {RISK.map((o) => (
            <label key={o.value} className="flex items-center gap-2">
              <input
                type="radio"
                name="risk_level"
                value={o.value}
                checked={profile.risk_level === o.value}
                onChange={() => setProfile({ ...profile, risk_level: o.value })}
                className={`${radio} ${focus}`}
              />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={legend}>Time horizon</legend>
        <div className="flex flex-col gap-2">
          {HORIZON.map((o) => (
            <label key={o.value} className="flex items-center gap-2">
              <input
                type="radio"
                name="horizon"
                value={o.value}
                checked={profile.horizon === o.value}
                onChange={() => setProfile({ ...profile, horizon: o.value })}
                className={`${radio} ${focus}`}
              />
              {o.label}
              <span className="text-sm text-neutral-600 dark:text-neutral-400">
                ({o.hint})
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={profile.shariah_only}
          onChange={(e) =>
            setProfile({ ...profile, shariah_only: e.target.checked })
          }
          className={`h-5 w-5 accent-blue-700 ${focus}`}
        />
        Show Shariah-compliant stocks only
      </label>

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={saving}
          className={`rounded-md bg-blue-700 px-5 py-2.5 font-medium text-white hover:bg-blue-800 disabled:opacity-60 ${focus}`}
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <p aria-live="polite" className="text-sm font-medium">
          {status}
        </p>
      </div>
    </form>
  );
}
