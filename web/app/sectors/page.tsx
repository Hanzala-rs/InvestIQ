import type { Metadata } from "next";
import { ruleVersion } from "./bands";
import SectorHeatmap from "./SectorHeatmap";

export const metadata: Metadata = { title: "Sectors" };

export default function SectorsPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Sectors</h1>
      <SectorHeatmap ruleVersion={ruleVersion()} />
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Educational information, not investment advice.
      </p>
    </main>
  );
}
