import { useTranslations } from "next-intl";
import Disclaimer from "../../Disclaimer";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ruleVersion } from "../bands";
import SectorDetail from "./SectorDetail";

export const metadata: Metadata = { title: "Sector" };

type Params = { params: Promise<{ id: string }> };

// params are runtime data, so read them inside Suspense (cache components are on).
async function Detail({ params }: Params) {
  const { id } = await params;
  return <SectorDetail id={id} ruleVersion={ruleVersion()} />;
}

export default function SectorPage({ params }: Params) {
  const t = useTranslations("Common");
  return (
    <main className="iq-page flex max-w-4xl flex-1 flex-col gap-6">
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted">
            {t("loadingSectorScores")}
          </p>
        }
      >
        <Detail params={params} />
      </Suspense>
      <Disclaimer />
    </main>
  );
}
