import { expect, test, type Page } from "@playwright/test";

// P3.4 UI evidence: sector heatmap + detail. Synthetic data only.
const day = (offset: number) =>
  new Date(Date.now() + 5 * 3_600_000 - offset * 86_400_000)
    .toISOString()
    .slice(0, 10);

const NAMES = [
  "Commercial Banks",
  "Cement",
  "Fertilizer",
  "Oil & Gas Exploration Companies",
  "Power",
  "Autos",
  "Textile Composite",
  "Technology",
];
const TOTALS = [72.4, 35.1, 48.9, 81.2, 55, 28.6, 61.3, 44.7];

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
  await page.route("**/api/sectors", (route) =>
    route.fulfill({
      json: NAMES.map((name, i) => ({ id: i + 1, name, rule_group: "x" })),
    }),
  );
  const drivers = {
    banks_policy_rate: {
      signal: "policy_rate",
      direction: "tailwind",
      contribution: 0.62,
      as_of_month: day(30).slice(0, 7),
    },
    banks_private_credit: {
      signal: "private_credit",
      direction: "tailwind",
      contribution: 0.31,
      as_of_month: day(30).slice(0, 7),
    },
    banks_remittances: {
      signal: "remittances",
      missing: "insufficient history (12 < 24)",
    },
  };
  await page.route("**/api/explanations/**", (route) =>
    route.fulfill({
      json: {
        kind: "sector",
        subject: "1",
        date: day(0),
        rule_version: "v1",
        lang: "en",
        text: WHY,
        used_fallback: false,
        prompt_version: "p1",
      },
    }),
  );
  await page.route("**/api/sectors/1/scores*", (route) =>
    route.fulfill({
      json: [0, 1, 2, 3].map((n) => ({
        date: day(n),
        rule_version: "v1",
        total: 72.4 - n * 3,
        components: {
          macro: { score: 72.4 - n * 3, weight: 1, components: drivers },
        },
      })),
    }),
  );
}

const WHY =
  "Commercial Banks scores 72.4 today. Policy rate adds +0.62 and private credit adds +0.31.";

async function shot(page: Page, name: string, widths: number[]) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({
      path: `../docs/screenshots/p3-sectors-${name}-${width}.png`,
      fullPage: true,
    });
  }
}

test("sector heatmap and detail", async ({ page }) => {
  await mock(page);
  await page.goto("/sectors");
  await expect(
    page.getByRole("heading", { level: 1, name: "Sectors" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Commercial Banks/ }),
  ).toContainText("Tailwind");
  await expect(
    page.getByText("Educational information, not investment advice."),
  ).toBeVisible();
  await shot(page, "heatmap", [360, 1280]);
  await page.emulateMedia({ colorScheme: "dark" });
  await shot(page, "heatmap-dark", [768]);
  await page.emulateMedia({ colorScheme: "light" });

  await page.getByRole("link", { name: /Commercial Banks/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Commercial Banks" }),
  ).toBeVisible();
  await expect(page.getByRole("row", { name: /Policy rate/ })).toContainText(
    "+0.62",
  );
  // The previous route stays mounted but hidden after client navigation; scope to the visible main.
  await expect(
    page
      .getByRole("main")
      .getByText("Educational information, not investment advice."),
  ).toBeVisible();
  await shot(page, "detail", [360, 1280]);
  await expect(page.getByRole("main").getByText(WHY)).toBeVisible();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({
      path: `../docs/screenshots/p4-explanation-${width}.png`,
      fullPage: true,
    });
  }
});
