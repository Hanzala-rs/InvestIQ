"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { emailSignIn } from "./actions";

export default function SignInForm() {
  const t = useTranslations("SignIn");
  const [state, action, pending] = useActionState(emailSignIn, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="email" className="text-sm font-medium text-muted">
        {t("email")}
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="email"
        defaultValue={state.email}
        aria-describedby={state.error ? "signin-error" : undefined}
        className="min-h-11 rounded-lg border border-line bg-card px-3 py-2 text-base"
      />
      {state.error && (
        <p
          id="signin-error"
          role="alert"
          className="rounded-xl bg-head-soft px-4 py-3 text-sm text-head"
        >
          {t("sendError")}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="iq-btn iq-btn-primary"
      >
        {t("submit")}
      </button>
    </form>
  );
}
