import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import Disclaimer from "./Disclaimer";

test("shows the exact disclaimer and a methodology link", () => {
  render(<Disclaimer />);
  expect(
    screen.getByText("Educational information, not investment advice."),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "How the scores work" }),
  ).toHaveAttribute("href", "/methodology");
});
