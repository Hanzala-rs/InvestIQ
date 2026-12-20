import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import NotificationsForm from "./NotificationsForm";

afterEach(() => vi.unstubAllGlobals());

const saved = {
  email: true,
  push: false,
  morning_brief: true,
  alerts_for: "watchlist",
};

test("checkboxes show the saved channels", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(saved)),
  );
  render(<NotificationsForm />);
  expect(await screen.findByRole("checkbox", { name: "Email" })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: /Browser/ })).not.toBeChecked();
  expect(screen.getByRole("checkbox", { name: /Morning brief/ })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: /watchlist/ })).toBeChecked();
});

test("a failed save shows the retry message", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === "PUT"
        ? new Response(null, { status: 500 })
        : Response.json(saved),
    ),
  );
  render(<NotificationsForm />);
  fireEvent.click(await screen.findByRole("button", { name: "Save channels" }));
  expect(
    await screen.findByText("Couldn't save. Try again."),
  ).toBeInTheDocument();
});
