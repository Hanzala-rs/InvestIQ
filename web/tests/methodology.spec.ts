import { expect, test } from "@playwright/test";

// P6 UI evidence: methodology page with the release-to-score path.
test("methodology page", async ({ page }) => {
  await page.goto("/methodology");
  await expect(
    page.getByRole("heading", { level: 1, name: "How the scores work" }),
  ).toBeVisible();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({
      path: `../docs/screenshots/p6-methodology-${width}.png`,
      fullPage: true,
    });
  }
});
