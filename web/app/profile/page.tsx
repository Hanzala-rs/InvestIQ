import { useTranslations } from "next-intl";
import type { Metadata } from "next";
import NotificationsForm from "./NotificationsForm";
import ProfileForm from "./ProfileForm";

export const metadata: Metadata = { title: "Your profile · InvestIQ" };

export default function ProfilePage() {
  const t = useTranslations("Profile");
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
      <ProfileForm />
      <NotificationsForm />
    </main>
  );
}
