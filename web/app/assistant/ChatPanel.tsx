"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  type FormEvent,
  type KeyboardEvent,
  type Ref,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Disclaimer from "../Disclaimer";
import s from "./assistant.module.css";

type Citation = { n: number; title: string; url: string | null };
type Msg = {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
};

const KEY = "iq-chat";
const STARTERS = ["s1", "s2", "s3"] as const;
const CHIP =
  "inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1 text-xs font-medium text-ink transition-colors duration-200 hover:border-accent hover:text-accent";

function load(): Msg[] {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as Msg[];
  } catch {
    return [];
  }
}

// No matchMedia (tests, old browsers) counts as reduced motion: replies show at once.
function calm() {
  return (
    !window.matchMedia ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Three rising score bars; `grow` animates them in. */
export function Mark({
  className = "",
  grow,
}: {
  className?: string;
  grow?: boolean;
}) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill="currentColor">
      {[
        [4, 13, 7],
        [10, 9, 11],
        [16, 4, 16],
      ].map(([x, y, h], i) => (
        <rect
          key={x}
          x={x}
          y={y}
          width="4"
          height={h}
          rx="1.5"
          className={grow ? s.bar : undefined}
          style={grow ? { animationDelay: `${150 + i * 110}ms` } : undefined}
        />
      ))}
    </svg>
  );
}

function Sources({ items }: { items: Citation[] }) {
  const t = useTranslations("Assistant");
  return (
    <div className="mt-3 border-t border-line pt-2.5 motion-safe:animate-in">
      <p className="font-mono text-[10px] tracking-[0.14em] text-muted uppercase">
        {t("sources")}
      </p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {items.map((c) => {
          const n = (
            <span aria-hidden className="font-mono text-[10px] text-accent">
              {c.n}
            </span>
          );
          return (
            <li key={c.n}>
              {!c.url ? (
                <span className={CHIP}>
                  {n}
                  {c.title}
                </span>
              ) : c.url.startsWith("/") ? (
                <Link href={c.url} className={CHIP}>
                  {n}
                  {c.title}
                </Link>
              ) : (
                <a
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={CHIP}
                >
                  {n}
                  {c.title}
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Word-by-word reveal (~20ms a word). Hidden from screen readers until done, then the
// parent renders the plain text once so the live region reads it in one go.
function Typed({
  text,
  onDone,
  onTick,
}: {
  text: string;
  onDone: () => void;
  onTick: () => void;
}) {
  const t = useTranslations("Assistant");
  const words = text.split(/(\s+)/);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= words.length) return onDone();
    const id = setTimeout(() => {
      setN((c) => c + 2);
      onTick();
    }, 20);
    return () => clearTimeout(id);
  }, [n, words.length, onDone, onTick]);
  return (
    <button
      type="button"
      onClick={() => setN(words.length)}
      aria-label={t("skip")}
      className="block w-full cursor-default text-left whitespace-pre-line"
    >
      <span aria-hidden>{words.slice(0, n).join("")}</span>
    </button>
  );
}

// Answers are plain text from /api/chat (never HTML), already checked by the guardrails.
export default function ChatPanel({
  onClose,
  onReply,
  inputRef,
  className = "",
}: {
  onClose?: () => void;
  onReply?: () => void;
  inputRef?: Ref<HTMLTextAreaElement>;
  className?: string;
}) {
  const t = useTranslations("Assistant");
  const lang = useLocale() === "ur-roman" ? "ur-roman" : "en";
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [typing, setTyping] = useState<number | null>(null);
  const log = useRef<HTMLDivElement>(null);

  // sessionStorage only exists in the browser, so history loads after mount.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMsgs(load()), []);
  const scroll = useCallback(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);
  const done = useCallback(() => setTyping(null), []);
  useEffect(scroll, [msgs, state, scroll]);

  function save(next: Msg[]) {
    setMsgs(next);
    sessionStorage.setItem(KEY, JSON.stringify(next));
  }

  async function send(q: string) {
    const content = q.trim().slice(0, 500);
    if (!content || state === "loading") return;
    const history = [...msgs, { role: "user" as const, content }];
    save(history);
    setText("");
    setTyping(null);
    setState("loading");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lang,
          messages: history
            .slice(-8)
            .map((m) => ({ role: m.role, content: m.content.slice(0, 500) })),
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const out = (await res.json()) as {
        answer: string;
        citations: Citation[];
      };
      save([
        ...history,
        { role: "assistant", content: out.answer, citations: out.citations },
      ]);
      if (!calm()) setTyping(history.length);
      setState("idle");
      onReply?.();
    } catch {
      setState("error");
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(text);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(text);
    }
  }

  const iconBtn =
    "grid size-11 place-items-center rounded-full text-muted transition-colors duration-200 hover:bg-ground hover:text-ink disabled:opacity-40";

  return (
    <section
      aria-labelledby="assistant-title"
      className={`flex min-h-0 flex-col overflow-hidden rounded-card border border-line bg-card text-ink shadow-[var(--highlight)] [overflow-wrap:anywhere] ${className}`}
    >
      <header className="flex items-center gap-3 border-b border-line py-3 pr-2 pl-4">
        <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-accent text-card">
          <Mark className="size-[18px]" />
          <span
            aria-hidden
            className={`absolute right-0 bottom-0 size-3 rounded-full border-2 border-card bg-tail ${s.live}`}
          />
        </span>
        <div className="min-w-0 flex-1">
          <h2
            id="assistant-title"
            className="truncate leading-tight font-semibold tracking-tight"
          >
            {t("title")}
          </h2>
          <p className="truncate text-xs text-muted">{t("subtitle")}</p>
        </div>
        <button
          type="button"
          disabled={state === "loading" || msgs.length === 0}
          onClick={() => {
            save([]);
            setTyping(null);
            setState("idle");
          }}
          aria-label={t("clear")}
          title={t("clear")}
          className={iconBtn}
        >
          <svg aria-hidden viewBox="0 0 20 20" className="size-5" fill="none">
            <path
              d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16h9a1.5 1.5 0 0 0 1.5-1.5V10M14.5 3.5l2 2L10 12l-2.6.6L8 10l6.5-6.5Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            title={t("close")}
            className={iconBtn}
          >
            <svg aria-hidden viewBox="0 0 20 20" className="size-5">
              <path
                d="M5 8l5 5 5-5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
          </button>
        )}
      </header>

      <div
        ref={log}
        role="log"
        aria-live="polite"
        aria-label={t("title")}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-5"
      >
        {msgs.length === 0 && (
          <div className="my-auto flex flex-col gap-2">
            <span className="mb-3 grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent">
              <Mark className="size-7" grow />
            </span>
            <p className="text-xl font-semibold tracking-[-0.02em] text-balance motion-safe:animate-in">
              {t("intro")}
            </p>
            <p className="mt-3 mb-1 font-mono text-[11px] tracking-[0.14em] text-muted uppercase">
              {t("try")}
            </p>
            {STARTERS.map((k, i) => (
              <button
                key={k}
                type="button"
                onClick={() => void send(t(k))}
                style={{ animationDelay: `${200 + i * 80}ms` }}
                className="group flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-2.5 text-left text-sm transition-[border-color,background-color,transform] duration-200 hover:-translate-y-px hover:border-accent hover:bg-accent-soft motion-safe:animate-in"
              >
                {t(k)}
                <span
                  aria-hidden
                  className="text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-accent"
                >
                  →
                </span>
              </button>
            ))}
          </div>
        )}
        {msgs.map((m, i) =>
          m.role === "user" ? (
            <p
              key={i}
              className={`max-w-[85%] self-end rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-sm whitespace-pre-line text-card ${s.fromRight}`}
            >
              <span className="sr-only">{t("you")}: </span>
              {m.content}
            </p>
          ) : (
            <div
              key={i}
              className={`max-w-[92%] self-start rounded-2xl rounded-bl-md border border-line bg-ground px-4 py-3 text-sm leading-relaxed ${s.fromLeft}`}
            >
              {typing === i ? (
                <Typed text={m.content} onDone={done} onTick={scroll} />
              ) : (
                <>
                  <p className="whitespace-pre-line">
                    <span className="sr-only">{t("title")}: </span>
                    {m.content}
                  </p>
                  {m.citations && m.citations.length > 0 && (
                    <Sources items={m.citations} />
                  )}
                </>
              )}
            </div>
          ),
        )}
        {state === "loading" && (
          <div
            role="status"
            className={`flex h-10 items-center gap-1 self-start rounded-2xl rounded-bl-md border border-line bg-ground px-4 ${s.fromLeft}`}
          >
            <span className="sr-only">{t("thinking")}</span>
            {[0, 160, 320].map((d) => (
              <span
                key={d}
                aria-hidden
                style={{ animationDelay: `${d}ms` }}
                className={`size-1.5 rounded-full bg-muted ${s.dot}`}
              />
            ))}
          </div>
        )}
        {state === "error" && (
          <p role="alert" className="text-sm font-medium text-head">
            {t("error")}
          </p>
        )}
      </div>

      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-2 border-t border-line px-3 pt-3 pb-2"
      >
        <label htmlFor="assistant-input" className="sr-only">
          {t("label")}
        </label>
        <div className="flex items-end gap-2 rounded-3xl border border-line bg-ground p-1.5 transition-colors duration-200 focus-within:border-accent">
          <textarea
            id="assistant-input"
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            maxLength={500}
            rows={1}
            placeholder={t("placeholder")}
            aria-describedby="assistant-hint"
            className="max-h-28 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3 py-3 text-base leading-5 [field-sizing:content] focus-visible:outline-none sm:text-sm"
          />
          <button
            type="submit"
            disabled={state === "loading" || !text.trim()}
            className={`grid size-11 shrink-0 place-items-center rounded-full bg-accent text-card hover:bg-ink disabled:opacity-40 ${s.send}`}
          >
            <span className="sr-only">{t("send")}</span>
            <svg
              aria-hidden
              width="19"
              height="19"
              stroke="currentColor"
              fill="none"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path d="M12 21V4M4 12l8-8 8 8" />
            </svg>
          </button>
        </div>
        <p id="assistant-hint" className="sr-only">
          {t("hint")}
        </p>
        <div className="px-2 [&_p]:text-[11px] [&_p]:leading-snug">
          <Disclaimer />
        </div>
      </form>
    </section>
  );
}
