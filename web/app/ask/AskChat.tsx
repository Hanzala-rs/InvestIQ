"use client";

import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { fmtDate } from "../market/ui";
import { LINK } from "../sectors/bands";

type Citation = {
  n: number;
  title: string;
  url: string | null;
  published: string | null;
};
type Out = { answer: string; citations: Citation[]; used_fallback: boolean };

const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300";
const muted = "text-sm text-neutral-700 dark:text-neutral-300";

// P4.5: answer text is plain text from the API (never HTML); each answer lists its sources.
export default function AskChat() {
  const t = useTranslations("Ask");
  const lang = useLocale() === "ur-roman" ? "ur-roman" : "en";
  const [question, setQuestion] = useState("");
  const [out, setOut] = useState<Out | "loading" | "error" | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setOut("loading");
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, lang }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setOut((await res.json()) as Out);
    } catch {
      setOut("error");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <label htmlFor="ask-q" className="font-semibold">
          {t("label")}
        </label>
        <textarea
          id="ask-q"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder={t("placeholder")}
          className={`rounded-md border border-neutral-400 bg-transparent p-3 dark:border-neutral-600 ${focus}`}
        />
        <button
          type="submit"
          disabled={out === "loading"}
          className={`self-start rounded-md bg-blue-700 px-5 py-2.5 font-medium text-white hover:bg-blue-800 disabled:opacity-60 ${focus}`}
        >
          {t("submit")}
        </button>
      </form>

      {out === "loading" && <p role="status">{t("loading")}</p>}
      {out === "error" && (
        <p role="alert" className="font-medium">
          {t("error")}
        </p>
      )}
      {out && typeof out === "object" && (
        <section
          aria-labelledby="ask-answer"
          className="flex flex-col gap-3 rounded-md border border-neutral-300 p-4 dark:border-neutral-700"
        >
          <h2 id="ask-answer" className="font-semibold">
            {t("answer")}
          </h2>
          <p>{out.answer}</p>
          {out.citations.length === 0 ? (
            <p className={muted}>{t("noSources")}</p>
          ) : (
            <>
              <h3 className="text-sm font-semibold">{t("sources")}</h3>
              <ol className="flex flex-col gap-1 text-sm">
                {out.citations.map((c) => (
                  <li key={c.n}>
                    [{c.n}]{" "}
                    {c.url ? (
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={LINK}
                      >
                        {c.title}
                      </a>
                    ) : (
                      c.title
                    )}
                    {c.published && (
                      <span className={muted}> · {fmtDate(c.published)}</span>
                    )}
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      )}
    </div>
  );
}
