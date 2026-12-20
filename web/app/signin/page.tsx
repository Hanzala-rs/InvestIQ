import { useTranslations } from "next-intl";
import SignInForm from "./SignInForm";
import { PageHeader } from "../market/ui";

export default function SignIn() {
  const t = useTranslations("SignIn");
  const p = useTranslations("PageHead");
  return (
    <main className="iq-page flex max-w-md flex-1 flex-col justify-center gap-6 py-16">
      <PageHeader
        eyebrow={p("account")}
        title={t("title")}
        intro={t("intro")}
      />
      <div className="iq-card">
        <SignInForm />
      </div>
    </main>
  );
}
