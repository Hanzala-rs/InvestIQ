import { render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import SectorDetail from "./[id]/SectorDetail";
import SectorHeatmap from "./SectorHeatmap";

afterEach(() => vi.unstubAllGlobals());

function stub(routes: Record<string, unknown>) {
  const fetchMock = vi.fn(async (url: string) =>
    url in routes
      ? Response.json(routes[url])
      : new Response(null, { status: 404 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const item = (
  sector_id: number,
  name: string,
  total: number,
  rule_version = "v1",
) => ({
  sector_id,
  name,
  total,
  rule_version,
});

test("heatmap tiles show band words, link to the sector, ignore other rule versions", async () => {
  stub({
    "/api/scores/sectors?rule_version=v1": {
      date: "2026-12-19",
      items: [
        item(1, "Banks", 72.34),
        item(2, "Cement", 50),
        item(3, "Autos", 31),
        item(4, "Old", 90, "v0"),
      ],
    },
  });
  render(<SectorHeatmap ruleVersion="v1" />);
  const banks = await screen.findByRole("link", { name: /Banks/ });
  expect(banks).toHaveAttribute("href", "/sectors/1");
  expect(banks).toHaveTextContent(/72\.3\s*Tailwind/);
  expect(screen.getByRole("link", { name: /Cement/ })).toHaveTextContent(
    "Neutral",
  );
  expect(screen.getByRole("link", { name: /Autos/ })).toHaveTextContent(
    "Headwind",
  );
  expect(screen.queryByText("Old")).toBeNull();
});

test("detail shows the score breakdown and macro drivers from components", async () => {
  const components = {
    macro: {
      score: 65.5,
      weight: 1,
      components: {
        banks_policy_rate: {
          signal: "policy_rate",
          direction: "tailwind",
          contribution: 0.42,
          as_of_month: "2026-11",
        },
        banks_remittances: { signal: "remittances", missing: "no data" },
      },
    },
  };
  stub({
    "/api/sectors": [{ id: 1, name: "Banks", rule_group: "banks" }],
    "/api/sectors/1/scores?limit=30&rule_version=v1": [
      { date: "2026-12-19", rule_version: "v1", total: 65.5, components },
      { date: "2026-12-19", rule_version: "v0", total: 10, components: {} },
    ],
  });
  render(<SectorDetail id="1" ruleVersion="v1" />);
  expect(
    await screen.findByRole("heading", { level: 1, name: "Banks" }),
  ).toBeInTheDocument();
  const row = (name: string) =>
    screen.getByRole("rowheader", { name }).closest("tr")!;
  expect(row("Macro")).toHaveTextContent("Macro65.51");
  expect(row("Policy rate")).toHaveTextContent(
    "Policy rateTailwind+0.42Nov 2026",
  );
  expect(row("Remittances")).toHaveTextContent("No data (no data)");
  const recent = screen.getByRole("table", { name: /Last 1 scores/ });
  expect(within(recent).getAllByRole("row")).toHaveLength(2);
});

test("scores hidden: review message and no fetch", () => {
  const fetchMock = stub({});
  render(<SectorHeatmap />);
  render(<SectorDetail id="1" />);
  expect(
    screen.getAllByText(
      "Sector scores will appear here after the methodology review.",
    ),
  ).toHaveLength(2);
  expect(fetchMock).not.toHaveBeenCalled();
});
