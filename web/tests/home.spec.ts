import { expect, test } from "@playwright/test";

test("home page loads with heading and disclaimer", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "InvestIQ" }),
  ).toBeVisible();
  await expect(
    page.getByText("Educational information, not investment advice."),
  ).toBeVisible();
});
