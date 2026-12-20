import { useTranslations } from "next-intl";
export default function CheckEmail() {
  const t = useTranslations("SignIn");
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-2 px-6 py-16">
      <h1 className="text-3xl font-bold tracking-tight">{t("checkTitle")}</h1>
      <p className="text-neutral-700 dark:text-neutral-300">{t("checkBody")}</p>
    </main>
  );
}
