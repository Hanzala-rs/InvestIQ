import { expect, test } from "@playwright/test";

// P3.7 UI evidence: comparator. Synthetic data only.
const day = (n: number) =>
  new Date(Date.now() + 5 * 3_600_000 - n * 86_400_000)
    .toISOString()
    .slice(0, 10);
const STOCKS: Record<string, [string, number, boolean, number, number | null]> =
  {
    HBL: ["Habib Bank Limited", 1, false, 182.4, 66.4],
    MEBL: ["Meezan Bank Limited", 1, true, 341.1, 35.2],
    OGDC: ["Oil & Gas Development Company", 2, true, 221.75, null],
  };

test("compare three stocks side by side", async ({ page }) => {
  await page.route("**/api/sectors", (route) =>
    route.fulfill({
      json: [
        { id: 1, name: "Commercial Banks" },
        { id: 2, name: "Oil & Gas Exploration" },
      ],
    }),
  );
  // Answers only the tickers asked for, so screenshots match the request.
  await page.route("**/api/compare*", (route) => {
    const q = new URL(route.request().url()).searchParams;
    expect(q.get("rule_version")).toBe("v1");
    return route.fulfill({
      json: {
        as_of: day(0),
        rule_version: "v1",
        items: q
          .get("tickers")!
          .split(",")
          .map((t) => {
            const [name, sector_id, is_shariah, close, total] = STOCKS[t];
            return {
              ticker: t,
              name,
              sector_id,
              is_shariah,
              close: { date: day(1), close },
              score:
                total == null ? null : { date: day(1), total, components: {} },
            };
          }),
      },
    });
  });

  await page.goto("/compare?tickers=HBL,MEBL,OGDC");
  await expect(
    page.getByRole("heading", { level: 1, name: "Compare stocks" }),
  ).toBeVisible();
  await expect(page.getByRole("columnheader")).toHaveCount(4);
  await expect(page.getByRole("row", { name: /^Score \d/ })).toContainText(
    "66.4 · Tailwind",
  );
  await expect(page.getByRole("row", { name: /^Score \d/ })).toContainText(
    "35.2 · Headwind",
  );
  await expect(
    page.getByText("Educational information, not investment advice."),
  ).toBeVisible();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({
      path: `../docs/screenshots/p3-compare-${width}.png`,
      fullPage: true,
    });
  }
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 768, height: 800 });
  await page.screenshot({
    path: "../docs/screenshots/p3-compare-dark-768.png",
    fullPage: true,
  });
});
