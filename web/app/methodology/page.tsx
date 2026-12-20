import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import ScorePath from "./ScorePath";
import s from "./ScorePath.module.css";

export const metadata: Metadata = { title: "How the scores work" };

// Mirrors pipeline/rules/v1.yaml. Update this page with each new rules version.
const RULE_VERSION = "v1";
const HEADWIND_BELOW = 40;
const TAILWIND_FROM = 60;

const INDICATORS: [string, string, string][] = [
  [
    "Policy rate (3-month change)",
    "SBP_POLICY_RATE",
    "A rise is a tailwind for banks and a headwind for cement, fertilizer, oil marketing, power, autos, textiles, engineering and chemicals.",
  ],
  [
    "CPI inflation (year on year)",
    "PBS_CPI_INDEX",
    "A rise is a headwind for technology, food and personal care, and pharmaceuticals.",
  ],
  [
    "Rupee per US dollar (3-month change)",
    "SBP_USDPKR",
    "A weaker rupee is a tailwind for oil and gas exploration, power, textiles and technology, and a headwind for cement, fertilizer, oil marketing, autos, food and personal care, pharmaceuticals and engineering.",
  ],
  [
    "Remittances (year on year)",
    "SBP_REMITTANCES",
    "Growth is a tailwind for banks, cement, and food and personal care.",
  ],
  [
    "Private sector credit (year on year)",
    "SBP_PRIVATE_CREDIT",
    "Growth is a tailwind for banks, engineering and chemicals.",
  ],
  [
    "FX reserves (3-month change)",
    "SBP_FX_RESERVES",
    "A rise is a tailwind for oil marketing and autos.",
  ],
  [
    "Brent crude in US dollars (3-month change)",
    "BRENT_USD",
    "A rise is a tailwind for oil and gas exploration and a headwind for textiles and chemicals.",
  ],
];

const h2 = "text-xl font-semibold tracking-tight";
const body = "iq-card flex flex-col gap-3 leading-relaxed";

export default function MethodologyPage() {
  const t = useTranslations("Methodology");
  const c = useTranslations("Common");
  const d = useTranslations("Disclaimer");
  const v = { version: RULE_VERSION };
  return (
    <main className={`iq-page ${s.page} flex flex-1 flex-col gap-6`}>
      <ScorePath version={RULE_VERSION} lo={HEADWIND_BELOW} hi={TAILWIND_FROM}>
        <h1 className="iq-h1">{t("title")}</h1>
      </ScorePath>

      <div className="grid gap-6 lg:grid-cols-2">
        <section id="scores" className={body} data-reveal="">
          <h2 className={h2}>{t("whatTitle")}</h2>
          <p>{t("whatBody")}</p>
        </section>

        <section id="bands" className={body} data-reveal="">
          <h2 className={h2}>{t("bandsTitle")}</h2>
          <p>{t("bandsIntro", v)}</p>
          <ul className="list-disc pl-6">
            <li>{t("headwind", { n: HEADWIND_BELOW })}</li>
            <li>{t("neutral", { lo: HEADWIND_BELOW, hi: TAILWIND_FROM })}</li>
            <li>{t("tailwind", { n: TAILWIND_FROM })}</li>
          </ul>
          <p>{t("bandsNote")}</p>
        </section>

        <section id="macro" className={`${body} lg:col-span-2`} data-reveal="">
          <h2 className={h2}>{t("macroTitle")}</h2>
          <p>{t("macroBody")}</p>
          {/* shortcut: indicator names and effects stay English (long rule text); translate with the rules file. */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th className="py-2 pr-4">{c("indicator")}</th>
                  <th className="py-2 pr-4">{t("series")}</th>
                  <th className="py-2">{c("effect")}</th>
                </tr>
              </thead>
              <tbody>
                {INDICATORS.map(([name, series, effect]) => (
                  <tr key={series} className="border-b border-line align-top">
                    <td className="py-2 pr-4">{name}</td>
                    <td className="py-2 pr-4 font-mono text-xs break-all text-muted">
                      {series}
                    </td>
                    <td className="py-2">{effect}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>{t("weights", v)}</p>
          <p>{t("pointInTime")}</p>
        </section>

        <section id="data" className={body} data-reveal="">
          <h2 className={h2}>{t("dataTitle")}</h2>
          <ul className="list-disc pl-6">
            <li>{t("data1")}</li>
            <li>{t("data2")}</li>
            <li>{t("data3")}</li>
            <li>{t("data4")}</li>
          </ul>
        </section>
      </div>

      <p className="text-sm" data-reveal="">
        {t("ruleVersion", v)}
      </p>
      <p className="text-sm text-muted">
        {d("text")} {d("local")}
      </p>
    </main>
  );
}
