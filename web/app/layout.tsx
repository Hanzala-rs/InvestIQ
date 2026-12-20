import type { Metadata } from "next";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import Link from "next/link";
import { Suspense } from "react";
import Assistant from "./assistant/Assistant";
import HtmlLang from "./HtmlLang";
import LocaleToggle from "./LocaleToggle";
import "./globals.css";

export const metadata: Metadata = {
  title: "InvestIQ",
  description: "Economy, sector and stock scores for PSX investors.",
};

function Header() {
  const t = useTranslations("Nav");
  return (
    <header className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4 px-4 pt-4 sm:px-6">
      <Link
        href="/"
        aria-label={t("home")}
        className="font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300"
      >
        InvestIQ
      </Link>
      <nav className="ml-auto">
        <Link
          href="/dashboard"
          className="text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300"
        >
          {t("dashboard")}
        </Link>
      </nav>
      <LocaleToggle />
    </header>
  );
}

// The locale comes from a cookie (runtime data), so it is read inside <Suspense>.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <Suspense>
          <NextIntlClientProvider>
            <HtmlLang />
            <Header />
            {children}
            <Assistant />
          </NextIntlClientProvider>
        </Suspense>
      </body>
    </html>
  );
}
