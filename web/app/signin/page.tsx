import { useTranslations } from "next-intl";
import SignInForm from "./SignInForm";

export default function SignIn() {
  const t = useTranslations("SignIn");
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
        <p className="text-neutral-700 dark:text-neutral-300">{t("intro")}</p>
      </div>
      <SignInForm />
    </main>
  );
}
