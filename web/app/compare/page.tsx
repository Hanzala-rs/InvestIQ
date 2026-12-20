import { useTranslations } from "next-intl";
import Disclaimer from "../Disclaimer";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ruleVersion } from "../sectors/bands";
import Compare from "./Compare";

export const metadata: Metadata = { title: "Compare stocks" };

type Props = { searchParams: Promise<Record<string, string | string[]>> };

// searchParams are runtime data, so read them inside Suspense (cache components are on).
async function Body({ searchParams }: Props) {
  const { tickers } = await searchParams;
  return (
    <Compare
      initial={typeof tickers === "string" ? tickers : ""}
      ruleVersion={ruleVersion()}
    />
  );
}

export default function ComparePage({ searchParams }: Props) {
  const t = useTranslations("Compare");
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<p role="status">{t("loading")}</p>}>
        <Body searchParams={searchParams} />
      </Suspense>
      <Disclaimer />
    </main>
  );
}
