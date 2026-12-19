import type { Metadata } from "next";
import { Suspense } from "react";
import { ruleVersion } from "../bands";
import SectorDetail from "./SectorDetail";

export const metadata: Metadata = { title: "Sector" };

type Params = { params: Promise<{ id: string }> };

// params are runtime data, so read them inside Suspense (cache components are on).
async function Detail({ params }: Params) {
  const { id } = await params;
  return <SectorDetail id={id} ruleVersion={ruleVersion()} />;
}

export default function SectorPage({ params }: Params) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <Suspense fallback={<p role="status">Loading sector scores…</p>}>
        <Detail params={params} />
      </Suspense>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Educational information, not investment advice.
      </p>
    </main>
  );
}
