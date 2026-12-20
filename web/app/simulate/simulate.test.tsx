import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import Simulator from "./Simulator";

afterEach(() => vi.unstubAllGlobals());

test("table shows base → what-if scores and the band change in words", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({
      rule_version: "v1",
      items: [
        {
          sector_id: 1,
          name: "Cement",
          base_total: 55,
          simulated_total: 63.25,
          delta: 8.25,
          base_band: "neutral",
          simulated_band: "tailwind",
        },
      ],
    }),
  );
  render(<Simulator ruleVersion="v1" />);
  const row = await screen.findByRole("row", { name: /Cement/ });
  expect(row).toHaveTextContent("55.063.3+8.3Neutral → Tailwind");
  expect(screen.getByLabelText(/policy rate/i)).toHaveValue("-100");
});

test("not public yet shows the review message", () => {
  render(<Simulator />);
  expect(screen.getByText(/after the methodology review/)).toBeInTheDocument();
});
