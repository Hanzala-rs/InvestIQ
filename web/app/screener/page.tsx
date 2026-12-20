import { useTranslations } from "next-intl";
import Disclaimer from "../Disclaimer";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ruleVersion } from "../sectors/bands";
import Screener, { type Filters } from "./Screener";
import { PageHeader } from "../market/ui";

export const metadata: Metadata = { title: "Screener" };

type Props = { searchParams: Promise<Record<string, string | string[]>> };

// searchParams are runtime data, so read them inside Suspense (cache components are on).
async function Body({ searchParams }: Props) {
  const q = await searchParams;
  const one = (k: string) => (typeof q[k] === "string" ? q[k] : "");
  const initial: Filters = {
    sector_id: one("sector_id"),
    shariah: one("shariah"),
    min_score: one("min_score"),
    max_score: one("max_score"),
  };
  return <Screener initial={initial} ruleVersion={ruleVersion()} />;
}

export default function ScreenerPage({ searchParams }: Props) {
  const t = useTranslations("Screener");
  const p = useTranslations("PageHead");
  return (
    <main className="iq-page flex flex-1 flex-col gap-6">
      <PageHeader
        eyebrow={p("tools")}
        title={t("title")}
        intro={p("screenerIntro")}
      />
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted">
            {t("loading")}
          </p>
        }
      >
        <Body searchParams={searchParams} />
      </Suspense>
      <Disclaimer />
    </main>
  );
}
