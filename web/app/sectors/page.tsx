import { useTranslations } from "next-intl";
import Disclaimer from "../Disclaimer";
import type { Metadata } from "next";
import { PageHeader } from "../market/ui";
import { ruleVersion } from "./bands";
import SectorHeatmap from "./SectorHeatmap";

export const metadata: Metadata = { title: "Sectors" };

export default function SectorsPage() {
  const t = useTranslations("Sectors");
  const p = useTranslations("PageHead");
  return (
    <main className="iq-page flex flex-1 flex-col gap-6">
      <PageHeader
        eyebrow={p("markets")}
        title={t("title")}
        intro={p("sectorsIntro")}
      />
      <SectorHeatmap ruleVersion={ruleVersion()} />
      <Disclaimer />
    </main>
  );
}
