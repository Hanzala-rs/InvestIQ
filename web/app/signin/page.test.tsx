import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import SignIn from "./page";

vi.mock("./actions", () => ({ emailSignIn: vi.fn() }));

test("sign-in form is labelled and uses allowed wording", () => {
  const { container } = render(<SignIn />);
  expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
  expect(
    screen.getByRole("button", { name: "Email me a link" }),
  ).toBeInTheDocument();
  expect(container.textContent).not.toMatch(
    /\b(buy|sell|hold|target price|guaranteed|advice|advisor)\b/i,
  );
});
