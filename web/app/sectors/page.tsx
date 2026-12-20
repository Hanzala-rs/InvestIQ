import { useTranslations } from "next-intl";
import Disclaimer from "../Disclaimer";
import type { Metadata } from "next";
import { ruleVersion } from "./bands";
import SectorHeatmap from "./SectorHeatmap";

export const metadata: Metadata = { title: "Sectors" };

export default function SectorsPage() {
  const t = useTranslations("Sectors");
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
      <SectorHeatmap ruleVersion={ruleVersion()} />
      <Disclaimer />
    </main>
  );
}
