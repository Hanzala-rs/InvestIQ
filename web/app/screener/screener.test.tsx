import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import Screener from "./Screener";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
afterEach(() => vi.unstubAllGlobals());

const NONE = { sector_id: "", shariah: "", min_score: "", max_score: "" };
const ITEM = {
  ticker: "HBL",
  name: "Habib Bank",
  sector_id: 1,
  sector_name: "Banks",
  is_shariah: false,
  score: 64.2,
  score_date: "2026-12-18",
};

function stub(items: unknown[]) {
  const fetchMock = vi.fn(async (url: string) =>
    Response.json(
      url.startsWith("/api/sectors")
        ? [{ id: 1, name: "Banks", rule_group: "banks" }]
        : { as_of: "2026-12-18", rule_version: null, items },
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  return () => String(fetchMock.mock.calls.at(-1)?.[0]);
}

test("filters build the query; no score params before review", async () => {
  const last = stub([ITEM]);
  render(
    <Screener
      initial={{ ...NONE, sector_id: "1", shariah: "true", min_score: "50" }}
    />,
  );
  expect(
    await screen.findByText(/after the methodology review/),
  ).toBeInTheDocument();
  await screen.findByRole("link", { name: "Habib Bank" });
  expect(last()).toBe("/api/screener?sector_id=1&shariah=true&limit=100");
  expect(screen.queryByLabelText("Min score")).toBeNull();
});

test("public scores: min_score sent with rule_version, band word and link shown", async () => {
  const last = stub([ITEM]);
  render(<Screener initial={NONE} ruleVersion="v1" />);
  fireEvent.change(screen.getByLabelText("Min score"), {
    target: { value: "60" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
  expect(await screen.findByText("64.2 · Tailwind")).toBeInTheDocument();
  expect(last()).toBe("/api/screener?min_score=60&rule_version=v1&limit=100");
  expect(replace).toHaveBeenCalledWith("/screener?min_score=60");
  expect(screen.getByRole("link", { name: "Habib Bank" })).toHaveAttribute(
    "href",
    "/stocks/HBL",
  );
});

test("no matches shows a message", async () => {
  stub([]);
  render(<Screener initial={NONE} />);
  expect(
    await screen.findByText("No stocks match these filters."),
  ).toBeInTheDocument();
});
