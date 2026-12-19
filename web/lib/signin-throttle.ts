type Db = {
  query: (
    sql: string,
    params: unknown[],
  ) => Promise<{ rows: { n: string | number }[] }>;
};

// Unexpired tokens = links sent in the last 15 minutes (provider maxAge).
export async function tooManySignInEmails(
  db: Db,
  email: string,
  limit = 3,
): Promise<boolean> {
  const { rows } = await db.query(
    "SELECT count(*) AS n FROM verification_token WHERE identifier = $1 AND expires > now()",
    [email.trim().toLowerCase()],
  );
  return Number(rows[0]?.n ?? 0) >= limit;
}
