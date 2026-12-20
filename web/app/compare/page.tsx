import type { Metadata } from "next";
import { Suspense } from "react";
import { ruleVersion } from "../sectors/bands";
import Compare from "./Compare";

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
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Compare stocks</h1>
      <Suspense fallback={<p role="status">Loading comparison…</p>}>
        <Body searchParams={searchParams} />
      </Suspense>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Educational information, not investment advice.
      </p>
    </main>
  );
}
