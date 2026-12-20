"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import ChatPanel from "./ChatPanel";

// The dashboard owns its panel so it can render without a portal during hydration.
export default function Assistant({
  dashboard = false,
}: { dashboard?: boolean } = {}) {
  const t = useTranslations("Assistant");
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [wide, setWide] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!dashboard || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 1150px)");
    function dock() {
      setWide(mq.matches);
    }
    dock();
    mq.addEventListener("change", dock);
    return () => mq.removeEventListener("change", dock);
  }, [path, dashboard]);

  useEffect(() => {
    if (!open || (dashboard && wide)) return;
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, dashboard, wide]);

  if (path === "/ask" || (!dashboard && path === "/dashboard")) return null;
  if (dashboard && wide)
    return (
      <aside
        id="assistant-slot"
        aria-label={t("title")}
        className="sticky top-24 w-[340px] shrink-0"
      >
        <ChatPanel
          docked
          className="h-[calc(100dvh-8rem)] max-h-[860px] min-h-[460px]"
        />
      </aside>
    );

  return (
    <>
      {open && (
        <div
          role="dialog"
          aria-label={t("title")}
          className="fixed inset-x-0 bottom-0 z-50 flex h-[85dvh] motion-safe:animate-in sm:inset-x-auto sm:right-6 sm:bottom-24 sm:h-[min(40rem,calc(100dvh-8rem))] sm:w-[26rem]"
        >
          <ChatPanel
            inputRef={input}
            onClose={() => {
              setOpen(false);
              button.current?.focus();
            }}
            className="w-full rounded-b-none shadow-[0_24px_64px_-16px_rgb(0_0_0/0.3)] sm:rounded-b-card"
          />
        </div>
      )}
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`fixed right-4 bottom-4 z-40 min-h-12 min-w-12 items-center justify-center gap-2 rounded-full bg-ink px-4 text-sm font-medium text-card shadow-[0_12px_32px_-8px_rgb(0_0_0/0.35)] transition-colors hover:bg-accent sm:right-6 sm:bottom-6 sm:px-5 ${open ? "hidden sm:flex" : "flex"}`}
      >
        <svg aria-hidden viewBox="0 0 20 20" className="size-5" fill="none">
          <path
            d="M4 4.5h12a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3H4A1.5 1.5 0 0 1 2.5 13V6A1.5 1.5 0 0 1 4 4.5Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
        <span className="sr-only sm:not-sr-only">{t("open")}</span>
      </button>
    </>
  );
}
