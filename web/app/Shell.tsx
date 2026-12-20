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
export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    nav = useTranslations("Nav"),
    home = useTranslations("Home");
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (menu.current) menu.current.open = false;
  };
  const links = routes.map(([href, key, d]) => (
    <Link
      key={href}
      href={"/" + href}
      onClick={close}
      aria-current={
        (path.split("/")[1] || "dashboard") === href ? "page" : undefined
      }
    >
      <Icon d={d} />
      {key === "dashboard" ? nav(key) : home(key)}
    </Link>
  ));
  return (
    <header className="iq-bar">
      <div>
        <Link href="/" className="iq-logo" aria-label={nav("home")}>
          <svg aria-hidden width="32" height="32" viewBox="0 0 32 32">
            <rect width="32" height="32" rx="9" fill="#00766a" />
            <path
              stroke="white"
              strokeWidth="3.4"
              strokeLinecap="round"
              d="M9 22v-6m7 6V11m7 11V7"
            />
            <path
              stroke="#83f8cd"
              strokeWidth="3.4"
              strokeLinecap="round"
              d="M9 16v6"
            />
          </svg>
          <span>
            Invest<b>IQ</b>
          </span>
        </Link>
        <nav aria-label={nav("menu")}>
          {links.slice(0, 5)}
          <details
            ref={menu}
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
            <summary aria-label={nav("menu")}>
              <span>{nav("more")}</span>
              <Icon d="M6 9l6 6 6-6" />
            </summary>
            <div>{links}</div>
          </details>
        </nav>
        {children}
        <Link className="iq-user" href="/profile" aria-label={nav("profile")}>
          <Icon d="M8 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0ZM4 21a8 7 0 0 1 16 0" />
        </Link>
      </div>
    </header>
  );
}
