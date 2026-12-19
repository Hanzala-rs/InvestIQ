import { createHash } from "node:crypto";

type Db = {
  query: (
    sql: string,
    params: unknown[],
  ) => Promise<{ rows: { sent: number }[] }>;
};

// One statement: the row lock on conflict serialises concurrent requests.
// Fixed window per email; redeeming a link doesn't reset it and a failed send still counts.
const RESERVE = `INSERT INTO signin_throttle (key, window_start, sent) VALUES ($1, now(), 1)
ON CONFLICT (key) DO UPDATE SET
  window_start = CASE WHEN signin_throttle.window_start <= now() - make_interval(secs => $2) THEN now() ELSE signin_throttle.window_start END,
  sent = CASE WHEN signin_throttle.window_start <= now() - make_interval(secs => $2) THEN 1 ELSE signin_throttle.sent + 1 END
RETURNING sent`;

/** Reserves one sign-in email for this address; false when the window's limit is used up. */
// shortcut: rows are never deleted (one per address that asked for a link); add a cleanup job for
// rows older than the window before user counts grow.
export async function reserveSignInEmail(
  db: Db,
  email: string,
  limit = 3,
  windowSeconds = 900,
): Promise<boolean> {
  const key = createHash("sha256")
    .update(email.trim().toLowerCase())
    .digest("hex");
  const { rows } = await db.query(RESERVE, [key, windowSeconds]);
  return rows[0].sent <= limit;
}
