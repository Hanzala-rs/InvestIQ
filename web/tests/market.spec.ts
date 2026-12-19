import { expect, test, type Page } from "@playwright/test";

// P3.3 UI evidence: market overview states. Synthetic data only.
// Calendar days in Asia/Karachi (UTC+5, no DST), matching the page's "today".
const day = (offset: number) =>
  new Date(Date.now() + 5 * 3_600_000 - offset * 86_400_000)
    .toISOString()
    .slice(0, 10);

async function capture(page: Page, state: string) {
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({
      path: `../docs/screenshots/p3-market-${state}-${width}.png`,
      fullPage: true,
    });
  }
}

function macro(series_id: string, releaseAgo: number, values: number[]) {
  return {
    series_id,
    as_of: day(0),
    points: values.map((value, i) => ({
      period: day(releaseAgo + 30 * (values.length - 1 - i)),
      release_date: day(releaseAgo + 30 * (values.length - 1 - i)),
      value,
      unit: "%",
      source: "synthetic",
    })),
  };
}

const sectors = (date: string, totals: [string, number][]) => ({
  date,
  items: totals.map(([name, total]) => ({
    sector_id: name.toLowerCase(),
    name,
    rule_version: "v1",
    total,
    components: {},
  })),
});

test("market overview ready", async ({ page }) => {
  await page.route("**/api/macro/*", (route) => {
    const id = route.request().url().split("/").pop()!;
    if (id === "SBP_FX_RESERVES")
      return route.fulfill({ status: 404, json: { detail: "Not found" } });
    return route.fulfill({ json: macro(id, 5, [10, 11]) });
  });
  await page.route("**/api/scores/sectors*", (route) => {
    const prev = new URL(route.request().url()).searchParams.get("date");
    return route.fulfill({
      json: prev
        ? sectors(prev, [
            ["Banking", 62],
            ["Cement", 55],
            ["Energy", 50],
          ])
        : sectors(day(0), [
            ["Banking", 70],
            ["Cement", 48],
            ["Energy", 50],
          ]),
    });
  });
  await page.goto("/market");
  await expect(
    page.getByRole("heading", { level: 1, name: "Market overview" }),
  ).toBeVisible();
  await expect(
    page.getByText("Educational information, not investment advice."),
  ).toBeVisible();
  await expect(page.getByRole("row", { name: /up/ }).first()).toBeVisible();
  await expect(page.getByText("Not released yet")).toBeVisible();
  await expect(page.getByRole("row", { name: /Banking/ })).toBeVisible();
  await capture(page, "ready");
});

test("market overview errors", async ({ page }) => {
  await page.route("**/api/macro/*", (route) =>
    route.fulfill({ status: 500, json: { detail: "boom" } }),
  );
  await page.route("**/api/scores/sectors*", (route) =>
    route.fulfill({ status: 500, json: { detail: "boom" } }),
  );
  await page.goto("/market");
  await expect(
    page.getByText("Couldn't load macro data. Refresh to try again."),
  ).toBeVisible();
  await expect(
    page.getByText("Couldn't load sector scores. Refresh to try again."),
  ).toBeVisible();
  await capture(page, "error");
});

test("market overview empty scores and stale macro", async ({ page }) => {
  await page.route("**/api/macro/*", (route) =>
    route.fulfill({
      json: macro(route.request().url().split("/").pop()!, 90, [10, 10]),
    }),
  );
  await page.route("**/api/scores/sectors*", (route) =>
    route.fulfill({ status: 404, json: { detail: "No scores" } }),
  );
  await page.goto("/market");
  await expect(page.getByText("(may be out of date)").first()).toBeVisible();
  await expect(page.getByText("No sector scores yet.")).toBeVisible();
  await capture(page, "empty-stale");
});
