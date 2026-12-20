import { expect, test } from "@playwright/test";

// P6 UI evidence: /api/chat mocked; floating Assistant opens, answers with a source, Esc closes.
test("assistant chat answers with sources", async ({ page }) => {
  await page.route("**/api/chat", (route) =>
    route.fulfill({
      json: {
        answer:
          "Technology & Communication has the strongest outlook with a score of 88.1, a tailwind band [1]. Oil & Gas Exploration follows at 81.9, helped by brent [1]. Worth watching: the SBP meeting on 26 January 2027 [2].",
        citations: [
          {
            n: 1,
            title: "InvestIQ sector scores, 20 Dec 2026 (rule v1)",
            url: "/sectors",
          },
          {
            n: 2,
            title: "Upcoming macro events (InvestIQ calendar)",
            url: "/calendar",
          },
        ],
        used_fallback: false,
      },
    }),
  );
  await page.goto("/methodology");
  await page.getByRole("button", { name: "Assistant" }).click();
  const dialog = page.getByRole("dialog", { name: "InvestIQ Assistant" });
  await expect(page.getByLabel("Message")).toBeFocused();
  await dialog
    .getByRole("button", {
      name: "Which sectors have the strongest outlook right now?",
    })
    .click();
  await expect(
    dialog.getByRole("link", { name: /InvestIQ sector scores/ }),
  ).toBeVisible();
  await expect(
    dialog.getByText("Educational information, not investment advice."),
  ).toBeVisible();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({ path: `../docs/screenshots/p6-chat-${width}.png` });
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Assistant" })).toBeFocused();
});
