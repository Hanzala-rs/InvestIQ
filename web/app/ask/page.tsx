import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import Disclaimer from "../Disclaimer";
import AskChat from "./AskChat";

export const metadata: Metadata = { title: "Ask the economy" };

export default function AskPage() {
  const t = useTranslations("Ask");
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
      <p>{t("intro")}</p>
      <AskChat />
      <Disclaimer />
    </main>
  );
}
