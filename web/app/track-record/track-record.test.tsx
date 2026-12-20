import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import TrackRecord from "./TrackRecord";

afterEach(() => vi.unstubAllGlobals());

const row = (
  entity: string,
  signal: string,
  outcome: number,
  result: string,
) => ({
  created_at: "2026-09-01T10:00:00Z",
  entity,
  signal,
  score: 70,
  outcome,
  result,
});

test("shows both a hit and a miss, labelled in words", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        summary: { count: 2, hits: 1, misses: 1, hit_rate: 0.5, avg_return: 1 },
        items: [
          row("banks", "tailwind", 4, "hit"),
          row("cement", "tailwind", -2, "miss"),
        ],
      }),
    ),
  );
  render(<TrackRecord ruleVersion="v1" />);
  expect(
    (await screen.findByRole("row", { name: /banks/ })).textContent,
  ).toMatch(/Hit/);
  expect(screen.getByRole("row", { name: /cement/ }).textContent).toMatch(
    /Miss/,
  );
  expect(screen.getByText("1 of 2 directional signals")).toBeInTheDocument();
});

test("not public yet: review message, no fetch", () => {
  const f = vi.fn();
  vi.stubGlobal("fetch", f);
  render(<TrackRecord />);
  expect(screen.getByText(/after the methodology review/)).toBeInTheDocument();
  expect(f).not.toHaveBeenCalled();
});
