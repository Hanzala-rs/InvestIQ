import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import Disclaimer from "../Disclaimer";
import { ruleVersion } from "../sectors/bands";
import Dashboard from "./Dashboard";

export const metadata: Metadata = { title: "Dashboard · InvestIQ" };

export default function DashboardPage() {
  const t = useTranslations("Dashboard");
  return (
    <main className="w-full flex-1 bg-neutral-50 dark:bg-neutral-950">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 xl:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-8">
          <Dashboard
            ruleVersion={ruleVersion()}
            demo={process.env.NEXT_PUBLIC_DEMO_DATA === "1"}
          />
          <Disclaimer />
        </div>
        {/* Slot for the assistant chat widget; hidden while empty. */}
        <aside
          id="assistant-slot"
          aria-label={t("assistant")}
          className="empty:hidden xl:sticky xl:top-6 xl:w-96 xl:shrink-0 xl:self-start"
        />
      </div>
    </main>
  );
}
