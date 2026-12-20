import { useTranslations } from "next-intl";
import Disclaimer from "../Disclaimer";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ruleVersion } from "../sectors/bands";
import Compare from "./Compare";
import { PageHeader } from "../market/ui";

export const metadata: Metadata = { title: "Compare stocks" };

type Props = { searchParams: Promise<Record<string, string | string[]>> };

// searchParams are runtime data, so read them inside Suspense (cache components are on).
async function Body({ searchParams }: Props) {
  const { tickers } = await searchParams;
  return (
    <Compare
      initial={typeof tickers === "string" ? tickers : ""}
      ruleVersion={ruleVersion()}
    />
  );
}

export default function ComparePage({ searchParams }: Props) {
  const t = useTranslations("Compare");
  const p = useTranslations("PageHead");
  return (
    <main className="iq-page flex flex-1 flex-col gap-6">
      <PageHeader
        eyebrow={p("tools")}
        title={t("title")}
        intro={p("compareIntro")}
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
