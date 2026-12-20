import { expect, test, type Page } from "@playwright/test";

// PR #34 UI evidence: send failure, expired session, dark signed-out link. Synthetic data only.
async function capture(page: Page, state: string) {
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({
      path: `../docs/screenshots/p3-${state}-${width}.png`,
      fullPage: true,
    });
  }
}

const profile = {
  id: "u1",
  email: "person@example.test",
  name: null,
  profile: { risk_level: "medium", horizon: "medium", shariah_only: false },
};

test("sign-in send failure shows an alert", async ({ page }) => {
  // EMAIL_SERVER is unset in the standard e2e env, so the send fails.
  await page.goto("/signin");
  await page.getByLabel("Email").fill("someone@example.test");
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.locator("#signin-error")).toContainText(
    "We couldn't send a sign-in email",
  );
  await capture(page, "signin-error");
});

test("expired session on save asks to sign in again", async ({ page }) => {
  await page.route("**/api/me", (route) => route.fulfill({ json: profile }));
  await page.route("**/api/me/profile", (route) =>
    route.fulfill({ status: 401, json: { detail: "Not signed in" } }),
  );
  await page.goto("/profile");
  await page.getByRole("radio", { name: "High" }).check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Your session has ended")).toBeVisible();
  await capture(page, "profile-expired");
});

test.describe("dark mode", () => {
  test.use({ colorScheme: "dark" });
  test("signed-out profile shows a sign-in link", async ({ page }) => {
    await page.route("**/api/me", (route) =>
      route.fulfill({ status: 401, json: { detail: "Not signed in" } }),
    );
    await page.goto("/profile");
    await expect(
      page.getByText("Please sign in to see your profile."),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /sign in/i })).toBeVisible();
    await capture(page, "profile-signedout-dark");
  });
});
