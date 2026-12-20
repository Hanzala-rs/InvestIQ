import { expect, test } from "@playwright/test";

// P4.5 UI evidence: API mocked, answer shows a clickable source.
test("ask the economy shows a cited answer", async ({ page }) => {
  await page.route("**/api/ask", (route) =>
    route.fulfill({
      json: {
        answer: "The policy rate was kept at 11 percent [1].",
        citations: [
          {
            n: 1,
            title: "Monetary Policy Statement",
            url: "https://www.sbp.org.pk/",
            published: "2026-11-03",
          },
        ],
        used_fallback: false,
      },
    }),
  );
  await page.goto("/ask");
  await page.getByLabel("Your question").fill("What is the policy rate?");
  await page.getByRole("button", { name: "Ask" }).click();
  await expect(
    page.getByRole("link", { name: "Monetary Policy Statement" }),
  ).toBeVisible();
  await expect(
    page.getByText("Educational information, not investment advice."),
  ).toBeVisible();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({
      path: `../docs/screenshots/p4-ask-${width}.png`,
      fullPage: true,
    });
  }
});
