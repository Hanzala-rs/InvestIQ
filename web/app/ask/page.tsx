import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import ChatPanel from "../assistant/ChatPanel";
import { PageHeader } from "../market/ui";

export const metadata: Metadata = { title: "Assistant · InvestIQ" };

// Same chat as the floating Assistant, full-page; the panel carries the disclaimer.
export default function AskPage() {
  const t = useTranslations("Ask");
  const p = useTranslations("PageHead");
  return (
    <main className="iq-page flex max-w-3xl flex-1 flex-col gap-4">
      <PageHeader eyebrow={p("tools")} title={t("title")} intro={t("intro")} />
      <ChatPanel className="h-[70dvh] min-h-[28rem]" />
    </main>
  );
}
