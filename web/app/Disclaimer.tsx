import { useTranslations } from "next-intl";
import Link from "next/link";
import { LINK } from "./sectors/bands";

// The English sentence always shows; other locales add their own line after it.
export default function Disclaimer() {
  const t = useTranslations("Disclaimer");
  return (
    <p className="text-sm text-neutral-600 dark:text-neutral-400">
      <span>{t("text")}</span>{" "}
      {t("local") && (
        // TODO(Hanzala): confirm Roman Urdu disclaimer wording
        <>
          <span>{t("local")}</span>{" "}
        </>
      )}
      <Link href="/methodology" className={LINK}>
        {t("howScores")}
      </Link>
    </p>
  );
}
