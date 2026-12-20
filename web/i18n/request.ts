import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";

// No URL prefixes: the locale comes from the `lang` cookie set by the header toggle.
export default getRequestConfig(async () => {
  const locale =
    (await cookies()).get("lang")?.value === "ur-roman" ? "ur-roman" : "en";
  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});
