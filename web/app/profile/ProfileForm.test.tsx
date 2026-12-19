import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import ProfileForm from "./ProfileForm";

afterEach(() => vi.unstubAllGlobals());

test("shows saved values, sends a PUT with the chosen values, no banned words", async () => {
  const fetchMock = vi.fn(async (url: string) =>
    url === "/api/me"
      ? Response.json({
          id: "u1",
          email: "a@example.com",
          name: null,
          profile: { risk_level: "low", horizon: "long", shariah_only: true },
        })
      : Response.json({
          risk_level: "high",
          horizon: "long",
          shariah_only: true,
        }),
  );
  vi.stubGlobal("fetch", fetchMock);

  const { container } = render(<ProfileForm />);
  expect(await screen.findByText("a@example.com")).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "Low" })).toBeChecked();
  expect(screen.getByRole("radio", { name: /Long/ })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: /Shariah/ })).toBeChecked();

  fireEvent.click(screen.getByRole("radio", { name: "High" }));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Saved.")).toBeInTheDocument();
  expect(fetchMock).toHaveBeenLastCalledWith("/api/me/profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      risk_level: "high",
      horizon: "long",
      shariah_only: true,
    }),
  });

  expect(container.textContent).not.toMatch(
    /\b(buy|sell|hold|target price|guaranteed|advice|advisor)\b/i,
  );
});
