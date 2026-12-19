import type { Metadata } from "next";
import { Suspense } from "react";
import { ruleVersion } from "../sectors/bands";
import Screener, { type Filters } from "./Screener";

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
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Screener</h1>
      <Suspense fallback={<p role="status">Loading screener…</p>}>
        <Body searchParams={searchParams} />
      </Suspense>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Educational information, not investment advice.
      </p>
    </main>
  );
}
