import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import ur from "../../messages/ur-roman.json";
import Explanation from "./Explanation";

afterEach(() => vi.unstubAllGlobals());

test("shows the text and asks for Roman Urdu", async () => {
  const fetch = vi.fn(async () =>
    Response.json({ text: "Score 72.4 hai.", date: "2026-12-18" }),
  );
  vi.stubGlobal("fetch", fetch);
  const Ur = ({ children }: { children: ReactNode }) => (
    <NextIntlClientProvider locale="ur-roman" messages={ur}>
      {children}
    </NextIntlClientProvider>
  );
  render(<Explanation kind="sector" subject="1" ruleVersion="v1" />, {
    wrapper: Ur,
  });
  expect(await screen.findByText("Score 72.4 hai.")).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledWith(
    "/api/explanations/sector/1?rule_version=v1&lang=ur-roman",
  );
});

test("404 shows the not-available line", async () => {
  vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
  render(<Explanation kind="stock" subject="HBL" ruleVersion="v1" />);
  expect(
    await screen.findByText("Explanation not available yet."),
  ).toBeInTheDocument();
});
