import { expect, test } from "@playwright/test";

// P5.7 UI evidence: rate simulator. Synthetic data only.
const ROWS: [string, number, number, string, string][] = [
  ["Commercial Banks", 72.4, 61.1, "tailwind", "tailwind"],
  ["Fertilizer", 48.9, 52.3, "neutral", "neutral"],
  ["Power", 55, 61.2, "neutral", "tailwind"],
  ["Cement", 35.1, 43.6, "headwind", "neutral"],
  ["Autos", 28.6, 41.4, "headwind", "neutral"],
];

test("rate simulator table and screenshots", async ({ page }) => {
  await page.route("**/api/simulate/policy-rate*", (route) =>
    route.fulfill({
      json: {
        as_of: "2026-12-20",
        change_bp: Number(
          new URL(route.request().url()).searchParams.get("change_bp"),
        ),
        rule_version: "v1",
        note: "A what-if on our scoring rules, not a forecast.",
        items: ROWS.map(([name, b, s, bb, sb], i) => ({
          sector_id: i + 1,
          name,
          base_total: b,
          simulated_total: s,
          delta: Math.round((s - b) * 10) / 10,
          base_band: bb,
          simulated_band: sb,
        })).sort((a, b) => a.delta - b.delta),
      },
    }),
  );
  await page.goto("/simulate");
  await expect(
    page.getByRole("heading", { level: 1, name: "Rate simulator" }),
  ).toBeVisible();
  await expect(page.getByRole("row", { name: /Cement/ })).toContainText(
    "Headwind → Neutral",
  );
  await expect(page.getByText("not a forecast")).toBeVisible();
  await expect(
    page.getByText("Educational information, not investment advice."),
  ).toBeVisible();
  const select = page.getByLabel(/policy rate/i);
  await select.focus();
  await page.keyboard.press("ArrowDown");
  await expect(select).toHaveValue("-125");
  await select.selectOption("-100");
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({
      path: `../docs/screenshots/p5-simulate-${width}.png`,
      fullPage: true,
    });
  }
});
