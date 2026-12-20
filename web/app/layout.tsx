import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import Shell from "./Shell";
import { Suspense } from "react";
import Assistant from "./assistant/Assistant";
import HtmlLang from "./HtmlLang";
import LocaleToggle from "./LocaleToggle";
import "./globals.css";

export const metadata: Metadata = {
  title: "InvestIQ",
  description: "Economy, sector and stock scores for PSX investors.",
};

// The locale comes from a cookie (runtime data), so it is read inside <Suspense>.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <Suspense>
          <NextIntlClientProvider>
            <HtmlLang />
            <Shell>
              <LocaleToggle />
            </Shell>
            {children}
            <Assistant />
          </NextIntlClientProvider>
        </Suspense>
      </body>
    </html>
  );
}
