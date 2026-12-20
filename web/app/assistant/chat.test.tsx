import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import ChatPanel from "./ChatPanel";

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function stubChat() {
  const fetch = vi.fn(async () =>
    Response.json({
      answer: "Cement has a tailwind outlook at 71.2 [1].",
      citations: [{ n: 1, title: "InvestIQ sector scores", url: "/sectors" }],
      used_fallback: false,
    }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

test("Enter sends the message; reply shows as a bubble with its source", async () => {
  stubChat();
  render(<ChatPanel />);
  const box = screen.getByLabelText("Message");
  fireEvent.change(box, { target: { value: "Strong sectors?" } });
  fireEvent.keyDown(box, { key: "Enter" });
  expect(screen.getByText("Strong sectors?")).toBeVisible();
  expect(
    await screen.findByText("Cement has a tailwind outlook at 71.2 [1]."),
  ).toBeVisible();
  expect(
    screen.getByRole("link", { name: "InvestIQ sector scores" }),
  ).toHaveAttribute("href", "/sectors");
  expect(sessionStorage.getItem("iq-chat")).toContain("71.2");
});

test("a starter question is sent as the first message", async () => {
  const fetch = stubChat();
  render(<ChatPanel />);
  fireEvent.click(
    screen.getByRole("button", { name: "Why is the banks score low?" }),
  );
  await screen.findByText("Cement has a tailwind outlook at 71.2 [1].");
  const body = JSON.parse(
    (fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
  );
  expect(body).toEqual({
    lang: "en",
    messages: [{ role: "user", content: "Why is the banks score low?" }],
  });
});
