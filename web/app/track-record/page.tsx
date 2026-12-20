import { useTranslations } from "next-intl";
import type { Metadata } from "next";
import Disclaimer from "../Disclaimer";
import { ruleVersion } from "../sectors/bands";
import TrackRecord from "./TrackRecord";

export const metadata: Metadata = { title: "Track record" };

export default function TrackRecordPage() {
  const t = useTranslations("TrackRecord");
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
      <p>{t("intro")}</p>
      <TrackRecord ruleVersion={ruleVersion()} />
      <p className="font-medium">{t("note")}</p>
      <Disclaimer />
    </main>
  );
}
