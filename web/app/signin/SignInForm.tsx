"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { emailSignIn } from "./actions";

export default function SignInForm() {
  const t = useTranslations("SignIn");
  const [state, action, pending] = useActionState(emailSignIn, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="email" className="font-medium">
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
        className="rounded-md border border-neutral-500 bg-transparent px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
      />
      {state.error && (
        <p
          id="signin-error"
          role="alert"
          className="text-red-700 dark:text-red-400"
        >
          {t("sendError")}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60"
      >
        {t("submit")}
      </button>
    </form>
  );
}
