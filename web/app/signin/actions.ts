"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";

export type SignInState = { error?: string; email?: string };

export async function emailSignIn(
  _prev: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const email = String(formData.get("email") ?? "");
  const failed = {
    email,
    error:
      "We couldn't send a sign-in email. Wait a few minutes and try again.",
  };
  let url: string;
  try {
    // redirect: false so the address bar shows our page, not /api/auth/verify-request.
    url = await signIn("nodemailer", {
      email,
      redirectTo: "/profile",
      redirect: false,
    });
  } catch (error) {
    if (!(error instanceof AuthError)) throw error;
    return failed;
  }
  if (new URL(url, "http://localhost").searchParams.has("error")) return failed;
  redirect("/signin/check-email");
}
