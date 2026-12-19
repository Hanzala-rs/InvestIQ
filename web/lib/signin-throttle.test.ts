import { expect, test, vi } from "vitest";
import { tooManySignInEmails } from "./signin-throttle";

test("blocks at the limit with a parameterised query", async () => {
  const db = { query: vi.fn().mockResolvedValue({ rows: [{ n: "3" }] }) };
  expect(await tooManySignInEmails(db, " A@Example.com ")).toBe(true);
  expect(db.query).toHaveBeenCalledWith(expect.stringContaining("$1"), [
    "a@example.com",
  ]);
  db.query.mockResolvedValue({ rows: [{ n: 2 }] });
  expect(await tooManySignInEmails(db, "a@example.com")).toBe(false);
});
