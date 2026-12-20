import { useTranslations } from "next-intl";
import Disclaimer from "../Disclaimer";
import type { Metadata } from "next";
import MarketOverview from "./MarketOverview";
import { PageHeader } from "./ui";

export const metadata: Metadata = { title: "Market overview" };

export default function MarketPage() {
  const t = useTranslations("Market");
  const p = useTranslations("PageHead");
  return (
    <main className="iq-page flex flex-1 flex-col gap-6">
      <PageHeader
        eyebrow={p("markets")}
        title={t("title")}
        intro={p("marketIntro")}
      />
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
