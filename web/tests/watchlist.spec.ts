import { expect, test } from "@playwright/test";

test("watchlist lists, removes, empties, and has screenshots", async ({
  page,
}) => {
  let list = ["AAA", "BBB", "CCC"].map((t, i) => ({
    ticker: t,
    name: `Example ${t} Ltd`,
    added_at: `2026-12-1${i}T06:00:00Z`,
  }));
  await page.route("**/api/me/watchlist**", (route) => {
    const req = route.request();
    const t = decodeURIComponent(req.url().split("/").pop() ?? "");
    if (req.method() === "DELETE") {
      list = list.filter((i) => i.ticker !== t);
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: list });
  });

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/watchlist");
  await expect(
    page.getByRole("heading", { level: 1, name: "Your watchlist" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^Remove/ })).toHaveCount(3);
  await page.screenshot({
    path: "../docs/screenshots/p3-watchlist-360.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({
    path: "../docs/screenshots/p3-watchlist-1280.png",
    fullPage: true,
  });

  for (const t of ["AAA", "BBB", "CCC"]) {
    await page.getByRole("button", { name: `Remove ${t}` }).click();
    await expect(page.getByText(`Removed ${t}.`)).toBeVisible();
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await page.reload();
  await expect(page.getByText(/Your watchlist is empty/)).toBeVisible();
  await page.screenshot({
    path: "../docs/screenshots/p3-watchlist-empty-360.png",
    fullPage: true,
  });
});
