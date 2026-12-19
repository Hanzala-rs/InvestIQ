/*
 * Real magic-link sign-in → database session → profile saved through FastAPI.
 * Skipped unless E2E_AUTH is set. Run locally from the repo root:
 *   1. docker compose -f infra/docker-compose.yml --env-file .env up -d --wait postgres mailpit
 *   2. uv run alembic -c backend/alembic.ini upgrade head          (DATABASE_URL from .env)
 *   3. uv run --with uvicorn uvicorn app.main:app --app-dir backend --port 8000  (same DATABASE_URL)
 *   4. cd web && E2E_AUTH=1 DATABASE_URL=<same> EMAIL_SERVER=smtp://127.0.0.1:1025 \
 *        EMAIL_FROM="InvestIQ <no-reply@localhost>" AUTH_SECRET=$(openssl rand -base64 32) \
 *        API_URL=http://127.0.0.1:8000 pnpm exec playwright test tests/auth-flow.spec.ts
 * Mail goes to Mailpit (http://localhost:8025); nothing is sent to a real inbox.
 */
import { expect, test } from "@playwright/test";

const MAILPIT = "http://localhost:8025/api/v1";

test.skip(
  !process.env.E2E_AUTH,
  "needs Postgres, FastAPI and Mailpit — see header",
);

async function signInLink(email: string): Promise<string> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const list = await (await fetch(`${MAILPIT}/messages`)).json();
    const msg = list.messages?.find((m: { To: { Address: string }[] }) =>
      m.To.some((t) => t.Address === email),
    );
    if (msg) {
      const full = await (await fetch(`${MAILPIT}/message/${msg.ID}`)).json();
      const url =
        /https?:\/\/\S+\/api\/auth\/callback\/nodemailer\?[^\s"<>]+/.exec(
          full.Text || full.HTML,
        )?.[0];
      if (url) return url.replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no sign-in email for ${email} in Mailpit`);
}

test("magic link signs in and the profile persists", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.test`;
  await page.goto("/signin");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page).toHaveURL(/\/signin\/check-email$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Check your email" }),
  ).toBeVisible();

  const link = await signInLink(email);
  await expect(page.locator("body")).not.toContainText(link);

  await page.goto(link);
  await expect(page).toHaveURL(/\/profile/);
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.locator("body")).not.toContainText(link);

  await page.getByRole("radio", { name: "High" }).check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("radio", { name: "High" })).toBeChecked();
});
