import "@testing-library/jest-dom/vitest";
import { cleanup, type RenderOptions } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement, ReactNode } from "react";
import { afterEach, vi } from "vitest";
import en from "./messages/en.json";

afterEach(cleanup);

// Every render gets English messages unless a test passes its own wrapper.
vi.mock("@testing-library/react", async (load) => {
  const rtl = await load<typeof import("@testing-library/react")>();
  const En = ({ children }: { children: ReactNode }) => (
    <NextIntlClientProvider locale="en" messages={en}>
      {children}
    </NextIntlClientProvider>
  );
  const render = (ui: ReactElement, opts?: RenderOptions) =>
    rtl.render(ui, { wrapper: En, ...opts });
  return { ...rtl, render: render as typeof rtl.render };
});
