import { expect, test } from "@playwright/test";

test("home page opens the dashboard with the disclaimer", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByText("Educational information, not investment advice."),
  ).toBeVisible();
});
