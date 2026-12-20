import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import StockDetail from "./[ticker]/StockDetail";

afterEach(() => vi.unstubAllGlobals());

const STOCK = {
  ticker: "HBL",
  name: "Habib Bank",
  sector_id: 1,
  is_shariah: false,
};

// Routes match on the path without the query; unknown paths return 404.
function stub(routes: Record<string, unknown>) {
  const fetchMock = vi.fn(async (url: string) => {
    const key = Object.keys(routes).find((k) => url.split("?")[0] === k);
    return key
      ? Response.json(routes[key])
      : new Response(null, { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

test("price chart and table render from prices; empty prices show a message", async () => {
  stub({
    "/api/stocks/HBL": STOCK,
    "/api/stocks/HBL/prices": [
      { date: "2026-12-18", close: 105.5, volume: 2000 },
      { date: "2026-12-17", close: 100, volume: 1000 },
    ],
  });
  const { unmount } = render(<StockDetail ticker="HBL" />);
  expect(
    await screen.findByRole("img", {
      name: "Closing price from 100.00 on 17 Dec 2026 to 105.50 on 18 Dec 2026",
    }),
  ).toBeInTheDocument();
  expect(screen.getByRole("row", { name: /18 Dec 2026/ })).toHaveTextContent(
    "2,000",
  );
  unmount();

  stub({ "/api/stocks/HBL": STOCK, "/api/stocks/HBL/prices": [] });
  render(<StockDetail ticker="HBL" />);
  expect(await screen.findByText(/No price data yet/)).toBeInTheDocument();
});

test("scores are gated: no fetch before review, band word and breakdown after", async () => {
  const fetchMock = stub({ "/api/stocks/HBL": STOCK });
  const { unmount } = render(<StockDetail ticker="HBL" />);
  expect(
    await screen.findByText(/after the methodology review/),
  ).toBeInTheDocument();
  expect(
    fetchMock.mock.calls.some(([u]) => String(u).includes("/scores")),
  ).toBe(false);
  unmount();

  stub({
    "/api/stocks/HBL": STOCK,
    "/api/stocks/HBL/scores": [
      {
        date: "2026-12-18",
        rule_version: "v1",
        total: 64.2,
        components: { macro: { score: 70, weight: 0.6 } },
      },
    ],
  });
  render(<StockDetail ticker="HBL" ruleVersion="v1" />);
  expect(await screen.findByText(/Score 64\.2 · Tailwind/)).toBeInTheDocument();
  expect(screen.getByRole("row", { name: /Macro/ })).toHaveTextContent("70.0");
});

test("sector flows are summed per investor type with inflow/outflow words", async () => {
  stub({
    "/api/stocks/HBL": STOCK,
    "/api/sectors/1/flows": [
      {
        date: "2026-12-18",
        investor_type: "foreign_corporates",
        net_usd: -300,
        net_pkr: null,
      },
      {
        date: "2026-12-17",
        investor_type: "foreign_corporates",
        net_usd: 100,
        net_pkr: null,
      },
      {
        date: "2026-12-18",
        investor_type: "mutual_funds",
        net_usd: 1500,
        net_pkr: null,
      },
    ],
  });
  render(<StockDetail ticker="HBL" />);
  expect(
    await screen.findByRole("row", { name: /Foreign corporates/ }),
  ).toHaveTextContent("−200 · outflow");
  expect(screen.getByRole("row", { name: /Mutual funds/ })).toHaveTextContent(
    "+1,500 · inflow",
  );
  expect(screen.getByText(/as of 18 Dec 2026/)).toBeInTheDocument();
});
