import { useTranslations } from "next-intl";
import type { Metadata } from "next";
import Disclaimer from "../Disclaimer";
import { ruleVersion } from "../sectors/bands";
import Simulator from "./Simulator";

export const metadata: Metadata = { title: "Rate simulator" };

export default function SimulatePage() {
  const t = useTranslations("Simulator");
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
      <p>{t("intro")}</p>
      <Simulator ruleVersion={ruleVersion()} />
      <Disclaimer />
    </main>
  );
}
