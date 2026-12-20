import { expect, test } from "@playwright/test";

const ev = (date: string, kind: string, title: string, confirmed = false) => ({
  date,
  kind,
  title,
  source_url: "https://www.sbp.org.pk/m_policy/index.htm",
  confirmed,
  affected_groups:
    kind === "cpi_release"
      ? [
          { group: "technology", direction: "headwind" },
          { group: "food_consumer", direction: "headwind" },
        ]
      : [
          { group: "banks", direction: "tailwind" },
          { group: "cement", direction: "headwind" },
          { group: "autos", direction: "headwind" },
        ],
  exposure:
    kind === "cpi_release" ? [] : [{ ticker: "LUCK", direction: "headwind" }],
});

test("calendar lists events by month with exposure, and has screenshots", async ({
  page,
}) => {
  await page.route("**/api/me/calendar", (route) =>
    route.fulfill({
      json: [
        ev(
          "2027-01-26",
          "policy_rate_meeting",
          "SBP Monetary Policy Committee meeting",
        ),
        ev("2027-02-02", "cpi_release", "PBS CPI release (January)", true),
      ],
    }),
  );
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/calendar");
  await expect(
    page.getByRole("heading", { level: 2, name: "Jan 2027" }),
  ).toBeVisible();
  await expect(page.getByText("Not confirmed")).toHaveCount(1);
  await expect(page.getByText(/LUCK \(Headwind\)/)).toBeVisible();
  await page.screenshot({
    path: "../docs/screenshots/p5-calendar-360.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({
    path: "../docs/screenshots/p5-calendar-1280.png",
    fullPage: true,
  });
});
