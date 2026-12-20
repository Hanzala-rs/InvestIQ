import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { expect, test } from "vitest";
import en from "../messages/en.json";
import ur from "../messages/ur-roman.json";
import Disclaimer from "./Disclaimer";
import LocaleToggle from "./LocaleToggle";

const DISCLAIMER = "Educational information, not investment advice.";
const keys = (o: object, p = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) =>
    typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`],
  );

test("both locales have the same keys", () => {
  expect(keys(ur).sort()).toEqual(keys(en).sort());
});

test("no banned wording outside the disclaimer sentence", () => {
  for (const m of [en, ur])
    expect(JSON.stringify(m).replaceAll(DISCLAIMER, "")).not.toMatch(
      /\b(buy|sell|hold|target price|guaranteed|advice|advisor)\b/i,
    );
});

test("Roman Urdu shows translated text and keeps the English disclaimer", () => {
  const Ur = ({ children }: { children: ReactNode }) => (
    <NextIntlClientProvider locale="ur-roman" messages={ur}>
      {children}
    </NextIntlClientProvider>
  );
  render(
    <>
      <LocaleToggle />
      <Disclaimer />
    </>,
    { wrapper: Ur },
  );
  expect(screen.getByRole("button", { name: "Roman Urdu" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(screen.getByRole("form", { name: "Zabaan" })).toBeInTheDocument();
  expect(screen.getByText(DISCLAIMER)).toBeInTheDocument();
  expect(screen.getByText(ur.Disclaimer.local)).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Scores kaise bante hain" }),
  ).toBeInTheDocument();
});
