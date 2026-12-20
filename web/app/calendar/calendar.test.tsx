import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import Calendar from "./Calendar";

afterEach(() => vi.unstubAllGlobals());

test("event shows Not confirmed, affected sectors and watchlist exposure", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json([
      {
        date: "2027-01-26",
        kind: "policy_rate_meeting",
        title: "SBP Monetary Policy Committee meeting",
        source_url: "https://www.sbp.org.pk/m_policy/index.htm",
        confirmed: false,
        affected_groups: [
          { group: "banks", direction: "tailwind" },
          { group: "oil_marketing", direction: "headwind" },
        ],
        exposure: [{ ticker: "LUCK", direction: "headwind" }],
      },
    ]),
  );
  render(<Calendar />);
  expect(await screen.findByText("Not confirmed")).toBeInTheDocument();
  expect(
    screen.getByText(/banks \(Tailwind\), oil marketing \(Headwind\)/),
  ).toBeInTheDocument();
  expect(screen.getByText(/LUCK \(Headwind\)/)).toBeInTheDocument();
  expect(screen.getByText("26 Jan 2027")).toBeInTheDocument();
});

test("failed load shows the error state", async () => {
  vi.stubGlobal("fetch", async () => new Response(null, { status: 500 }));
  render(<Calendar />);
  expect(await screen.findByRole("alert")).toHaveTextContent(/Couldn't load/);
});
