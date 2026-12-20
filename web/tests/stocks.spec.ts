import { expect, test } from "@playwright/test";

// P3.5 UI evidence: stock page. Synthetic data only.
const day = (offset: number) =>
  new Date(Date.now() + 5 * 3_600_000 - offset * 86_400_000)
    .toISOString()
    .slice(0, 10);

test("stock page with price, score and flows", async ({ page }) => {
  await page.route("**/api/stocks/HBL", (route) =>
    route.fulfill({
      json: {
        ticker: "HBL",
        name: "Habib Bank Limited",
        sector_id: 1,
        is_shariah: false,
        listed: true,
      },
    }),
  );
  await page.route("**/api/stocks/HBL/prices*", (route) =>
    route.fulfill({
      json: Array.from({ length: 60 }, (_, n) => ({
        date: day(n),
        open: 150,
        high: 155,
        low: 145,
        close: +(150 + 10 * Math.sin(n / 6) - n * 0.2).toFixed(2),
        volume: 1_000_000 + n * 1000,
      })),
    }),
  );
  await page.route("**/api/stocks/HBL/scores*", (route) =>
    route.fulfill({
      json: [0, 1, 2].map((n) => ({
        date: day(n),
        rule_version: "v1",
        total: 66.4 - n * 2,
        components: { macro: { score: 70.1, weight: 0.6 } },
      })),
    }),
  );
  await page.route("**/api/sectors/1/flows*", (route) =>
    route.fulfill({
      json: [
        ["foreign_corporates", -1_250_000],
        ["mutual_funds", 830_000],
        ["individuals", 0],
      ].map(([investor_type, net_usd]) => ({
        date: day(0),
        investor_type,
        net_usd,
        net_pkr: null,
      })),
    }),
  );

  // P5.3: SSE is route-mocked; the real source is the mock feed via Redis.
  await page.route("**/api/live/HBL", (route) =>
    route.fulfill({
      contentType: "text/event-stream",
      body: `event: tick\ndata: ${JSON.stringify({ ticker: "HBL", ts: "2026-12-20T05:00:00+00:00", price: 151.5, volume: 10, source: "mock" })}\n\n`,
    }),
  );
  await page.goto("/stocks/HBL");
  await expect(
    page.getByRole("heading", { level: 1, name: "Habib Bank Limited" }),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: /Closing price/ })).toBeVisible();
  await expect(
    page.getByRole("row", { name: /Foreign corporates/ }),
  ).toContainText("outflow");
  await expect(
    page.getByText("Educational information, not investment advice."),
  ).toBeVisible();
  await expect(page.getByText("Mock feed")).toBeVisible();
  await expect(
    page.getByText("151.50 PKR at 10:00:00 PKT", { exact: true }).first(), // visible copy; 2nd is the sr-only announcement
  ).toBeVisible();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({
      path: `../docs/screenshots/p3-stock-${width}.png`,
      fullPage: true,
    });
    await page.locator("section[aria-labelledby=price]").screenshot({
      path: `../docs/screenshots/p5-live-${width}.png`,
    });
  }
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 768, height: 800 });
  await page.screenshot({
    path: "../docs/screenshots/p3-stock-dark-768.png",
    fullPage: true,
  });
});
