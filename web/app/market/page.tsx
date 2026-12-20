import { useTranslations } from "next-intl";
import Disclaimer from "../Disclaimer";
import type { Metadata } from "next";
import MarketOverview from "./MarketOverview";

export const metadata: Metadata = { title: "Market overview" };

export default function MarketPage() {
  const t = useTranslations("Market");
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
      <MarketOverview
        ruleVersion={
          process.env.SCORES_PUBLIC === "1"
            ? process.env.SCORES_RULE_VERSION || undefined
            : undefined
        }
      />
      <Disclaimer />
    </main>
  );
}
