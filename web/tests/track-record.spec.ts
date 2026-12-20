import { expect, test } from "@playwright/test";

// P5.5 UI evidence: track record with hits, misses, neutral and pending rows. Synthetic data.
const items = [
  ["Commercial Banks", "tailwind", 72.4, 4.8, "hit"],
  ["Cement", "tailwind", 63.1, -3.2, "miss"],
  ["Autos", "headwind", 31.5, -5.1, "hit"],
  ["Power", "headwind", 36.2, 2.4, "miss"],
  ["Fertilizer", "neutral", 50.3, 1.1, "neutral"],
  ["Technology", "tailwind", 68, null, "pending"],
].map(([entity, signal, score, outcome, result], i) => ({
  created_at: `2026-0${9 - i}-15T12:00:00Z`,
  entity,
  signal,
  score,
  outcome,
  result,
}));

for (const width of [360, 1280]) {
  test(`track record shows hits and misses at ${width}px`, async ({ page }) => {
    await page.route("**/api/track-record*", (route) =>
      route.fulfill({
        json: {
          rule_version: "v1",
          horizon: "3m",
          summary: {
            count: 6,
            with_outcome: 5,
            hits: 2,
            misses: 2,
            hit_rate: 0.5,
            avg_return: -0.0,
          },
          items,
        },
      }),
    );
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/track-record");
    await expect(page.getByRole("row", { name: /Cement/ })).toContainText(
      "Miss",
    );
    await expect(page.getByRole("row", { name: /Autos/ })).toContainText("Hit");
    await expect(page.getByText("2 of 4 directional signals")).toBeVisible();
    await expect(
      page.getByText("Past signals do not promise future results."),
    ).toBeVisible();
    await page.screenshot({
      path: `../docs/screenshots/p5-track-record-${width}.png`,
      fullPage: true,
    });
  });
}
