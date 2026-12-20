import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import WatchButton from "./WatchButton";
import WatchlistTable from "./WatchlistTable";

afterEach(() => vi.unstubAllGlobals());

const stub = (fn: (url: string, init?: RequestInit) => Response) => {
  const m = vi.fn(async (url: string, init?: RequestInit) => fn(url, init));
  vi.stubGlobal("fetch", m);
  return m;
};

test("lists stocks with PKT date; remove sends DELETE and announces", async () => {
  const m = stub((_, init) =>
    init?.method === "DELETE"
      ? new Response(null, { status: 204 })
      : Response.json([
          {
            ticker: "HBL",
            name: "Habib Bank",
            added_at: "2026-12-19T20:00:00Z",
          },
        ]),
  );
  render(<WatchlistTable />);
  expect(
    await screen.findByRole("link", { name: "Habib Bank" }),
  ).toHaveAttribute("href", "/stocks/HBL");
  expect(screen.getByText("20 Dec 2026")).toBeInTheDocument(); // 01:00 PKT next day
  fireEvent.click(screen.getByRole("button", { name: "Remove HBL" }));
  expect(await screen.findByText("Removed HBL.")).toBeInTheDocument();
  expect(m).toHaveBeenLastCalledWith("/api/me/watchlist/HBL", {
    method: "DELETE",
  });
  expect(screen.queryByRole("link", { name: "Habib Bank" })).toBeNull();
});

test("signed out shows the sign-in message", async () => {
  stub(() => new Response(null, { status: 401 }));
  render(<WatchlistTable />);
  expect(
    await screen.findByText(/Please sign in to see your watchlist/),
  ).toBeInTheDocument();
});

test("WatchButton adds with PUT and shows the full message on 409", async () => {
  const m = stub((_, init) =>
    init?.method === "PUT"
      ? new Response(null, { status: 409 })
      : Response.json([]),
  );
  render(<WatchButton ticker="HBL" />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Add to watchlist" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Your watchlist is full (50 stocks). Remove one first.",
  );
  expect(m).toHaveBeenLastCalledWith("/api/me/watchlist/HBL", {
    method: "PUT",
  });
});
