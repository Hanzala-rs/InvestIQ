import { useTranslations } from "next-intl";
import type { Metadata } from "next";
import Disclaimer from "../Disclaimer";
import Calendar from "./Calendar";
import { PageHeader } from "../market/ui";

export const metadata: Metadata = { title: "Event calendar · InvestIQ" };

export default function CalendarPage() {
  const t = useTranslations("Calendar");
  const p = useTranslations("PageHead");
  return (
    <main className="iq-page flex flex-1 flex-col gap-6">
      <PageHeader
        eyebrow={p("research")}
        title={t("title")}
        intro={t("intro")}
      />
      <Calendar />
      <Disclaimer />
    </main>
  );
}
