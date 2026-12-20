import { useTranslations } from "next-intl";
import type { Metadata } from "next";
import Disclaimer from "../Disclaimer";
import { ruleVersion } from "../sectors/bands";
import Simulator from "./Simulator";
import { PageHeader } from "../market/ui";

export const metadata: Metadata = { title: "Rate simulator" };

export default function SimulatePage() {
  const t = useTranslations("Simulator");
  const p = useTranslations("PageHead");
  return (
    <main className="iq-page flex flex-1 flex-col gap-6">
      <PageHeader eyebrow={p("tools")} title={t("title")} intro={t("intro")} />
      <Simulator ruleVersion={ruleVersion()} />
      <Disclaimer />
    </main>
  );
}
