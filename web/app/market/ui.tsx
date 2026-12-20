import type { ReactNode } from "react";

// Shared by the market and sector pages.
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
export const DAY = 86_400_000;

export const todayPkt = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(
    new Date(),
  );
export const daysAgo = (iso: string) =>
  (Date.parse(todayPkt()) - Date.parse(iso)) / DAY;
// yyyy-mm-dd -> d MMM yyyy, built by hand so every locale/ICU prints the same text
export function fmtDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
// null = 404 (nothing published yet); throws on any other failure.
export async function getJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return (await res.json()) as T;
}

// Page header shared by every page: mono eyebrow, h1, one-line intro.
export function PageHeader({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-2">
      <p className="iq-eyebrow">{eyebrow}</p>
      <h1 className="iq-h1">{title}</h1>
      {intro && <p className="text-muted">{intro}</p>}
      {children}
    </header>
  );
}

export function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="iq-card flex flex-col gap-3">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Table({
  caption,
  head,
  rows,
  mobileHidden = -1,
}: {
  caption: string;
  head: string[];
  rows: string[][];
  mobileHidden?: number; // column index hidden below 640px so the table fits 360px
}) {
  const hide = (i: number) =>
    i === mobileHidden ? " hidden sm:table-cell" : "";
  return (
    <div className="overflow-x-auto">
      <table className="iq-table max-sm:[&_td]:px-2 max-sm:[&_th]:px-2">
        <caption className="mb-2 text-left text-sm text-muted">
          {caption}
        </caption>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h} scope="col" className={hide(i).trim() || undefined}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([first, ...rest]) => (
            <tr key={first}>
              <th scope="row" className="font-medium">
                {first}
              </th>
              {rest.map((v, i) => (
                <td key={i} className={`iq-num${hide(i + 1)}`}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
