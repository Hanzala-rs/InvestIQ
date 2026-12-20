import { expect, test, vi } from "vitest";

const redirect = vi.fn();
vi.mock("next/navigation", () => ({ redirect }));

test("home page sends visitors to the dashboard", async () => {
  const { default: Home } = await import("./page");
  Home();
  expect(redirect).toHaveBeenCalledWith("/dashboard");
});
