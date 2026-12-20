import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import Dashboard, { Kpis, latestRelease } from "./Dashboard";

afterEach(() => vi.unstubAllGlobals());

const pt = (period: string, value: number) => ({
  period,
  release_date: period,
  value,
  unit: "pct",
});

test("KPI cards show mood, extremes, policy rate, CPI YoY and band counts", () => {
  const items = [
    { sector_id: 1, name: "Banks", total: 72 },
    { sector_id: 2, name: "Cement", total: 50 },
    { sector_id: 3, name: "Autos", total: 31 },
  ];
  render(
    <Kpis
      sectors={{ date: "2026-12-19", items, hists: [] }}
      macro={{
        policy: [pt("2026-10-31", 11), pt("2026-11-30", 10.5)],
        cpi: [pt("2026-11-30", 4.8)],
        usd: null,
      }}
    />,
  );
  expect(screen.getByText("51.0")).toBeInTheDocument(); // (72+50+31)/3
  expect(screen.getByText("Banks")).toBeInTheDocument();
  expect(screen.getByText("Autos")).toBeInTheDocument();
  expect(screen.getByText("10.5%")).toBeInTheDocument();
  expect(screen.getByText("−0.5 vs 31 Oct 2026")).toBeInTheDocument();
  expect(screen.getByText("4.8%")).toBeInTheDocument();
  expect(screen.getByText("1 / 1")).toBeInTheDocument();
});

test("every card shows an empty state when nothing is published", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url === "/api/auth/session"
        ? Response.json({ user: { email: "a@b.c" } })
        : url === "/api/me/watchlist"
          ? Response.json([])
          : new Response(null, { status: 404 }),
    ),
  );
  render(<Dashboard ruleVersion="v1" />);
  expect(
    (await screen.findAllByText("No sector scores yet.")).length,
  ).toBeGreaterThan(0);
  expect(await screen.findByText("No upcoming events.")).toBeInTheDocument();
  expect(
    await screen.findByText("Nothing on your watchlist yet."),
  ).toBeInTheDocument();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("as-of falls back to the latest macro release", () => {
  expect(
    latestRelease({
      policy: [pt("2026-10-31", 11)],
      cpi: [{ ...pt("2026-11-30", 4.8), release_date: "2026-12-12" }],
      usd: "error",
    }),
  ).toBe("2026-12-12");
});
