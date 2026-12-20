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
    <form action={setLocale} aria-label={t("language")} className="flex gap-1">
      {LANGS.map(([value, label]) => (
        <button
          key={value}
          aria-label={label}
          name="lang"
          value={value}
          aria-pressed={locale === value}
          className="rounded-md border border-neutral-400 px-3 py-1.5 text-sm font-medium aria-pressed:border-blue-700 aria-pressed:bg-blue-700 aria-pressed:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300"
        >
          <span className="locale-name">{label}</span>
          <span aria-hidden className="locale-short">
            {value === "en" ? "EN" : "UR"}
          </span>
        </button>
      ))}
    </form>
  );
}
