import { useTranslations } from "next-intl";
import Disclaimer from "./Disclaimer";
import Link from "next/link";
import { LINK } from "./sectors/bands";

const LINKS = [
  "market",
  "sectors",
  "screener",
  "compare",
  "watchlist",
  "ask",
  "simulate",
  "trackRecord",
  "calendar",
] as const;

export default function Home() {
  const t = useTranslations("Home");
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-4xl font-bold tracking-tight">InvestIQ</h1>
      <p className="text-lg">{t("tagline")}</p>
      <Link
        href="/dashboard"
        className="flex flex-col gap-1 rounded-xl bg-blue-700 p-5 text-white shadow-sm hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 dark:focus-visible:outline-blue-300"
      >
        <span className="text-xl font-semibold">{t("dashboard")} →</span>
        <span>{t("dashboardNote")}</span>
      </Link>
      <p>
        {LINKS.map((k, i) => (
          <span key={k}>
            {i > 0 && " · "}
            <Link
              href={`/${k === "trackRecord" ? "track-record" : k}`}
              className={LINK}
            >
              {t(k)}
            </Link>
          </span>
        ))}
      </p>
      <Disclaimer />
    </main>
  );
}
