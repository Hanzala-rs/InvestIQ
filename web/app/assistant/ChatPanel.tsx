"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  type FormEvent,
  type KeyboardEvent,
  type Ref,
  useEffect,
  useRef,
  useState,
} from "react";
import Disclaimer from "../Disclaimer";
import { LINK } from "../sectors/bands";

type Citation = { n: number; title: string; url: string | null };
type Msg = {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
};

const KEY = "iq-chat";
const STARTERS = ["s1", "s2", "s3"] as const;

function load(): Msg[] {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as Msg[];
  } catch {
    return [];
  }
}

function Sources({ items }: { items: Citation[] }) {
  const t = useTranslations("Assistant");
  return (
    <div className="mt-3 border-t border-line pt-2 text-xs">
      <p className="font-mono text-[10px] tracking-[0.14em] text-muted uppercase">
        {t("sources")}
      </p>
      <ol className="mt-1 flex flex-col gap-0.5">
        {items.map((c) => (
          <li key={c.n}>
            [{c.n}]{" "}
            {!c.url ? (
              c.title
            ) : c.url.startsWith("/") ? (
              <Link href={c.url} className={LINK}>
                {c.title}
              </Link>
            ) : (
              <a
                href={c.url}
                target="_blank"
                rel="noopener noreferrer"
                className={LINK}
              >
                {c.title}
              </a>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

// Answers are plain text from /api/chat (never HTML), already checked by the guardrails.
export default function ChatPanel({
  docked,
  onClose,
  inputRef,
  className = "",
}: {
  docked?: boolean;
  onClose?: () => void;
  inputRef?: Ref<HTMLTextAreaElement>;
  className?: string;
}) {
  const t = useTranslations("Assistant");
  const lang = useLocale() === "ur-roman" ? "ur-roman" : "en";
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const end = useRef<HTMLDivElement>(null);

  // sessionStorage only exists in the browser, so history loads after mount.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMsgs(load()), []);
  useEffect(() => {
    const log = end.current?.parentElement;
    if (log) log.scrollTop = log.scrollHeight;
  }, [msgs, state]);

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
      setState("idle");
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

  return (
    <section
      aria-labelledby="assistant-title"
      className={`flex min-h-0 flex-col overflow-hidden rounded-card border border-line bg-card text-ink shadow-[var(--highlight)] [overflow-wrap:anywhere] ${className}`}
    >
      <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <span aria-hidden className="size-2 shrink-0 rounded-full bg-accent" />
        <div className="flex-1">
          <h2 id="assistant-title" className="font-semibold tracking-tight">
            {t("title")}
          </h2>
          <p className="font-mono text-[11px] tracking-[0.08em] text-muted uppercase">
            {t("subtitle")}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {msgs.length > 0 && (
            <button
              type="button"
              disabled={state === "loading"}
              onClick={() => {
                save([]);
                setState("idle");
              }}
              className="min-h-11 rounded-full px-3 text-sm whitespace-nowrap text-muted transition-colors hover:bg-ground hover:text-ink"
            >
              {t("clear")}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t("close")}
              className="grid size-11 place-items-center rounded-full text-muted transition-colors hover:bg-ground hover:text-ink"
            >
              <svg aria-hidden viewBox="0 0 20 20" className="size-5">
                <path
                  d="M5 5l10 10M15 5L5 15"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          )}
        </div>
      </header>

      <div
        role="log"
        aria-live="polite"
        aria-label={t("title")}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-5 py-5"
      >
        {msgs.length === 0 && (
          <div className="my-auto flex flex-col gap-2">
            <p className="text-xl font-semibold tracking-[-0.02em] text-balance">
              {t("intro")}
            </p>
            <p className="mt-3 font-mono text-[11px] tracking-[0.14em] text-muted uppercase">
              {t("try")}
            </p>
            {STARTERS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => void send(t(k))}
                className="min-h-11 rounded-2xl border border-line px-4 py-2.5 text-left text-sm transition-colors hover:border-accent hover:bg-accent-soft"
              >
                {t(k)}
              </button>
            ))}
          </div>
        )}
        {msgs.map((m, i) =>
          m.role === "user" ? (
            <p
              key={i}
              className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-sm whitespace-pre-line text-card motion-safe:animate-in"
            >
              <span className="sr-only">{t("you")}: </span>
              {m.content}
            </p>
          ) : (
            <div
              key={i}
              className="max-w-[92%] self-start rounded-2xl rounded-bl-md border border-line bg-ground px-4 py-3 text-sm leading-relaxed motion-safe:animate-in"
            >
              <p className="whitespace-pre-line">
                <span className="sr-only">{t("title")}: </span>
                {m.content}
              </p>
              {m.citations && m.citations.length > 0 && (
                <Sources items={m.citations} />
              )}
            </div>
          ),
        )}
        {state === "loading" && (
          <div
            role="status"
            className="flex items-center gap-1 self-start rounded-2xl rounded-bl-md border border-line bg-ground px-4 py-3"
          >
            <span className="sr-only">{t("thinking")}</span>
            {[0, 150, 300].map((d) => (
              <span
                key={d}
                aria-hidden
                style={{ animationDelay: `${d}ms` }}
                className="size-1.5 animate-bounce rounded-full bg-muted motion-reduce:animate-none"
              />
            ))}
          </div>
        )}
        {state === "error" && (
          <p role="alert" className="text-sm font-medium text-head">
            {t("error")}
          </p>
        )}
        <div ref={end} />
      </div>

      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-2 border-t border-line px-4 py-3"
      >
        <label htmlFor="assistant-input" className="sr-only">
          {t("label")}
        </label>
        <div className="flex items-end gap-2 rounded-3xl border border-line bg-ground p-1.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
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
            className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-card transition-colors hover:bg-ink disabled:opacity-40"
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
        <div className="px-1 [&_p]:text-xs">{!docked && <Disclaimer />}</div>
      </form>
    </section>
  );
}
