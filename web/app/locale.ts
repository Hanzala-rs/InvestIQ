"use server";

import { cookies } from "next/headers";

// Setting a cookie in a server action re-renders the current route in the new locale.
export async function setLocale(form: FormData) {
  const lang = form.get("lang") === "ur-roman" ? "ur-roman" : "en";
  (await cookies()).set("lang", lang, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}
