"use client";

import { useLocale } from "next-intl";
import { useEffect } from "react";

// shortcut: <html lang> is set after hydration because the root <html> can't read the cookie
// outside <Suspense> (cache components); move it server-side if Next allows dynamic <html> attrs.
export default function HtmlLang() {
  const locale = useLocale();
  useEffect(() => {
    document.documentElement.lang = locale === "ur-roman" ? "ur-Latn" : "en";
  }, [locale]);
  return null;
}
