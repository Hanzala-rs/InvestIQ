import { expect, test } from "@playwright/test";

test("notification channels load, save, and have screenshots", async ({
  page,
}) => {
  await page.route("**/api/me", (route) =>
    route.fulfill({
      json: {
        id: 1,
        email: "investor@example.com",
        name: null,
        profile: {
          risk_level: "medium",
          horizon: "medium",
          shariah_only: false,
        },
      },
    }),
  );
  let saved: unknown = null;
  await page.route("**/api/me/notifications", (route) => {
    if (route.request().method() === "PUT")
      saved = route.request().postDataJSON();
    return route.fulfill({
      json: saved ?? {
        email: true,
        push: false,
        morning_brief: false,
        alerts_for: "watchlist",
      },
    });
  });

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/profile");
  const brief = page.getByRole("checkbox", { name: /Morning brief/ });
  await expect(
    page.getByRole("checkbox", { name: "Email", exact: true }),
  ).toBeChecked();
  await brief.focus();
  await page.keyboard.press("Space");
  await expect(brief).toBeChecked();
  await page.getByRole("button", { name: "Save channels" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  expect(saved).toMatchObject({ morning_brief: true, email: true });
  await page.screenshot({
    path: "../docs/screenshots/p5-notifications-360.png",
    fullPage: true,
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({
    path: "../docs/screenshots/p5-notifications-1280.png",
    fullPage: true,
  });
});
