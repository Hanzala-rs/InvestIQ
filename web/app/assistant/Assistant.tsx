"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ChatPanel from "./ChatPanel";

// Floating "Assistant" on every page. A page that has <aside id="assistant-slot">
// (the dashboard) gets the chat docked there instead; /ask shows it full-page.
export default function Assistant() {
  const t = useTranslations("Assistant");
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  // The slot is rendered by the page, so look for it after each navigation.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setSlot(document.getElementById("assistant-slot")), [path]);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (path === "/ask") return null;
  if (slot) return createPortal(<ChatPanel className="h-[36rem]" />, slot);

  return (
    <>
      {open && (
        <div
          role="dialog"
          aria-label={t("title")}
          className="fixed inset-x-0 bottom-0 z-50 flex h-[85dvh] sm:inset-x-auto sm:right-6 sm:bottom-24 sm:h-[min(40rem,calc(100dvh-8rem))] sm:w-[26rem]"
        >
          <ChatPanel
            inputRef={input}
            onClose={() => {
              setOpen(false);
              button.current?.focus();
            }}
            className="w-full rounded-b-none sm:rounded-b-xl"
          />
        </div>
      )}
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`fixed right-4 bottom-4 z-40 items-center gap-2 rounded-full bg-blue-700 px-5 py-3 font-medium text-white shadow-lg hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:right-6 sm:bottom-6 dark:focus-visible:outline-blue-300 ${open ? "hidden sm:flex" : "flex"}`}
      >
        <svg aria-hidden viewBox="0 0 20 20" className="size-5" fill="none">
          <path
            d="M4 4.5h12a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3H4A1.5 1.5 0 0 1 2.5 13V6A1.5 1.5 0 0 1 4 4.5Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
        {t("open")}
      </button>
    </>
  );
}
