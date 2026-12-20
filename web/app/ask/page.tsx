import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import ChatPanel from "../assistant/ChatPanel";

export const metadata: Metadata = { title: "Assistant · InvestIQ" };

// Same chat as the floating Assistant, full-page; the panel carries the disclaimer.
export default function AskPage() {
  const t = useTranslations("Ask");
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
      <p>{t("intro")}</p>
      <ChatPanel className="h-[70dvh] min-h-[28rem]" />
    </main>
  );
}
