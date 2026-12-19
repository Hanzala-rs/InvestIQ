import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import SignIn from "./page";

// The real next-auth does not load under vitest; the action only needs the class.
const { AuthError } = vi.hoisted(() => ({ AuthError: class extends Error {} }));
vi.mock("next-auth", () => ({ AuthError }));
vi.mock("@/auth", () => ({
  signIn: vi.fn().mockRejectedValue(new AuthError("send failed")),
}));

test("sign-in form is labelled, uses allowed wording and shows delivery errors", async () => {
  const { container } = render(<SignIn />);
  const email = screen.getByLabelText("Email");
  expect(email).toHaveAttribute("type", "email");
  expect(container.textContent).not.toMatch(
    /\b(buy|sell|hold|target price|guaranteed|advice|advisor)\b/i,
  );
  fireEvent.change(email, { target: { value: "a@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Email me a link" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "We couldn't send a sign-in email",
  );
  expect(screen.getByLabelText("Email")).toHaveValue("a@example.com");
});
