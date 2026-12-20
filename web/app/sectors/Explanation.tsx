"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { fmtDate, getJson } from "../market/ui";

type Out = { text: string; date: string };

// P4.2: short generated text that only explains the stored score. Plain text, never HTML.
export default function Explanation({
  kind,
  subject,
  ruleVersion,
}: {
  kind: "sector" | "stock";
  subject: string;
  ruleVersion: string;
}) {
  const t = useTranslations("Explanation");
  const lang = useLocale() === "ur-roman" ? "ur-roman" : "en";
  const [out, setOut] = useState<Out | null | "loading">("loading");
  useEffect(() => {
    getJson<Out>(
      `/api/explanations/${kind}/${encodeURIComponent(subject)}?rule_version=${encodeURIComponent(ruleVersion)}&lang=${lang}`,
    )
      .then(setOut)
      .catch(() => setOut(null));
  }, [kind, subject, ruleVersion, lang]);
  return (
    <div className="flex flex-col gap-1 rounded-md border border-neutral-300 p-3 dark:border-neutral-700">
      <h3 className="font-semibold">{t("title")}</h3>
      {out === "loading" ? (
        <p role="status">{t("loading")}</p>
      ) : !out ? (
        <p className="text-sm text-neutral-700 dark:text-neutral-300">
          {t("unavailable")}
        </p>
      ) : (
        <>
          <p>{out.text}</p>
          <p className="text-sm text-neutral-700 dark:text-neutral-300">
            {t("footer", { date: fmtDate(out.date) })}
          </p>
        </>
      )}
    </div>
  );
}
