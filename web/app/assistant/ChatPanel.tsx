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
const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300";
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
    <div className="mt-2 border-t border-neutral-200 pt-2 text-xs dark:border-neutral-700">
      <p className="font-semibold">{t("sources")}</p>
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
      className={`chat flex min-h-0 flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white text-neutral-900 shadow-lg dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 ${className}`}
    >
      <header className="flex items-center justify-between gap-2 border-b border-neutral-200 px-4 py-3 dark:border-neutral-700">
        <svg
          aria-hidden
          viewBox="0 0 36 36"
          width="36"
          height="36"
          className="shrink-0"
        >
          <rect width="36" height="36" rx="11" fill="#006f63" />
          <path
            fill="white"
            d="M16 7Q17 18 27 19Q17 20 16 30Q15 20 5 19Q15 18 16 7"
          />
          <path
            fill="#94f7cf"
            d="M26 4Q26 10 32 10Q26 11 26 16Q25 11 20 10Q25 10 26 4"
          />
        </svg>
        <div className="flex-1">
          <h2 id="assistant-title" className="font-semibold">
            {t("title")}
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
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
              className={`rounded-md px-2 py-1 text-sm whitespace-nowrap text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800 ${FOCUS}`}
            >
              {t("clear")}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t("close")}
              className={`rounded-md p-1.5 text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800 ${FOCUS}`}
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
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
      >
        {msgs.length === 0 && (
          <div className="starters flex flex-col gap-2">
            <p className="text-sm text-neutral-700 dark:text-neutral-300">
              {t("intro")}
            </p>
            <p className="mt-1 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
              {t("try")}
            </p>
            {STARTERS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => void send(t(k))}
                className={`rounded-lg border border-neutral-300 px-3 py-2 text-left text-sm hover:border-blue-700 hover:bg-blue-50 dark:border-neutral-600 dark:hover:border-blue-300 dark:hover:bg-neutral-800 ${FOCUS}`}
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
              className="max-w-[85%] self-end rounded-2xl rounded-br-sm bg-blue-700 px-3.5 py-2 text-sm whitespace-pre-line text-white"
            >
              <span className="sr-only">{t("you")}: </span>
              {m.content}
            </p>
          ) : (
            <div
              key={i}
              className="max-w-[92%] self-start rounded-2xl rounded-bl-sm bg-neutral-100 px-3.5 py-2.5 text-sm dark:bg-neutral-800"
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
            className="flex items-center gap-1 self-start rounded-2xl rounded-bl-sm bg-neutral-100 px-4 py-3 dark:bg-neutral-800"
          >
            <span className="sr-only">{t("thinking")}</span>
            {[0, 150, 300].map((d) => (
              <span
                key={d}
                aria-hidden
                style={{ animationDelay: `${d}ms` }}
                className="size-1.5 animate-bounce rounded-full bg-neutral-500 motion-reduce:animate-none dark:bg-neutral-400"
              />
            ))}
          </div>
        )}
        {state === "error" && (
          <p
            role="alert"
            className="text-sm font-medium text-red-800 dark:text-red-300"
          >
            {t("error")}
          </p>
        )}
        <div ref={end} />
      </div>

      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-2 border-t border-neutral-200 px-4 py-3 dark:border-neutral-700"
      >
        <label htmlFor="assistant-input" className="sr-only">
          {t("label")}
        </label>
        <div className="flex items-end gap-2">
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
            className={`min-w-0 min-h-11 flex-1 resize-none rounded-lg border border-neutral-400 bg-transparent px-3 py-2 text-sm dark:border-neutral-600 ${FOCUS}`}
          />
          <button
            type="submit"
            disabled={state === "loading" || !text.trim()}
            className={`min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 ${FOCUS}`}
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
        <div className="text-xs [&_p]:text-xs">{!docked && <Disclaimer />}</div>
      </form>
    </section>
  );
}
