import NextAuth from "next-auth";
import Nodemailer from "next-auth/providers/nodemailer";
import PostgresAdapter from "@auth/pg-adapter";
import { Pool } from "pg";

// Pool connects on first query, so builds and tests without a database don't fail.
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Config is a function so it is read per request, not at build time
// (the Nodemailer provider throws when EMAIL_SERVER is missing).
// Tables come from the backend Alembic migration (Auth.js adapter schema).
export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  const printLinkInDev =
    process.env.NODE_ENV !== "production" && !process.env.EMAIL_SERVER;
  return {
    adapter: PostgresAdapter(pool),
    session: { strategy: "database" },
    providers: [
      Nodemailer(
        printLinkInDev
          ? {
              // Placeholder: nothing is sent, the link is printed instead.
              server: "smtp://localhost:25",
              from: process.env.EMAIL_FROM,
              sendVerificationRequest: ({ identifier, url }) => {
                console.info(`[dev] sign-in link for ${identifier}: ${url}`);
              },
            }
          : { server: process.env.EMAIL_SERVER, from: process.env.EMAIL_FROM },
      ),
    ],
    pages: { signIn: "/signin", verifyRequest: "/signin/check-email" },
  };
});
