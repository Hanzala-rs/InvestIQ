import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import Shell from "./Shell";
import { Suspense } from "react";
import Assistant from "./assistant/Assistant";
import HtmlLang from "./HtmlLang";
import LocaleToggle from "./LocaleToggle";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: "InvestIQ",
  description: "Economy, sector and stock scores for PSX investors.",
};

// The locale comes from a cookie (runtime data), so it is read inside <Suspense>.
// Bottom padding keeps the floating Assistant button clear of the last content.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${mono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-ground pb-24 font-sans text-ink">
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
