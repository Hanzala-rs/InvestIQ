"use server";

import { signIn } from "@/auth";

export async function emailSignIn(formData: FormData) {
  await signIn("nodemailer", {
    email: formData.get("email"),
    redirectTo: "/profile",
  });
}
