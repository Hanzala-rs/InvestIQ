import { useTranslations } from "next-intl";
import type { Metadata } from "next";
import Disclaimer from "../Disclaimer";
import Calendar from "./Calendar";

export const metadata: Metadata = { title: "Event calendar · InvestIQ" };

export default function CalendarPage() {
  const t = useTranslations("Calendar");
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
      <p>{t("intro")}</p>
      <Calendar />
      <Disclaimer />
    </main>
  );
}
