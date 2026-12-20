import { useTranslations } from "next-intl";
import Disclaimer from "../../Disclaimer";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ruleVersion } from "../../sectors/bands";
import StockDetail from "./StockDetail";

export const metadata: Metadata = { title: "Stock" };

type Params = { params: Promise<{ ticker: string }> };

// params are runtime data, so read them inside Suspense (cache components are on).
async function Detail({ params }: Params) {
  const { ticker } = await params;
  return <StockDetail ticker={ticker} ruleVersion={ruleVersion()} />;
}

export default function StockPage({ params }: Params) {
  const t = useTranslations("Stock");
  return (
    <main className="iq-page flex max-w-4xl flex-1 flex-col gap-6">
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted">
            {t("loading")}
          </p>
        }
      >
        <Detail params={params} />
      </Suspense>
      <Disclaimer />
    </main>
  );
}
