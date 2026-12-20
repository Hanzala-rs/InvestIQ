import { useLocale, useTranslations } from "next-intl";
import { setLocale } from "./locale";

const LANGS = [
  ["en", "English"],
  ["ur-roman", "Roman Urdu"],
] as const;

// A plain form, so it works with the keyboard and without JavaScript.
export default function LocaleToggle() {
  const t = useTranslations("Nav");
  const locale = useLocale();
  return (
    <form
      action={setLocale}
      aria-label={t("language")}
      className="flex rounded-full border border-line bg-card p-0.5"
    >
      {LANGS.map(([value, label]) => (
        <button
          key={value}
          aria-label={label}
          name="lang"
          value={value}
          aria-pressed={locale === value}
          className="min-h-11 min-w-11 rounded-full px-3 text-sm font-medium whitespace-nowrap text-muted transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-card"
        >
          <span className="hidden md:inline">{label}</span>
          <span aria-hidden className="md:hidden">
            {value === "en" ? "EN" : "UR"}
          </span>
        </button>
      ))}
    </form>
  );
}
