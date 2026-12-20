import { expect, test } from "@playwright/test";

// P3.6 UI evidence: screener. Synthetic data only.
const today = new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10);
const STOCKS = [
  ["HBL", "Habib Bank Limited", "Commercial Banks", false, 66.4],
  ["MEBL", "Meezan Bank Limited", "Commercial Banks", true, 71.2],
  ["LUCK", "Lucky Cement Limited", "Cement", true, 38.5],
  ["OGDC", "Oil & Gas Development Company", "Oil & Gas Exploration", true, 52],
  ["NEW", "Newly Listed Co", "Cement", false, null],
] as const;

test("screener filters and results", async ({ page }) => {
  await page.route("**/api/sectors", (route) =>
    route.fulfill({
      json: ["Commercial Banks", "Cement", "Oil & Gas Exploration"].map(
        (name, i) => ({ id: i + 1, name, rule_group: "x" }),
      ),
    }),
  );
  // Applies the filters like the real endpoint, so screenshots match the form.
  await page.route("**/api/screener*", (route) => {
    const q = new URL(route.request().url()).searchParams;
    const min = q.get("min_score"),
      max = q.get("max_score");
    const shariah = q.get("shariah");
    const rows = STOCKS.filter(
      ([, , , isShariah, score]) =>
        (shariah === null || String(isShariah) === shariah) &&
        ((min === null && max === null) ||
          (score !== null &&
            (min === null || score >= Number(min)) &&
            (max === null || score <= Number(max)))),
    );
    return route.fulfill({
      json: {
        as_of: today,
        rule_version: "v1",
        items: rows.map(([ticker, name, sector_name, is_shariah, score]) => ({
          ticker,
          name,
          sector_id: 1,
          sector_name,
          is_shariah,
          score,
          score_date: score == null ? null : today,
        })),
      },
    });
  });

  await page.goto("/screener?shariah=true");
  await expect(
    page.getByRole("heading", { level: 1, name: "Screener" }),
  ).toBeVisible();
  await expect(page.getByLabel("Shariah")).toHaveValue("true");
  await expect(page.getByRole("row", { name: /Lucky Cement/ })).toContainText(
    "Headwind",
  );
  await page.getByLabel("Min score").fill("50");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/min_score=50/);
  await expect(page.getByRole("row", { name: /Lucky Cement/ })).toHaveCount(0);
  await expect(page.getByRole("row", { name: /Habib Bank/ })).toHaveCount(0);
  await expect(
    page.getByText("Educational information, not investment advice."),
  ).toBeVisible();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({
      path: `../docs/screenshots/p3-screener-${width}.png`,
      fullPage: true,
    });
  }
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 768, height: 800 });
  await page.screenshot({
    path: "../docs/screenshots/p3-screener-dark-768.png",
    fullPage: true,
  });
});
