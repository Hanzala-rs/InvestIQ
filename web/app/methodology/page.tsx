import type { Metadata } from "next";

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
const body = "flex flex-col gap-3 leading-relaxed";

export default function MethodologyPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">How the scores work</h1>

      <section id="scores" className={body}>
        <h2 className={h2}>What a score is</h2>
        <p>
          Every sector score is a number from 0 to 100. It is worked out by
          fixed, published rules: the same data and the same rules always give
          the same score. Each stored score keeps the rule version that made it.
          Written explanations only describe a score; they never change it.
        </p>
      </section>

      <section id="bands" className={body}>
        <h2 className={h2}>Headwind, neutral, tailwind</h2>
        <p>
          Scores are grouped into three bands. These numbers come straight from
          the {RULE_VERSION} rules file:
        </p>
        <ul className="list-disc pl-6">
          <li>Headwind: below {HEADWIND_BELOW}</li>
          <li>
            Neutral: {HEADWIND_BELOW} up to (not including) {TAILWIND_FROM}
          </li>
          <li>Tailwind: {TAILWIND_FROM} or above</li>
        </ul>
        <p>
          A band describes current conditions for a sector. It is not a forecast
          of prices or returns.
        </p>
      </section>

      <section id="macro" className={body}>
        <h2 className={h2}>How macro data feeds sector scores</h2>
        <p>
          Each sector group has a few rules. A rule links one indicator to the
          group and says whether a rise helps (tailwind) or hurts (headwind).
          The latest reading is compared with the last 36 months of the same
          indicator, then the rules are combined using their weights.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-300 dark:border-neutral-700">
                <th className="py-2 pr-4">Indicator</th>
                <th className="py-2 pr-4">Series</th>
                <th className="py-2">Effect</th>
              </tr>
            </thead>
            <tbody>
              {INDICATORS.map(([name, series, effect]) => (
                <tr
                  key={series}
                  className="border-b border-neutral-200 align-top dark:border-neutral-800"
                >
                  <td className="py-2 pr-4">{name}</td>
                  <td className="py-2 pr-4 font-mono text-xs break-all">
                    {series}
                  </td>
                  <td className="py-2">{effect}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Factor weights in {RULE_VERSION}: macro 1.0. Other factors will be
          added as their data becomes available.
        </p>
        <p>
          Scores are point-in-time: a score for a given date only uses data
          released on or before that date.
        </p>
      </section>

      <section id="data" className={body}>
        <h2 className={h2}>Data sources and limits</h2>
        <ul className="list-disc pl-6">
          <li>
            Macro data comes from State Bank of Pakistan and Pakistan Bureau of
            Statistics open data.
          </li>
          <li>
            There are no live PSX prices yet. We are waiting for a licensed feed
            and do not scrape prices.
          </li>
          <li>
            Scores stay hidden on the site until the backtest review is done.
          </li>
          <li>Times are shown in Pakistan time.</li>
        </ul>
      </section>

      <p className="text-sm">
        Rule version: {RULE_VERSION}. Older rule versions are kept unchanged, so
        past scores can always be traced to the rules that made them.
      </p>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Educational information, not investment advice.
      </p>
    </main>
  );
}
