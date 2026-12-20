import { expect, test } from "@playwright/test";

// P3.10 UI evidence: Roman Urdu via the header toggle. Synthetic data only.
test("switch the market page to Roman Urdu", async ({ page }) => {
  await page.route("**/api/macro/*", (route) =>
    route.fulfill({ status: 404, json: { detail: "Not found" } }),
  );
  await page.route("**/api/scores/sectors*", (route) =>
    route.fulfill({ status: 404, json: { detail: "No scores" } }),
  );
  await page.goto("/market");
  await expect(page.getByRole("button", { name: "English" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Roman Urdu" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Market ka jaiza" }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "ur-Latn");
  await expect(
    page.getByRole("button", { name: "Roman Urdu" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByText("Educational information, not investment advice."),
  ).toBeVisible();
  await expect(page.getByText("Abhi koi sector score nahin.")).toBeVisible();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({
      path: `../docs/screenshots/p3-i18n-ur-${width}.png`,
      fullPage: true,
    });
  }
});
