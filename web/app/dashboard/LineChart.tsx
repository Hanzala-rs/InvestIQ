import { useState } from "react";
import { useTranslations } from "next-intl";
import { fmtDate } from "../market/ui";

export type Series = {
  name: string;
  values: { x: string; y: number }[]; // x = yyyy-mm-dd, oldest first
  className: string; // text colour; the line uses currentColor
  dashed?: boolean; // second pattern so series never differ by colour alone
};

// Same approach as the stock price chart: plain SVG, stretched to the box, with
// HTML axis labels so text stays readable at 360px and 1280px.
export default function LineChart({
  series,
  label,
  domain,
  ticks,
  fmt = (n) => n.toFixed(1),
  tickFmt = fmt,
}: {
  series: Series[];
  label: string; // text summary for screen readers
  domain?: [number, number];
  ticks?: number[];
  fmt?: (n: number) => string;
  tickFmt?: (n: number) => string; // axis labels, e.g. whole numbers
}) {
  const [active, setActive] = useState<string | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const t = useTranslations("Dashboard");
  const ys = series.flatMap((s) => s.values.map((v) => v.y));
  const xs = [...new Set(series.flatMap((s) => s.values.map((v) => v.x)))]
    .sort()
    .filter(Boolean);
  if (!ys.length) return null;
  let [lo, hi] = domain ?? [Math.min(...ys), Math.max(...ys)];
  if (!domain) {
    const pad = (hi - lo || Math.abs(hi) || 1) * 0.1;
    [lo, hi] = [lo - pad, hi + pad];
  }
  const marks = ticks ?? [lo, (lo + hi) / 2, hi];
  const y = (v: number) => 100 - ((v - lo) / (hi - lo)) * 100;
  const x = (d: string) =>
    xs.length > 1 ? (xs.indexOf(d) / (xs.length - 1)) * 100 : 50;
  return (
    <figure className="flex flex-col gap-2">
      <div className="relative flex gap-2">
        <div
          aria-hidden
          className="relative h-36 w-8 shrink-0 text-right font-mono text-[10px] text-muted tabular-nums sm:h-40"
        >
          {marks.map((m) => (
            <span
              key={m}
              className="absolute right-0 -translate-y-1/2"
              style={{ top: `${y(m)}%` }}
            >
              {tickFmt(m)}
            </span>
          ))}
        </div>
        <svg
          role="img"
          aria-label={label}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="h-36 min-w-0 flex-1 cursor-crosshair overflow-visible sm:h-40"
          onPointerMove={(e) => {
            const b = e.currentTarget.getBoundingClientRect();
            setCursor(
              Math.max(
                0,
                Math.min(
                  xs.length - 1,
                  Math.round(
                    ((e.clientX - b.left) / b.width) * (xs.length - 1),
                  ),
                ),
              ),
            );
          }}
          onPointerLeave={() => setCursor(null)}
        >
          {marks.map((m) => (
            <line
              key={m}
              x1="0"
              x2="100"
              y1={y(m)}
              y2={y(m)}
              className="stroke-line"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {series.map((s) => (
            <polyline
              key={s.name}
              opacity={active && active !== s.name ? 0.14 : 1}
              className={s.className}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              style={{ transition: "opacity .2s" }}
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={s.dashed ? "6 4" : undefined}
              vectorEffect="non-scaling-stroke"
              points={s.values.map((v) => `${x(v.x)},${y(v.y)}`).join(" ")}
            />
          ))}

          {cursor !== null && xs[cursor] && (
            <line
              x1={x(xs[cursor])}
              x2={x(xs[cursor])}
              y1="0"
              y2="100"
              className="stroke-muted"
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {cursor !== null && xs[cursor] && (
          <div
            className="pointer-events-none absolute top-0 z-10 flex min-w-40 flex-col gap-1 rounded-2xl border border-line bg-card px-3 py-2 text-xs shadow-[0_12px_32px_-12px_rgb(0_0_0/0.25)]"
            style={cursor < xs.length / 2 ? { right: 0 } : { left: 40 }}
          >
            <strong className="font-mono text-[11px] font-medium text-muted">
              {fmtDate(xs[cursor])}
            </strong>
            {series.map((s) => {
              const v = s.values.find((p) => p.x === xs[cursor]);
              return (
                v && (
                  <div key={s.name} className="flex justify-between gap-3">
                    {s.name} <b className="iq-num">{fmt(v.y)}</b>
                  </div>
                )
              );
            })}
          </div>
        )}
      </div>
      <div
        aria-hidden
        className="ml-10 flex justify-between font-mono text-[10px] text-muted"
      >
        <span>{fmtDate(xs[0])}</span>
        <span>{fmtDate(xs[xs.length - 1])}</span>
      </div>
      {series.length > 1 && (
        <figcaption>
          <ul className="grid grid-cols-1 gap-x-4 gap-y-0.5 text-sm sm:grid-cols-2">
            {series.map((s) => (
              <li key={s.name} className="min-w-0">
                <button
                  type="button"
                  aria-pressed={active === s.name}
                  onClick={() => setActive(active === s.name ? null : s.name)}
                  className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-xl px-2 text-left transition-colors hover:bg-ground aria-pressed:bg-accent-soft"
                >
                  <svg
                    aria-hidden
                    viewBox="0 0 24 4"
                    className={`h-1 w-6 shrink-0 ${s.className}`}
                  >
                    <line
                      x1="0"
                      x2="24"
                      y1="2"
                      y2="2"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeDasharray={s.dashed ? "5 3" : undefined}
                    />
                  </svg>
                  <span className="break-words">{s.name}</span>
                  <span className="iq-num ml-auto font-medium">
                    {fmt(s.values[s.values.length - 1].y)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </figcaption>
      )}
      <details className="text-sm">
        <summary className="inline-flex min-h-11 items-center gap-1 font-medium text-accent">
          {t("table")}
        </summary>
        <div className="overflow-auto">
          <table className="iq-table iq-num text-xs whitespace-nowrap">
            <thead>
              <tr>
                <th>{t("date")}</th>
                {series.map((s) => (
                  <th key={s.name}>{s.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {xs.map((date) => (
                <tr key={date}>
                  <th scope="row">{fmtDate(date)}</th>
                  {series.map((s) => {
                    const v = s.values.find((p) => p.x === date);
                    return <td key={s.name}>{v ? fmt(v.y) : "—"}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
