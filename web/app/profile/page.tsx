import { useTranslations } from "next-intl";
import type { Metadata } from "next";
import NotificationsForm from "./NotificationsForm";
import ProfileForm from "./ProfileForm";
import { PageHeader } from "../market/ui";

export const metadata: Metadata = { title: "Your profile · InvestIQ" };

export default function ProfilePage() {
  const t = useTranslations("Profile");
  const p = useTranslations("PageHead");
  return (
    <main className="iq-page flex max-w-3xl flex-1 flex-col gap-6">
      <PageHeader
        eyebrow={p("account")}
        title={t("title")}
        intro={p("profileIntro")}
      />
      <ProfileForm />
      <NotificationsForm />
    </main>
  );
}
