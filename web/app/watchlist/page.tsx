import { useTranslations } from "next-intl";
import type { Metadata } from "next";
import WatchlistTable from "./WatchlistTable";
import { PageHeader } from "../market/ui";

export const metadata: Metadata = { title: "Your watchlist · InvestIQ" };

export default function WatchlistPage() {
  const t = useTranslations("Watchlist");
  const p = useTranslations("PageHead");
  return (
    <main className="iq-page flex flex-1 flex-col gap-6">
      <PageHeader
        eyebrow={p("account")}
        title={t("title")}
        intro={p("watchlistIntro")}
      />
      <WatchlistTable />
    </main>
  );
}
