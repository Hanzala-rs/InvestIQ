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

// A number value is a bare status code; anything else is a 200 JSON body.
function stub(routes: Record<string, unknown>) {
  const fetchMock = vi.fn(async (url: string) =>
    typeof routes[url] === "number"
      ? new Response(null, { status: routes[url] as number })
      : url in routes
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
  render(<MarketOverview />);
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
  render(<MarketOverview />);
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

const s = (sector_id: number, name: string, total: number, rv = "v1") => ({
  sector_id,
  name,
  total,
  rule_version: rv,
});
const LATEST = "/api/scores/sectors?rule_version=v1";
const PREV = "/api/scores/sectors?date=2026-12-18&rule_version=v1";
const latest = {
  date: "2026-12-19",
  items: [s(2, "Cement", 40), s(1, "Banks", 61)],
};

test("sector moves sorted by absolute change, new sectors last", async () => {
  stub({
    [LATEST]: {
      date: "2026-12-19",
      items: [
        s(1, "Banks", 61),
        s(2, "Cement", 40),
        s(3, "Oil", 55),
        s(4, "Tech", 70),
      ],
    },
    [PREV]: {
      date: "2026-12-18",
      items: [s(1, "Banks", 60), s(2, "Cement", 45), s(3, "Oil", 55)],
    },
  });
  render(<MarketOverview ruleVersion="v1" />);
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

test("only the approved rule version is requested and shown", async () => {
  const fetchMock = stub({
    [LATEST]: {
      date: "2026-12-19",
      items: [s(1, "Banks", 61), s(1, "Banks", 40, "v2")],
    },
    [PREV]: { date: "2026-12-18", items: [s(1, "Banks", 60)] },
  });
  render(<MarketOverview ruleVersion="v1" />);
  await screen.findByText(/Biggest score changes/);
  expect(screen.getAllByRole("row").at(-1)).toHaveTextContent(
    "Banks61.0+1.0 up",
  );
  expect(fetchMock.mock.calls.map(([u]) => u)).toEqual(
    expect.arrayContaining([LATEST, PREV]),
  );
});

test("macro row failures: 404 not released, 500 couldn't load, no alert", async () => {
  stub({
    "/api/macro/SBP_POLICY_RATE": { points: [pt(12, "2026-12-01")] },
    "/api/macro/SBP_USDPKR": 500,
  });
  render(<MarketOverview />);
  expect(await screen.findByText("Couldn't load")).toBeInTheDocument();
  expect(screen.getAllByText("Not released yet")).toHaveLength(2);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("first run: no earlier run, sorted by name, no ranking", async () => {
  stub({ [LATEST]: latest });
  render(<MarketOverview ruleVersion="v1" />);
  await screen.findByText("No earlier run to compare with yet.");
  expect(screen.queryByText(/Biggest score changes/)).toBeNull();
  expect(screen.getAllByRole("row").at(-2)).toHaveTextContent("Banks61.0");
});

test("earlier run fails: alert and no ranked table", async () => {
  stub({ [LATEST]: latest, [PREV]: 500 });
  render(<MarketOverview ruleVersion="v1" />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Couldn't load the earlier run, so changes aren't shown.",
  );
  expect(screen.queryByText(/Biggest score changes/)).toBeNull();
});

test("earlier run shares no sectors: all six listed by name, no ranking", async () => {
  const names = ["Oil", "Banks", "Cement", "Power", "Textile", "Autos"];
  stub({
    [LATEST]: {
      date: "2026-12-19",
      items: names.map((n, i) => s(i + 1, n, 50)),
    },
    [PREV]: { date: "2026-12-18", items: [s(99, "Fertilizer", 50)] },
  });
  render(<MarketOverview ruleVersion="v1" />);
  await screen.findByText(/No sectors match the earlier run/);
  expect(screen.queryByText(/Biggest score changes/)).toBeNull();
  const rows = screen.getAllByRole("rowheader").map((r) => r.textContent);
  expect(rows.slice(-6)).toEqual([...names].sort());
});
