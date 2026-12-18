import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import Home from "./page";

test("home page shows the product name and disclaimer", () => {
  render(<Home />);
  expect(
    screen.getByRole("heading", { level: 1, name: "InvestIQ" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Educational information, not investment advice."),
  ).toBeInTheDocument();
});
