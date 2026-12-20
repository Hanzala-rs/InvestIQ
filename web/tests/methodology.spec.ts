import { expect, test } from "@playwright/test";

// P3.9 UI evidence: static methodology page.
test("methodology page", async ({ page }) => {
  await page.goto("/methodology");
  await expect(
    page.getByRole("heading", { level: 1, name: "How the scores work" }),
  ).toBeVisible();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({
      path: `../docs/screenshots/p3-methodology-${width}.png`,
      fullPage: true,
    });
  }
});
