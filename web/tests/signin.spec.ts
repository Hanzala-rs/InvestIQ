import { expect, test } from "@playwright/test";

test("sign-in page loads with a labelled email field", async ({ page }) => {
  await page.goto("/signin");
  await expect(
    page.getByRole("heading", { level: 1, name: "Sign in" }),
  ).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({
      path: `../docs/screenshots/p3-signin-${width}.png`,
      fullPage: true,
    });
  }
});
