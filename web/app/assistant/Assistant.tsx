"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import s from "./assistant.module.css";
import ChatPanel from "./ChatPanel";

const GREETED = "iq-greeted";

// Floating chat on every page but /ask (which is the full-page chat). The panel stays
// mounted while closed so a reply can land (unread dot) and the exit can animate.
export default function Assistant() {
  const t = useTranslations("Assistant");
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [greet, setGreet] = useState(false);
  const [unread, setUnread] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const openRef = useRef(open);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // One greeting bubble per session, after 4s.
  useEffect(() => {
    if (sessionStorage.getItem(GREETED)) return;
    const id = setTimeout(() => {
      sessionStorage.setItem(GREETED, "1");
      if (!openRef.current) setGreet(true);
    }, 4000);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!open) return;
    input.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function close() {
    setOpen(false);
    button.current?.focus();
  }

  function toggle() {
    setGreet(false);
    setUnread(false);
    if (open) close();
    else setOpen(true);
  }

  // The phone sheet is modal: keep Tab inside it.
  function trap(e: ReactKeyboardEvent) {
    if (!mobile || e.key !== "Tab" || !panel.current) return;
    const f = panel.current.querySelectorAll<HTMLElement>(
      "button:not(:disabled), textarea, a[href]",
    );
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  if (path === "/ask") return null;

  return (
    <>
      <div
        ref={panel}
        id="assistant-widget"
        role="dialog"
        aria-modal={mobile && open ? true : undefined}
        aria-label={t("title")}
        data-open={open ? "" : undefined}
        inert={!open}
        onKeyDown={trap}
        className={`fixed z-50 flex ${s.panel}`}
      >
        <ChatPanel
          inputRef={input}
          onClose={close}
          onReply={() => {
            if (!openRef.current) setUnread(true);
          }}
          className="w-full max-sm:rounded-none max-sm:border-0 sm:shadow-[0_32px_80px_-20px_rgb(0_0_0/0.35),0_8px_24px_-12px_rgb(0_0_0/0.2)] max-sm:pt-[env(safe-area-inset-top)] max-sm:pb-[env(safe-area-inset-bottom)]"
        />
      </div>

      {greet && !open && (
        <div
          className={`fixed z-40 flex max-w-[calc(100vw-2rem)] items-center gap-1 rounded-2xl rounded-br-md border border-line bg-card py-1 pr-1 pl-4 text-sm text-ink shadow-[0_16px_40px_-16px_rgb(0_0_0/0.35)] ${s.greeting}`}
        >
          <button
            type="button"
            onClick={toggle}
            className="min-h-11 text-left font-medium"
          >
            {t("greeting")}
          </button>
          <button
            type="button"
            onClick={() => setGreet(false)}
            aria-label={t("dismiss")}
            className="grid size-11 shrink-0 place-items-center rounded-full text-muted transition-colors duration-200 hover:bg-ground hover:text-ink"
          >
            <svg aria-hidden viewBox="0 0 20 20" className="size-4">
              <path
                d="M5 5l10 10M15 5L5 15"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      )}

      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="assistant-widget"
        aria-label={unread ? `${t("open")} · ${t("unread")}` : t("open")}
        className={`fixed z-40 grid size-[60px] place-items-center rounded-full bg-accent text-card hover:bg-ink ${s.launcher}`}
      >
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className={`size-6 ${s.icon} ${s.chat}`}
          fill="none"
        >
          <path
            d="M5 5.5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-4.5 3.5v-3.5H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M8 11.5h.01M12 11.5h.01M16 11.5h.01"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className={`size-6 ${s.icon} ${s.x}`}
        >
          <path
            d="M6 6l12 12M18 6L6 18"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        {unread && (
          <span
            aria-hidden
            className={`absolute top-0.5 right-0.5 size-3.5 rounded-full border-2 border-card bg-head ${s.unread}`}
          />
        )}
      </button>
    </>
  );
}
