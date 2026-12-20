import type { ReactNode } from "react";

// Shared by the market and sector pages.
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
export const DAY = 86_400_000;
export const STALE = " (may be out of date)";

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
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-xl font-semibold">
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
  const cell = "border-b border-neutral-200 px-2 py-2 dark:border-neutral-700";
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="mb-2 text-left text-neutral-700 dark:text-neutral-300">
          {caption}
        </caption>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th
                key={h}
                scope="col"
                className={`${cell} font-semibold${hide(i)}`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([first, ...rest]) => (
            <tr key={first}>
              <th scope="row" className={`${cell} font-medium`}>
                {first}
              </th>
              {rest.map((v, i) => (
                <td key={i} className={`${cell}${hide(i + 1)}`}>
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
