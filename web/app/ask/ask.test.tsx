import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import AskChat from "./AskChat";

afterEach(() => vi.unstubAllGlobals());

function ask() {
  render(<AskChat />);
  fireEvent.change(screen.getByLabelText("Your question"), {
    target: { value: "Policy rate?" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Ask" }));
}

test("shows the answer and its numbered sources", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({
      answer: "Policy rate is 11 [1].",
      citations: [
        { n: 1, title: "MPS", url: "https://sbp.org.pk/mps", published: null },
      ],
      used_fallback: false,
    }),
  );
  ask();
  expect(await screen.findByText("Policy rate is 11 [1].")).toBeVisible();
  const link = screen.getByRole("link", { name: "MPS" });
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

test("server error shows the error line", async () => {
  vi.stubGlobal("fetch", async () => new Response(null, { status: 500 }));
  ask();
  expect(await screen.findByRole("alert")).toBeVisible();
});
