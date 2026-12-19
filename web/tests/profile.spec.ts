import { expect, test } from "@playwright/test";

test("profile page loads, saves a change, and has screenshots", async ({
  page,
}) => {
  await page.route("**/api/me", (route) =>
    route.fulfill({
      json: {
        id: "u1",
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
  await page.route("**/api/me/profile", (route) =>
    route.fulfill({
      json: { risk_level: "high", horizon: "medium", shariah_only: false },
    }),
  );

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/profile");
  await expect(
    page.getByRole("heading", { level: 1, name: "Your profile" }),
  ).toBeVisible();
  await expect(page.getByText("investor@example.com")).toBeVisible();
  await page.screenshot({
    path: "../docs/screenshots/p3-profile-360.png",
    fullPage: true,
  });

  await page.getByRole("radio", { name: "High" }).check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({
    path: "../docs/screenshots/p3-profile-1280.png",
    fullPage: true,
  });
});
