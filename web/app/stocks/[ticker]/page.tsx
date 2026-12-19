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
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <Suspense fallback={<p role="status">Loading stock…</p>}>
        <Detail params={params} />
      </Suspense>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Educational information, not investment advice.
      </p>
    </main>
  );
}
