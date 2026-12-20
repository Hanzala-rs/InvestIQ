import { useTranslations } from "next-intl";
import type { Metadata } from "next";
import Disclaimer from "../Disclaimer";
import { ruleVersion } from "../sectors/bands";
import TrackRecord from "./TrackRecord";
import { PageHeader } from "../market/ui";

export const metadata: Metadata = { title: "Track record" };

export default function TrackRecordPage() {
  const t = useTranslations("TrackRecord");
  const p = useTranslations("PageHead");
  return (
    <main className="iq-page flex flex-1 flex-col gap-6">
      <PageHeader
        eyebrow={p("research")}
        title={t("title")}
        intro={t("intro")}
      />
      <TrackRecord ruleVersion={ruleVersion()} />
      <p className="text-sm font-medium">{t("note")}</p>
      <Disclaimer />
    </main>
  );
}
