import { expect, test, type Page } from "@playwright/test";

// P6 dashboard evidence: synthetic data only, every API mocked.
const day = (offset: number) =>
  new Date(Date.now() + 5 * 3_600_000 - offset * 86_400_000)
    .toISOString()
    .slice(0, 10);
const NAMES = [
  "COMMERCIAL BANKS",
  "CEMENT",
  "FERTILIZER",
  "TECHNOLOGY",
  "POWER",
  "AUTOS",
];
const TOTALS = [72.4, 35.1, 48.9, 81.2, 55, 28.6];

async function mock(page: Page) {
  await page.route("**/api/scores/sectors*", (route) =>
    route.fulfill({
      json: {
        date: day(0),
        items: NAMES.map((name, i) => ({
          sector_id: i + 1,
          name,
          rule_version: "v1",
          total: TOTALS[i],
          components: {},
        })),
      },
    }),
  );
  await page.route(/\/api\/sectors\/(\d+)\/scores/, (route) => {
    const id = Number(
      route
        .request()
        .url()
        .match(/sectors\/(\d+)/)![1],
    );
    route.fulfill({
      json: [0, 30, 60, 90, 120, 150, 180, 210].map((o, k) => ({
        date: day(o),
        rule_version: "v1",
        total:
          TOTALS[id - 1] +
          [0, 1, -0.3, 1.3, 0.6, 1.9, 1.4, 2.2][k] * (id % 2 ? -4 : 3) +
          (k > 1 ? 8 * Math.sin(id * k) : 0),
        components: {},
      })),
    });
  });
  await page.route("**/api/macro/*", (route) => {
    const base = route.request().url().includes("CPI")
      ? 250
      : route.request().url().includes("USD")
        ? 280
        : 12;
    route.fulfill({
      json: {
        points: Array.from({ length: 30 }, (_, i) => ({
          period: day(30 * (30 - i)),
          release_date: day(30 * (30 - i) - 18),
          value: base * (1 + i * 0.004),
          unit: "x",
        })),
      },
    });
  });
  await page.route("**/api/calendar", (route) =>
    route.fulfill({
      json: [
        {
          date: day(-10),
          kind: "policy_rate_meeting",
          title: "SBP Monetary Policy Committee meeting",
          source_url: "https://example.org",
          confirmed: true,
          affected_groups: [],
        },
      ],
    }),
  );
  await page.route("**/api/track-record*", (route) =>
    route.fulfill({
      json: {
        summary: {
          count: 4,
          with_outcome: 2,
          hits: 1,
          misses: 1,
          hit_rate: 0.5,
          avg_return: 1,
        },
        items: [
          {
            created_at: `${day(1)}T10:00:00Z`,
            entity: "banks",
            signal: "tailwind",
            score: 72.4,
            outcome: null,
            result: "pending",
          },
        ],
      },
    }),
  );
  await page.route("**/api/me/watchlist", (route) =>
    route.fulfill({ status: 401, json: {} }),
  );
}

for (const width of [360, 768, 1280]) {
  test(`dashboard at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await mock(page);
    await page.goto("/dashboard");
    await expect(
      page.getByRole("heading", { level: 1, name: "Dashboard" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Technology/ }).first(),
    ).toBeVisible();
    await expect(
      page.getByText("Educational information, not investment advice."),
    ).toBeVisible();
    await expect(page.getByText("50%")).toBeVisible();
    if (width >= 1150)
      await expect(
        page.locator("#assistant-slot #assistant-input"),
      ).toBeVisible();
    else
      await expect(
        page.getByRole("button", { name: "Assistant" }),
      ).toBeVisible();
    const trends = page.locator('[aria-labelledby="d-trends"]');
    await trends.getByRole("button", { name: "Bottom 3" }).click();
    await expect(trends.locator("figcaption")).toContainText("Autos");
    await trends.getByRole("button", { name: "Top 3" }).click();
    await expect(trends.locator("figcaption")).toContainText("Technology");
    await trends.getByRole("button", { name: /Technology/ }).click();
    await expect(trends.locator("polyline[opacity='0.14']")).toHaveCount(2);
    await trends.getByRole("button", { name: /Technology/ }).click();
    await trends.locator("summary").click();
    await expect(trends.locator("table")).toBeVisible();
    await trends.locator("summary").click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.screenshot({
      animations: "disabled",
      path: `../docs/screenshots/p6-dashboard-${width}.png`,
      fullPage: true,
    });
  });
}

test("keyboard navigation from compact dashboard opens the methodology", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await mock(page);
  await page.goto("/");
  await expect(page.getByLabel("Key numbers")).toBeVisible();
  const toggle = page.locator("header summary");
  await toggle.press("Enter");
  const link = page.getByRole("link", { name: "Methodology", exact: true });
  await expect(link).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(link).toBeHidden();
  await toggle.click();
  await link.click();
  await expect(page).toHaveURL(/methodology$/);
  await expect(page.getByRole("button", { name: "Assistant" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
});
