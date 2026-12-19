import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import MarketOverview from "./MarketOverview";

afterEach(() => vi.unstubAllGlobals());

const pt = (value: number, d: string) => ({
  period: d,
  release_date: d,
  value,
  unit: "%",
  source: "SBP",
});

function stub(routes: Record<string, unknown>) {
  const fetchMock = vi.fn(async (url: string) =>
    url in routes
      ? Response.json(routes[url])
      : new Response(null, { status: 404 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

test("macro rows show the change in words; a 404 series is not released yet", async () => {
  stub({
    "/api/macro/SBP_POLICY_RATE": {
      points: [pt(12, "2026-11-01"), pt(11.5, "2026-12-01")],
    },
  });
  render(<MarketOverview showScores={false} />);
  const row = (
    await screen.findByRole("rowheader", { name: "Policy rate" })
  ).closest("tr")!;
  expect(row).toHaveTextContent("11.5 %−0.5 down1 Dec 2026");
  const cpi = screen
    .getByRole("rowheader", { name: "CPI index" })
    .closest("tr")!;
  expect(cpi).toHaveTextContent("Not released yet");
});

test("scores hidden: review message and no scores fetch", async () => {
  const fetchMock = stub({});
  render(<MarketOverview showScores={false} />);
  expect(
    screen.getByText(
      "Sector scores will appear here after the methodology review.",
    ),
  ).toBeInTheDocument();
  await screen.findByRole("table");
  expect(fetchMock.mock.calls.map(([u]) => u)).not.toContainEqual(
    expect.stringContaining("/api/scores"),
  );
});

test("sector moves sorted by absolute change, new sectors last", async () => {
  const s = (sector_id: number, name: string, total: number) => ({
    sector_id,
    name,
    total,
  });
  stub({
    "/api/scores/sectors": {
      date: "2026-12-19",
      items: [
        s(1, "Banks", 61),
        s(2, "Cement", 40),
        s(3, "Oil", 55),
        s(4, "Tech", 70),
      ],
    },
    "/api/scores/sectors?date=2026-12-18": {
      date: "2026-12-18",
      items: [s(1, "Banks", 60), s(2, "Cement", 45), s(3, "Oil", 55)],
    },
  });
  render(<MarketOverview showScores />);
  await screen.findByText(/Biggest score changes/);
  const rows = screen
    .getAllByRole("row")
    .slice(-4)
    .map((r) => r.textContent);
  expect(rows).toEqual([
    "Cement40.0−5.0 down",
    "Banks61.0+1.0 up",
    "Oil55.00.0 no change",
    "Tech70.0—",
  ]);
});
