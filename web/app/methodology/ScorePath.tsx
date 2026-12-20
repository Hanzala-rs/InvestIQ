"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, type ReactNode } from "react";
import s from "./ScorePath.module.css";

// Example readout values, labelled on the page as an illustration; not live data.
const RATE = 10.0;
const SCORE = 36.6;
// Stage nodes in a 1200×210 viewBox, one per column of the stage list below.
const NODES = [
  [120, 150],
  [360, 60],
  [600, 150],
  [840, 60],
  [1080, 150],
];
const LEGS = NODES.slice(1).map(([x, y], i) => {
  const [x0, y0] = NODES[i];
  return `M${x0} ${y0} C${x0 + 130} ${y0} ${x - 130} ${y} ${x} ${y}`;
});
const GHOST = LEGS.map((d, i) => (i ? d.replace(/^M[\d ]+/, "") : d)).join(" ");
// 0.00–0.06 arrive · 0.06–0.92 four legs draw one after another · 0.92–1.00 hold, then leave
const WINDOW = [0.06, 0.92];
const STAGES = ["s1", "s2", "s3", "s4", "s5"] as const;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => 1 - (1 - t) ** 3;
const setText = (el: Element | null, v: string) => {
  // Write the existing text node so React keeps owning it.
  if (el?.firstChild) el.firstChild.nodeValue = v;
};

export default function ScorePath({
  version,
  lo,
  hi,
  children,
}: {
  version: string;
  lo: number;
  hi: number;
  children: ReactNode;
}) {
  const t = useTranslations("Methodology");
  const root = useRef<HTMLElement>(null);
  const stageLabels = STAGES.map((_, i) =>
    t("stageOf", { n: i + 1, total: 5 }),
  );

  useEffect(() => {
    const el = root.current!;
    const page = el.parentElement!;
    // Reveals below the stage: hidden only once this script runs, shown once seen.
    page.dataset.js = "";
    const targets = [...page.querySelectorAll("[data-reveal]")];
    let io: IntersectionObserver | undefined;
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver(
        (entries) =>
          entries.forEach((e) => {
            if (!e.isIntersecting) return;
            e.target.setAttribute("data-in", "");
            io!.unobserve(e.target);
          }),
        { rootMargin: "0px 0px -10% 0px" },
      );
      targets.forEach((x) => io!.observe(x));
    } else targets.forEach((x) => x.setAttribute("data-in", ""));
    const stopReveals = () => io?.disconnect();

    // Reduced motion keeps the server-rendered final state: drawn, all lit, not pinned.
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
      return stopReveals;

    const legs = [...el.querySelectorAll<SVGPathElement>("[data-leg]")];
    const nodes = [...el.querySelectorAll("[data-node]")];
    const items = [...el.querySelectorAll("[data-stage]")];
    const rider = el.querySelector("[data-rider]")!;
    const rate = el.querySelector("[data-rate]");
    const score = el.querySelector("[data-score]");
    const label = el.querySelector("[data-label]");
    const band = el.querySelector<HTMLElement>("[data-band]")!;
    const logged = el.querySelector<HTMLElement>("[data-logged]")!;
    const bar =
      document.querySelector<HTMLElement>(".iq-bar")?.offsetHeight ?? 0;
    el.style.setProperty("--bar", `${bar}px`);
    el.dataset.live = "";

    let last = -1;
    let current = -1;
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      if (rect.bottom < 0 || rect.top > vh) return;
      const p = clamp((bar - rect.top) / Math.max(1, rect.height - (vh - bar)));
      if (Math.abs(p - last) < 0.00005) return;
      last = p;

      const u = clamp((p - WINDOW[0]) / (WINDOW[1] - WINDOW[0])) * legs.length;
      const active = Math.min(legs.length, Math.floor(u));
      legs.forEach((path, i) => {
        const k = ease(clamp(u - i));
        path.style.strokeDashoffset = String(1 - k);
        if (i === Math.min(active, legs.length - 1) && path.getPointAtLength) {
          const pt = path.getPointAtLength(path.getTotalLength() * k);
          rider.setAttribute("transform", `translate(${pt.x} ${pt.y})`);
        }
      });
      // The counter follows the leg it belongs to, so the number and the line agree.
      setText(rate, (ease(clamp(u)) * RATE).toFixed(1));
      setText(score, (ease(clamp(u - 2)) * SCORE).toFixed(1));
      band.style.opacity = u >= 3 ? "1" : "0.25";
      logged.style.opacity = active >= 4 ? "1" : "0";

      if (active !== current) {
        current = active;
        nodes.forEach((n, i) => n.toggleAttribute("data-lit", i <= active));
        items.forEach((n, i) => {
          n.toggleAttribute("data-lit", i <= active);
          n.toggleAttribute("data-on", i === active);
        });
        setText(label, stageLabels[active]);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      stopReveals();
    };
    // stageLabels only change with the locale, which reloads the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const v = { version, lo, hi };
  return (
    <section ref={root} className={s.stage} aria-labelledby="path-title">
      <div className={s.pin}>
        <div className={s.head}>
          {children}
          <p className="iq-eyebrow text-accent" id="path-title">
            {t("pathEyebrow")}
          </p>
        </div>

        <svg
          className={s.svg}
          viewBox="0 0 1200 210"
          aria-hidden="true"
          focusable="false"
        >
          <path className={s.ghost} d={GHOST} />
          {LEGS.map((d) => (
            <path key={d} data-leg="" className={s.leg} d={d} pathLength={1} />
          ))}
          {NODES.map(([x, y], i) => (
            <g key={x} data-node="" data-lit="" className={s.node}>
              <circle cx={x} cy={y} r={15} />
              <text x={x} y={y + 5} textAnchor="middle">
                {i + 1}
              </text>
            </g>
          ))}
          <g data-rider="" className={s.rider} transform="translate(1080 150)">
            <circle r={24} />
          </g>
        </svg>

        <p className={s.readout} aria-hidden="true">
          <span className={s.ex}>
            <span data-label="">{stageLabels[4]}</span> · {t("exampleLabel")}
          </span>
          <span className={s.value}>
            {t("exPolicy")} <b data-rate="">{RATE.toFixed(1)}</b>% →{" "}
            {t("exSector")} <b data-score="">{SCORE.toFixed(1)}</b> ·{" "}
            <span data-band="" className="text-head">
              {t("bandHeadwind")}
            </span>{" "}
            <span data-logged="" className="text-muted">
              · {t("exLogged", { version })}
            </span>
          </span>
        </p>

        <ol className={s.list}>
          {STAGES.map((k, i) => (
            <li key={k} data-stage="" data-lit="" className={s.item}>
              <span className={s.num}>{String(i + 1).padStart(2, "0")}</span>
              <h3 className={s.title}>{t(`${k}Title`)}</h3>
              <p className={s.body}>{t(`${k}Body`, v)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
