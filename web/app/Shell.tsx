"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef } from "react";

const routes = [
  [
    "dashboard",
    "dashboard",
    "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  ],
  ["market", "market", "M3 16l6-6 4 4 8-9M15 5h6v6"],
  ["sectors", "sectors", "M12 3v9h9a9 9 0 1 1-9-9ZM16 3v5h5a8 8 0 0 0-5-5Z"],
  [
    "screener",
    "screener",
    "M3 6h5m4 0h9M3 18h9m4 0h5M8 3h4v6H8zM12 15h4v6h-4z",
  ],
  ["watchlist", "watchlist", "M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4Z"],
  ["compare", "compare", "M3 20h18M5 16V7h5v9M14 16V3h5v13"],
  ["simulate", "simulate", "M2 12h5l3-8 4 16 3-8h5"],
  ["track-record", "trackRecord", "M4 6v5h5M4 11a8 8 0 1 1 1 6M12 7v5l3 2"],
  ["calendar", "calendar", "M3 5h18v16H3zM3 10h18M8 3v4m8-4v4"],
  ["ask", "ask", "M3 4h18v13H9l-6 4Z"],
  ["methodology", "methodology", "M4 4h16v16H4zM8 9h8M8 13h6"],
] as const;
function Icon({ d }: { d: string }) {
  return (
    <svg
      aria-hidden
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={d} />
    </svg>
  );
}
const ITEM =
  "flex min-h-11 items-center gap-2.5 rounded-full px-3.5 text-sm font-medium whitespace-nowrap text-muted transition-colors hover:bg-card hover:text-ink aria-[current=page]:bg-card aria-[current=page]:text-ink aria-[current=page]:shadow-[inset_0_0_0_1px_var(--line)]";

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    nav = useTranslations("Nav"),
    home = useTranslations("Home");
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (menu.current) menu.current.open = false;
  };
  const current = path.split("/")[1] || "dashboard";
  // The first five sit in the bar on wide screens; the menu always holds the rest.
  const links = (inBar: boolean) =>
    routes.map(([href, key, d], i) => (
      <Link
        key={href}
        href={"/" + href}
        onClick={close}
        aria-current={current === href ? "page" : undefined}
        className={
          inBar
            ? `${ITEM} ${i < 5 ? "hidden xl:flex" : "hidden"}`
            : `${ITEM.replace("rounded-full", "rounded-2xl")} ${i < 5 ? "xl:hidden" : ""}`
        }
      >
        <Icon d={d} />
        {key === "dashboard" ? nav(key) : home(key)}
      </Link>
    ));
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ground">
      <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center gap-2 px-3 sm:gap-3 sm:px-6">
        <Link
          href="/"
          aria-label={nav("home")}
          className="mr-2 flex min-h-11 shrink-0 items-center gap-2 rounded-full text-[17px] font-semibold tracking-[-0.03em]"
        >
          <svg aria-hidden width="28" height="28" viewBox="0 0 28 28">
            <rect width="28" height="28" rx="6" className="fill-ink" />
            <path
              strokeWidth="2.6"
              strokeLinecap="round"
              className="stroke-ground"
              d="M8 20v-4m6 4V10m6 10V7"
            />
            <circle cx="20" cy="7" r="2" className="fill-accent" />
          </svg>
          <span>
            Invest<span className="text-accent">IQ</span>
          </span>
        </Link>
        <nav
          aria-label={nav("menu")}
          className="order-last flex items-center gap-1 xl:order-none"
        >
          {links(true)}
          <details
            ref={menu}
            className="relative"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) close();
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                close();
                menu.current?.querySelector("summary")?.focus();
              }
            }}
          >
            <summary
              className={`${ITEM} list-none max-xl:size-11 max-xl:justify-center max-xl:px-0`}
            >
              <span className="sr-only xl:hidden">{nav("menu")}</span>
              <span className="hidden xl:inline">{nav("more")}</span>
              <span className="xl:hidden">
                <Icon d="M4 7h16M4 12h16M4 17h16" />
              </span>
              <span className="hidden xl:inline">
                <Icon d="M6 9l6 6 6-6" />
              </span>
            </summary>
            <div className="absolute top-full right-0 mt-2 flex max-h-[75dvh] w-64 flex-col gap-0.5 overflow-auto rounded-3xl border border-line bg-card p-2 shadow-[0_16px_48px_-12px_rgb(0_0_0/0.18)] motion-safe:animate-in">
              {links(false)}
            </div>
          </details>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {children}
          <Link
            href="/profile"
            aria-label={nav("profile")}
            aria-current={current === "profile" ? "page" : undefined}
            className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-card text-muted transition-colors hover:text-ink aria-[current=page]:text-accent"
          >
            <Icon d="M8 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0ZM4 21a8 7 0 0 1 16 0" />
          </Link>
        </div>
      </div>
    </header>
  );
}
