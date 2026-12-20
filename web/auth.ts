import NextAuth, { AuthError } from "next-auth";
import Nodemailer from "next-auth/providers/nodemailer";
import PostgresAdapter from "@auth/pg-adapter";
import { Pool } from "pg";
import { reserveSignInEmail } from "@/lib/signin-throttle";

// Pool connects on first query, so builds and tests without a database don't fail.
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Same type/kind as Auth.js's EmailSignInError (not exported by next-auth):
// the API route redirects to /signin?error=EmailSignInError.
class EmailSignInError extends AuthError {
  static type = "EmailSignInError";
  static kind = "signIn";
}

// Config is a function so it is read per request, not at build time
// Tables come from the backend Alembic migration (Auth.js adapter schema).
export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  const mailer = Nodemailer({
    // The provider rejects an empty server; sending is refused below when it is unset,
    // so session reads (e.g. /profile) still work without SMTP.
    server: process.env.EMAIL_SERVER || "smtp://email-server-not-set.invalid",
    from: process.env.EMAIL_FROM,
    maxAge: 15 * 60,
  });
  return {
    adapter: PostgresAdapter(pool),
    session: { strategy: "database" },
    providers: [
      {
        ...mailer,
        // Single path for the server action and POST /api/auth/signin/nodemailer.
        // Errors carry no address or link, so logs never hold credentials.
        async sendVerificationRequest(params) {
          if (!process.env.EMAIL_SERVER) {
            throw new EmailSignInError("EMAIL_SERVER is not set");
          }
          if (!(await reserveSignInEmail(pool, params.identifier))) {
            throw new EmailSignInError("sign-in email limit reached");
          }
          try {
            await mailer.sendVerificationRequest(params);
          } catch {
            throw new EmailSignInError("sign-in email could not be sent");
          }
        },
      },
    ],
    pages: { signIn: "/signin", verifyRequest: "/signin/check-email" },
  };
});
