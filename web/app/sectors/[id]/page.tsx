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
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <Suspense fallback={<p role="status">{t("loadingSectorScores")}</p>}>
        <Detail params={params} />
      </Suspense>
      <Disclaimer />
    </main>
  );
}
