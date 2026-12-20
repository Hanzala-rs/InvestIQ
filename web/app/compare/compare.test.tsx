import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import Compare from "./Compare";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
afterEach(() => vi.unstubAllGlobals());

const stock = (ticker: string, total: number) => ({
  ticker,
  name: `${ticker} Ltd`,
  sector_id: 1,
  is_shariah: ticker === "MEBL",
  listed: true,
  score: { date: "2026-12-18", total, components: {} },
  close: { date: "2026-12-18", close: 101.5 },
});

function stub() {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.startsWith("/api/sectors"))
      return Response.json([{ id: 1, name: "Banks" }]);
    if (url.startsWith("/api/compare"))
      return Response.json({
        as_of: "2026-12-18",
        rule_version: "v1",
        items: [stock("HBL", 64.2), stock("MEBL", 35)],
      });
    if (url.includes("/prices"))
      return Response.json([{ date: "2026-12-17", close: 99.25 }]);
    return Response.json(stock(url.split("/").at(-1)!, 0));
  });
  vi.stubGlobal("fetch", fetchMock);
  return () => fetchMock.mock.calls.map((c) => String(c[0]));
}

test("public scores: one column per stock with band words", async () => {
  const calls = stub();
  render(<Compare initial="hbl, mebl" ruleVersion="v1" />);
  expect(await screen.findByText("64.2 · Tailwind")).toBeInTheDocument();
  expect(screen.getByText("35.0 · Headwind")).toBeInTheDocument();
  expect(screen.getAllByRole("columnheader")).toHaveLength(3);
  expect(calls()).toContain("/api/compare?tickers=HBL,MEBL&rule_version=v1");
});

test("before review: no /api/compare call, closes shown", async () => {
  const calls = stub();
  render(<Compare initial="HBL,MEBL" />);
  expect(await screen.findAllByText("99.25")).toHaveLength(2);
  expect(screen.getByText(/after the methodology review/)).toBeInTheDocument();
  expect(screen.queryByText(/Tailwind|Headwind/)).toBeNull();
  expect(calls().some((u) => u.startsWith("/api/compare"))).toBe(false);
});

test("one ticker: validation alert, no fetch", () => {
  const calls = stub();
  render(<Compare initial="" ruleVersion="v1" />);
  fireEvent.change(screen.getByLabelText(/Tickers/), {
    target: { value: "HBL" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Compare" }));
  expect(screen.getByRole("alert")).toHaveTextContent("2 to 4 different");
  expect(calls()).toHaveLength(0);
});
