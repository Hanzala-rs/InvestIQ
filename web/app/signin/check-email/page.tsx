import { useTranslations } from "next-intl";
import { PageHeader } from "../../market/ui";
export default function CheckEmail() {
  const t = useTranslations("SignIn");
  const p = useTranslations("PageHead");
  return (
    <main className="iq-page flex max-w-md flex-1 flex-col justify-center py-16">
      <PageHeader
        eyebrow={p("account")}
        title={t("checkTitle")}
        intro={t("checkBody")}
      />
    </main>
  );
}
