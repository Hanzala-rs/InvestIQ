import { useTranslations } from "next-intl";
import type { Metadata } from "next";
import WatchlistTable from "./WatchlistTable";

export const metadata: Metadata = { title: "Your watchlist · InvestIQ" };

export default function WatchlistPage() {
  const t = useTranslations("Watchlist");
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
      <WatchlistTable />
    </main>
  );
}
