import { createHash } from "node:crypto";
import { expect, test, vi } from "vitest";
import { reserveSignInEmail } from "./signin-throttle";

test("reserves by hashed email and stops past the limit", async () => {
  const db = { query: vi.fn().mockResolvedValue({ rows: [{ sent: 3 }] }) };
  expect(await reserveSignInEmail(db, " A@Example.com ")).toBe(true);
  const key = createHash("sha256").update("a@example.com").digest("hex");
  expect(db.query).toHaveBeenCalledWith(
    expect.stringContaining("ON CONFLICT"),
    [key, 900],
  );
  db.query.mockResolvedValue({ rows: [{ sent: 4 }] });
  expect(await reserveSignInEmail(db, "a@example.com")).toBe(false);
});
