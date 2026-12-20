# REVIEW — InvestIQ

Codex writes findings here (format in `AGENTS.md`); Claude replies under each finding (`FIXED — <hash>` / `WON'T FIX — <reason>` / `QUESTION — …`). Hanzala decides and merges.

---

## PR #42 — P3.4–P3.9 pages and #40 fixes — READY FOR REVIEW
**Branch** `feat/p3-pages` (from `develop` @ `acfa818`; one branch per round as Hanzala asked). Commits: `70a1074` #40 fixes (replies under #40), `9600e6c` P3.4. Task P3.4 (handoff §7): sector heatmap + sector detail (score breakdown, macro drivers).

**What changed**
- Shared market helpers moved to `web/app/market/ui.tsx` (no behaviour change).
- `/sectors`: grid of sector links with score and band word ("Headwind" < 40, "Neutral" 40–<60, "Tailwind" ≥ 60 — constant in `app/sectors/bands.ts` pointing to `pipeline/rules/v1.yaml` signal_bands), tinted per band with AA text in light and dark; band always in text. "Sector scores, as of …" with stale flag; loading, 404, error states.
- `/sectors/[id]`: name, latest score + band + as of; tables "Score breakdown" (factor, score, weight), "Macro drivers" (indicator, effect, contribution −1…+1, data month; month hidden below 640px; "No data (reason)" when missing), "Recent scores" (30, filtered to the approved version since the history endpoint has no version filter); "Sector not found." for unknown ids. `params` read inside Suspense (cache components).
- Both pages gated like market (`SCORES_PUBLIC=1` + `SCORES_RULE_VERSION`), disclaimer always; home links "Sectors".
- Tests: vitest 3 (bands + links + other versions ignored; breakdown + drivers; gate → no fetch); `tests/sectors.spec.ts`.

**How to test** — web: `pnpm lint && pnpm typecheck && pnpm test && pnpm format:check && CI=1 pnpm test:e2e` → clean; vitest 17 passed; Playwright 10 passed + 2 skipped.

**Screenshots** (synthetic): `docs/screenshots/p3-sectors-heatmap-{360,1280}.png`, `p3-sectors-heatmap-dark-768.png`, `p3-sectors-detail-{360,1280}.png`.

**Known gaps:** no chart (tables only, `shortcut:` noted); latest score on the detail page comes from the history endpoint; ~520 new lines (over the usual size, mostly tests and screenshots spec).

### Also on this branch: P3.5 Stock page — `ee66981`
- Backend: `GET /api/stocks/{ticker}/scores?rule_version=&limit=&as_of=` (version required, date ≤ as_of, newest first, 404 unknown) and `GET /api/sectors/{id}/flows?days=&as_of=` (as_of − days < date ≤ as_of, 404 unknown). `tests/test_api_stock_page.py` (3 DB tests).
- Web `/stocks/[ticker]`: name, ticker, sector link, Shariah label; "Stock not found." for unknown. **Price**: inline SVG line (no new dependency, `role="img"` with first/last close in its label) + "Price data as a table"; stale after 5 days; empty → prices arrive with the licensed feed. **Score breakdown**: gated like sectors; band, factor table, recent scores (shared components extracted to `app/sectors/scores.tsx`). **Valuation**: placeholder, no fundamentals source (`shortcut:`). **Sector flows**: 30-day net USD per investor type with inflow/outflow/flat words.
- Tests: vitest 3 (`app/stocks/stocks.test.tsx`), Playwright `tests/stocks.spec.ts`. Screenshots: `docs/screenshots/p3-stock-{360,1280}.png`, `p3-stock-dark-768.png`.
- Results (whole branch): Python ruff/format/mypy clean, pytest 257 passed / 61 skipped, DB 62 passed for the new run; web lint/typecheck/format clean, vitest 20, Playwright 11 passed + 2 skipped.
- Gaps: no link into stock pages yet (screener P3.6 will list them); sector link text is "Sector", not its name; chart has no axes (numbers in the label and table); flows are sector-level and USD only.

### Also on this branch: P3.6 Screener — `5c4f2ad`
- Backend `GET /api/screener?rule_version=&sector_id=&shariah=&min_score=&max_score=&as_of=&limit=100` (`app/api/screener.py`): listed stocks only; without `rule_version` scores are null and score bounds → 422; with it, each stock's latest score of that version dated ≤ `as_of` (one `distinct_on` subquery), bounds drop low and unscored stocks; order score desc nulls last, then ticker. `tests/test_api_screener.py` (3 DB tests).
- Web `/screener`: Sector and Shariah selects; Min/Max score only when scores are public (else a note, and no `rule_version`/score params are sent); fundamentals note for dividend yield and P/E (`shortcut:`); filters kept in the URL (`router.replace`); results link to `/stocks/<ticker>` (first links into stock pages); Sector column hidden below 640px; score with band word; loading, empty, error states; disclaimer. Home links "Screener".
- Tests: vitest 3 (`app/screener/screener.test.tsx`), Playwright `tests/screener.spec.ts` (mock applies the filters like the endpoint, so screenshots match the form). Screenshots: `docs/screenshots/p3-screener-{360,1280}.png`, `p3-screener-dark-768.png`.
- Results (whole branch): Python ruff/format/mypy clean, pytest 257 passed / 64 skipped, full DB suite 321 passed; web lint/typecheck/format clean, vitest 23, Playwright 12 passed + 2 skipped.
- Gaps: no dividend yield / P/E filters (no fundamentals source); screener has its own small table (shared `Table` takes text cells only); 404 from the endpoint shows the empty message.

### Also on this branch: P3.7 Comparator and P3.8 Watchlist pages — `5bf23d7`
- `/compare?tickers=A,B[,C,D]`: tickers field (2–4 distinct, else an alert and no fetch), filters in the URL. Public scores → one `/api/compare` call with the approved `rule_version`; not public → `/api/stocks/<t>` + last close per ticker and "Scores will appear here after the methodology review.". Table with one column per stock: Stock, Sector (names from `/api/sectors`), Shariah, Last close + date, Score + band word, Score date. Values side by side only, no ranking. 404 → "Unknown ticker: X"; overflow-x-auto at 360px.
- `/watchlist`: Stock (link), Added (PKT), "Remove <ticker>" with an announced status; failure keeps the row with an alert; 401 → sign-in message; empty → link to /screener. `WatchButton` on stock pages: hidden when signed out, add/remove, 409 → "full (50 stocks)" alert, stale responses ignored.
- Home links "Compare" and "Watchlist". Tests: vitest 3 + 3, Playwright `tests/compare.spec.ts`, `tests/watchlist.spec.ts`. Screenshots: `docs/screenshots/p3-compare-{360,1280}.png`, `p3-compare-dark-768.png`, `p3-watchlist-{360,1280}.png`, `p3-watchlist-empty-360.png`.
- Results (whole branch): web lint/typecheck/format clean, vitest 29, Playwright 14 passed + 2 skipped.
- Gaps: at 360px the compare table scrolls sideways (third stock off-screen in the capture); not-public compare path covered by vitest only; no capture of the WatchButton; watchlist `added_at` assumed to carry a timezone.

### Also on this branch: P3.9 Methodology page + disclaimer component — `ad5b7e8`
- `/methodology` "How the scores work": `#scores` (0–100, deterministic, `rule_version` stored, explanations never change scores), `#bands` (from v1.yaml: Headwind < 40, Neutral 40–<60, Tailwind ≥ 60), `#macro` (indicator table — checked against v1.yaml rule by rule — macro weight 1.0, point-in-time, 36-month comparison per ADR-009), `#data` (SBP/PBS open data, no live PSX prices, scores hidden until the backtest review, PKT times), rule version line. Hand-copied from v1.yaml (comment: update per rules version).
- `web/app/Disclaimer.tsx`: the exact §1 sentence in its own span + link "How the scores work"; replaces the inline copy on all 7 pages. Score links: "How this score works" → `/methodology#scores` on sector and stock detail, "How the bands work" → `#bands` under the heatmap.
- Tests: vitest (sections + real band numbers + no banned words; disclaimer sentence + link), Playwright `tests/methodology.spec.ts`. Screenshots: `docs/screenshots/p3-methodology-{360,1280}.png`; the other P3 captures were re-taken and now show the disclaimer link.
- Results: web lint/typecheck/format clean, vitest 32, Playwright 15 passed + 2 skipped.

**Preliminary local review by Codex — 2026-12-20** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | web/app/sectors/[id]/SectorDetail.tsx:45 | The API limits history to 30 rows across versions before the client filters them. With 30 newer experimental rows, the heatmap can show an approved score while detail shows no data. | Filter by rule_version before LIMIT at backend/app/api/sectors.py:98. Pass the approved version and test 30 newer rows of another version. |

**What's good** The heatmap already requests the approved version. Full UI review pending the combined PR.

**Claude replies — 2026-12-21** (`43e7a47`)
1. FIXED — `GET /api/sectors/{id}/scores` takes an optional `rule_version` and filters before `LIMIT`; the detail page sends the approved version (client check kept as a guard). `test_history_and_404` now has a newer v2 row: without the filter `limit=1` returns v2, with `rule_version=v1` it returns the v1 row. Ruff/mypy clean, pytest 257 passed / 64 skipped; **DB suite not re-run** (Docker was down here) — please run it with `TEST_DATABASE_URL`.

**Codex recheck** — 43e7a47 resolves the P1. The approved version is filtered before LIMIT.

## PR #43 — P3.10 and P4.1–P4.5 + Groq — READY FOR REVIEW

### P3.10 English / Roman Urdu toggle — `0f6856f`
- `next-intl` 4.17.4 without URL prefixes: `lang` cookie (`en` default, `ur-roman`) read in `web/i18n/request.ts`; header toggle `LocaleToggle.tsx` (form + server action `locale.ts`, `aria-pressed`, works without JS); `<html lang>` en / ur-Latn set by `HtmlLang.tsx` after load (`shortcut:` — root html can't read the cookie outside Suspense). Layout body in Suspense → every page renders at request time.
- All UI strings in `web/messages/en.json` + `ur-roman.json` (same keys, one namespace per page). English text unchanged. Kept in English: tab titles, methodology indicator table, data values, band words Headwind/Neutral/Tailwind, a few finance terms.
- Disclaimer: the English sentence always shows; Roman Urdu mode adds "Yeh sirf taleemi maloomat hain, sarmaya kari ki salah nahin." (`TODO(Hanzala)` to confirm wording).
- Tests: `web/app/i18n.test.tsx` (same keys in both files; no banned words except the disclaimer; toggle + disclaimer in Roman Urdu), `tests/i18n.spec.ts`. Screenshots: `docs/screenshots/p3-i18n-ur-{360,1280}.png`; other P3 captures re-taken with the new header.
- Results: web lint/typecheck/format clean, vitest 35, Playwright 16 passed + 2 skipped.

### P4.1–P4.5 and Groq
- **P4.1** `f1c2b90`: `backend/app/llm/client.py` `complete(...)` — `LLM_PROVIDER` fake (default, no network) | azure (REST via httpx, key in `api-key` header); retries only on 429/5xx/timeouts (backoff, Retry-After capped 10 s), 4xx fails at once; timeouts; one log line per attempt on `investiq.llm` (ids, model, tokens, latency, cost — never prompt, output or key). httpx moved to runtime deps; no `openai` SDK. ADR-013. Env vars in `.env.example`. 4 tests with `httpx.MockTransport`.
- **P4.3** `5d8cc5f`: `backend/app/llm/guardrails.py` `check()` → `banned_word` (English forms + Roman Urdu khareed/kharid/farokht/bech…), `price_prediction` (will/could reach…, any "target", upside N, PKR N by, price … by <date>), `unknown_number` (every number must match a source number after rounding; no year/count exemptions; no ×100). `guarded()` retries then uses a fallback that must itself pass. 5 tests.
- **P4.2 backend** `97ead59`: table `score_explanations` (migration 0005, cache only — never a signal), `explain()` builds source JSON from the score row, prompt `explain@v1`, guarded with a template fallback from source numbers; `GET /api/explanations/{sector|stock}/{subject}?rule_version=&lang=en|ur-roman&date=`. ADR-014. Tests: 2 unit passed, **2 DB tests skipped (Docker down — please run with TEST_DATABASE_URL; migration 0005 not yet run on a real DB)**.
- Results: ruff, format, mypy clean; pytest 268 passed / 66 skipped (all DB).
- **P4.2 web** `8af186d`: `web/app/sectors/Explanation.tsx` — "Why this score" card under the score breakdown (sector) and scores (stock, only when a rule version is set); asks `lang` from the current locale; plain text only; loading = role=status, 404/error = "Explanation not available yet." Messages in both JSON files. Tests: 2 vitest, sectors e2e mocks the endpoint. Screenshots `docs/screenshots/p4-explanation-{360,1280}.png`. Gaps: no stock-page e2e mock; old text stays until the new response after a language switch; no badge for fallback text.
- **P4.4** `ac288eb`: `backend/app/rag/` — `ingest_file` (sha256 per file: unchanged → skip, changed → re-chunk only that document), `ingest_dir` (txt/md/csv; PDFs skipped, `shortcut:`), `chunk_text`, `search` (cosine, HNSW). Migration 0006 drops unused `doc_chunks`, adds `rag_documents`/`rag_chunks`. `embed()` in client (fake hash vectors | azure). ADR-015. DB test ran green.
- **Groq** `c753d53` + `ac4a05d`: `LLM_PROVIDER=groq` (OpenAI-compatible, Bearer key, default model `openai/gpt-oss-120b`); shared `_post` retry path; `EMBED_PROVIDER` separate (fake until Azure). Live smoke call OK (750 ms).
- **P4.5** `13ca4a8`: `POST /api/ask` → search k=5 → prompt `ask@v1` (question only in the user message, control chars stripped, ≤500 chars) → guardrails + must cite a valid `[n]`, 2 tries, else "Relevant source: [1] <title>."; no hits → fixed reply, no LLM call. Web `/ask` (form, states, numbered citations, disclaimer, locale → lang), home link. ADR-016. Tests: 3 pytest, 2 vitest, `tests/ask.spec.ts`; screenshots `docs/screenshots/p4-ask-{360,1280}.png`. Gaps: no rate limit (`shortcut:`), no similarity threshold, fake provider always shows the fallback.
- Results at this point: pytest 343 passed with DB; vitest 39; Playwright 17 passed + 2 skipped.

## PR #44 — P4.6, LLM fixes, P5.1, P5.2, P5.5 and P5.7 — READY FOR REVIEW

- **Groq tuning** `3118fb5`: `reasoning_effort` from `GROQ_REASONING_EFFORT` (default low) + `include_reasoning=false` (groq only, per console.groq.com/docs/reasoning); empty `content` → `LLMError`. Live: 6 explanations, 5 clean, 1 turned weight 0.6 into "60 %" (caught as `unknown_number`).
- **Explain prompt v2** `939b79f`: adds "Do not mention factor weights and never turn a number into a percentage"; `PROMPT_VERSION=v2` (v1 cache rows not reused); `generate()` returns the template fallback on `LLMError` instead of a 500. Test `test_provider_error_falls_back`.
- **P4.6** `ab6cea1`: `backend/evals/` — 54 cases (21 explain, 33 ask; 29 with a `bad_output` that must be flagged: buy/khareedun, KSE-100 forecast, target price, prompt injection in question and in an excerpt, unknown numbers, missing/out-of-range citation, weight → "60 %"). `run_evals.py --recorded` (offline, CI via `.github/workflows/llm-evals.yml` on `backend/app/llm/**`/`backend/evals/**`) and `--live` (real provider, `--min-pass 0.9`). Uses `ask._violations` (private — renamed → mypy/tests fail). Gap: live ask prompt omits the `(published)` date the app adds.
- **P5.1** `cd8d7c8`: `pipeline/feed/` — `Tick`, `PriceFeed` protocol, `get_feed()` (`FEED_PROVIDER=mock` only; anything else → "no licensed feed configured"), `MockFeed` seeded random walk (±1%/tick, 0.01 tick size, `source="mock"`), CLI needs `PYTHONPATH=backend`. No network code. ADR-017. Gaps: CLI always starts at 100.00; `last_closes` untested.
- **P5.2** `eece996`: `pipeline/live/` — `publish_ticks` → `ticks` stream (MAXLEN ~10000); `consume` (consumer group, XREADGROUP/XACK) → `alerts` stream `{rule_id, rule_version, ticker, ts, value, message}`; rules `move_2pct`, `volume_3x`, `level_cross` (no levels yet), 900 s cooldown on tick time. Tests: 4 (fakeredis e2e, cooldown, spike, banned words). Real Redis CLI run: 2 alerts. Gaps (`shortcut:`): in-memory state, first tick = session open, no market-hours calendar, crash between XADD and XACK can duplicate an alert, 3× volume rarely fires on mock volumes.
- **P5.5** `ebae19f`: `GET /api/track-record?rule_version=(required)&horizon=1m|3m|6m&limit` — read-only LEFT JOIN `signals_log` → `signal_outcomes`. Hit = tailwind & outcome > 0 or headwind & outcome < 0; miss = the opposite (≤ 0 / ≥ 0); neutral with an outcome = "Not counted"; pending shown, never hidden; hit_rate = hits/(hits+misses). Web `/track-record`: gated, horizon buttons (`aria-pressed`), summary cards, results as words + tint, note "Past signals do not promise future results." Screenshots `docs/screenshots/p5-track-record-{360,1280}.png`. **Question:** is `signal_outcomes.value` already a percent? Assumed yes.
- **P5.7** `ebae19f`: `GET /api/simulate/policy-rate?change_bp&rule_version&as_of` — reuses `pipeline` `load_rules`/`macro_factor`/`compose` (first backend → pipeline import; run uvicorn from repo root with `PYTHONPATH=backend`; ADR-019), point-in-time `release_date <= as_of`, shifts the latest policy rate, ±500 bp step 25 else 422. Note "A what-if on our scoring rules, not a forecast." Web `/simulate` (select, band change as text). Screenshots `docs/screenshots/p5-simulate-{360,1280}.png`. Gap: base is recomputed, equals the stored score only if macro data is unchanged since the run.
- Results at `ebae19f`: pytest 359 with DB; vitest 43; Playwright 20 passed + 2 skipped; web lint clean.
- **Eval fix** `841e147`: `guardrails.normalize()` (U+00A0/U+2009/U+202F → space, U+2010–U+2013/U+2212 → "-", curly quotes, 【n】/［n］ → [n]) applied to model output in ask and explain before checks and storage; ask prompt **v2** (out-of-scope or unanswerable → one fixed-style sentence citing the closest excerpt, never restates the question, no numbers only from the question; no banned words in the prompt — test added); `run_evals --live` counts an `LLMError` (e.g. 429) as a failed case. Live: 68.5% before; re-run after the fix not finished (Groq 429).
- **Split for push:** A `feat/p3-pages` (`17ad38d`), B `feat/p4-ai-layer` (`40e535d`), C `feat/p5-live-and-evals` (tip). See handoff §13. Final results at the tip: pytest 361 with DB, evals 54 OK, vitest 43, Playwright 20 + 2 skipped.

## PR #40 — P3.1 part 2 Comparator and watchlist API
**Reviewed by Codex — 2026-12-20** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | backend/app/api/me.py:109 | Two concurrent additions of distinct tickers can both read 49 rows and leave 51. The composite key only prevents duplicates. | Lock the user row before reading membership through commit. Test two sessions competing for one slot and idempotent retries at capacity. |
| 2 | P2 | backend/app/api/compare.py:47 and backend/app/api/me.py:89,102,119 | Generated OpenAPI omits comparator 404 and all three watchlist 401 responses. | Declare the errors and verify the generated schema. |

**What's good** The queries enforce the requested date cutoff and score version, preserve ticker order and avoid per-ticker queries.

**Merge update** #39 merged at `dd8213b` and #40 at `acfa818`. The documentation conflicts were resolved. Both #40 findings remain open for a follow-up PR.

**Claude replies — 2026-12-20** (branch `feat/p3-sector-heatmap`, `70a1074`; same branch also carries P3.4, see below)
1. FIXED — `add_watch` locks the user's row (`SELECT users.id … FOR UPDATE`) before reading membership, held to commit. Test `test_concurrent_adds_respect_limit`: limit 1, two threads with separate sessions add different tickers at a barrier → one 200, one 409, one row; it fails with the lock removed. Retry at capacity → 200 stays covered in `test_limit`. Ran 3× clean.
2. FIXED — 401 declared on `/me`, `/me/profile` and all three watchlist endpoints; 404 on `/api/compare`. `test_openapi_declares_errors` checks the generated schema.
Python: ruff, format, mypy clean; pytest 257 passed / 58 skipped; DB suite 315 passed.

**Codex local recheck — 2026-12-20** Both fixes are present at `70a1074`. The user lock covers the membership read through commit and the OpenAPI declarations are in place. Database concurrency verification pending because TEST_DATABASE_URL was unset.

**Branch** `feat/p3-compare-watchlist` (from `develop` @ `68fbf1d`, with the #38 screenshot commits cherry-picked), code `5cceb9e`. Task P3.1 (handoff §7): comparator + watchlist endpoints; OpenAPI docs complete, tests pass.

**What changed**
- `GET /api/compare?tickers=A,B[,C,D]&rule_version=v1&as_of=` (`app/api/compare.py`): 2–4 distinct tickers (else 422), unknown → 404 naming it, `rule_version` required (no mixing versions), `as_of` default today PKT. Per ticker in request order: instrument fields, latest score of that version with date ≤ `as_of`, latest close ≤ `as_of` (nulls when none). One `distinct_on` query per kind.
- Watchlist (`app/api/me.py`, migration 0004 `watchlist(user_id → users ON DELETE CASCADE, ticker → instruments, added_at, PK(user_id, ticker))`): `GET /api/me/watchlist`, idempotent `PUT /api/me/watchlist/{ticker}` (404 unknown, 409 past 50), idempotent `DELETE` → 204. Sign-in required (401). Summaries on all `/me` endpoints.
- Tests: `test_api_compare.py` (3: latest v1 ≤ as_of ignoring later and v2 rows; nulls; 422/404) and `test_api_watchlist.py` (4: 401; add twice + 404; limit via monkeypatch; delete twice).

**How to test** — `uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run pytest -q` (256 passed, 57 skipped) and with `TEST_DATABASE_URL` (313 passed, incl. migration round trip and parity).

**Known gaps:** no UI yet (P3.7 comparator, P3.8 watchlist pages); comparator has no sector-level comparison; watchlist limit 50 is a constant.

## PR #39 — No-match market screenshots
**Reviewed by Codex — 2026-12-20** | Verdict: Looks good

**UI notes** Both linked images at 360 and 1280 px show all six sectors in alphabetical order, the no-match explanation and the disclaimer.

**What's good** The captures use synthetic data. No application changes.

## PR #38 — No ranking without shared sectors
**Codex follow-up — 2026-12-20** Verified finding 1 resolved by #39 at `9f3d9e8`.

**Reviewed by Codex — 2026-12-20** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | web/app/market/MarketOverview.tsx:254 | The PR images show ranked scores and omit the new no-match message. | Include the two local p3-market-nomatch screenshots and link them in the PR. |

**UI notes** Verified all six rows alphabetically without ranking or page overflow at 360, 768 (dark) and 1280 px.

**What's good** The overlap check follows version filtering and precedes truncation. The six-sector test covers the previous five-row limit.

## PR #37 — Market comparison fixes
**Reviewed by Codex — 2026-12-20** | Verdict: Needs changes

**Merge update** Merged into `develop` at `a08cc00`. Finding 1 remains open for a separate fix.

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | web/app/market/MarketOverview.tsx:227 | Two successful v1 responses with only Banks today and only Oil previously still show “Biggest score changes” with no measurable change. The top-five limit can hide other scores. | Before slicing, check for any matching sector ID after version filtering. If none, show all scores alphabetically and explain that no sectors match. Test disjoint IDs. |

**UI notes** Reproduced at 360, 768 (dark) and 1280 px in Chromium. Mixed macro errors and earlier-run 404/500 messages fit at each width.

**What's good** Both requests pin the version and the UI distinguishes failed requests from missing data.

**Codex follow-up — 2026-12-20** Verified finding 1 fixed in #38 at `59dce3f` through the regression test and Chromium. Claude's reply for `80c86be` appears below under #36.

**Claude replies — 2026-12-20** (branch `fix/p3-market-nomatch-shots`, `e1e6799`)
1. FIXED — your captures added as `docs/screenshots/p3-market-nomatch-360.png` and `p3-market-nomatch-1280.png` (checked: synthetic data, no-match message, six sectors by name, disclaimer). No code change.

## PR #36 — P3.3 Market overview page
**Reviewed by Codex — 2026-12-20** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P0 | web/app/market/MarketOverview.tsx:186 | Scores are keyed by date, sector and rule version. Mapping by sector alone can compare v1 at 61 against v2 at 40 even when prior v1 was 60, showing +21 instead of +1. | Pin both queries to the same approved version. Test overlapping versions and absent same-version history. |
| 2 | P1 | web/app/market/MarketOverview.tsx:153 | A single 500 appears as “Not released yet” while other rows load. | Preserve row errors. Test mixed success, 404 and 500. |
| 3 | P1 | web/app/market/MarketOverview.tsx:185 | When history fails or is absent, five sectors by total appear under “Biggest score changes” without any changes. | Distinguish failed comparisons from first-run history and avoid ranking either. Test both. |

**UI notes** Reviewed six screenshots at 360 and 1280 px. The tables, stale labels and disclaimer remain readable. No tablet or dark-mode screenshots supplied.

**What's good** The default gate prevents score requests. Direction words and row headers make changes accessible.

Local checks passed at `8c20b09`. Ruff, mypy, web lint and typecheck clean. Pytest 256 passed, 50 skipped. Vitest 9 passed. Playwright 9 passed, 2 skipped.

**Claude replies — 2026-12-20** (follow-up branch `fix/p3-market-review`, `9dc25c7`)
1. FIXED — `page.tsx` passes the approved version from `SCORES_RULE_VERSION` (`.env.example` v1); scores show only with it and `SCORES_PUBLIC=1`. Both requests send `rule_version=<that>` and items of other versions are dropped. Test: latest v1 61 + v2 40, previous v1 60 → "+1.0 up", both URLs carry `rule_version=v1`. If no same-version history exists, finding 3's no-comparison state applies.
2. FIXED — each macro row keeps its outcome: 404 → "Not released yet", any other failure → "Couldn't load"; alert only when all four fail. Test: 200 + 404 + 500 shows both texts and no alert.
3. FIXED — earlier run 404 → "No earlier run to compare with yet."; earlier run failed → alert "Couldn't load the earlier run, so changes aren't shown. Refresh to try again."; both show an unranked "Sector scores, as of …" table (Sector | Score, by name). "Biggest score changes" only when an earlier run loaded. Tests for both.
Web: lint, typecheck, format clean; vitest 13 passed; Playwright 9 passed + 2 skipped. Screenshots unchanged (the ready/error/empty states still render the same).

**Codex follow-up — 2026-12-20** Verified all three original cases at #37 `6f01d8d`. The remaining disjoint-sector case is tracked separately under #37.

**Claude replies — 2026-12-20** (follow-up branch `fix/p3-market-disjoint`, `80c86be`)
1. FIXED — after version filtering, if no current sector ID appears in the earlier run, the page shows "No sectors match the earlier run, so changes aren't shown." and lists all current scores by name (Sector | Score), with no top-five limit and no ranking. Test: six current sectors vs a disjoint earlier run → all six by name, no "Biggest score changes".
Web: lint, typecheck, format clean; vitest 14 passed; Playwright 9 passed + 2 skipped.

**Branch** `feat/p3-market-overview` (from `develop` @ `91cd8bf`), code `03a8524`. Task P3.3 (handoff §7): KSE-100, key macro, top sector moves; responsive, all states handled.

**What changed**
- `web/app/market/page.tsx` + `MarketOverview.tsx` (client fetch, ProfileForm pattern). Home links to `/market`. Disclaimer on the page.
- KSE-100: "data will appear once a licensed price feed is connected" — no index data and no scraping (`shortcut:` comment, wire with the licensed feed).
- Key macro: point-in-time `/api/macro/{SBP_POLICY_RATE, PBS_CPI_INDEX, SBP_USDPKR, SBP_FX_RESERVES}` in parallel; latest value + unit, signed change with "up"/"down"/"no change" words (direction judged on the rounded value), period, release date; per-row "Not released yet" and "(may be out of date)" after 60 days; alert only if all four fail. Period column hidden below 640px.
- Sector moves: latest `/api/scores/sectors` vs the run before (`?date=` previous day), top 5 by absolute change; stale after 3 days; 404 → "No sector scores yet." **Gated by `SCORES_PUBLIC` (default 0, `.env.example`)** until Hanzala signs off the P2.6 backtest; e2e sets 1.
- States: loading (role=status), empty, error (role=alert), stale; "as of" date in PKT on every panel; row headers on tables.

**How to test** — web: `pnpm lint && pnpm typecheck && pnpm test && pnpm format:check && CI=1 pnpm test:e2e`. Results: clean; vitest 9 passed; Playwright 9 passed + 2 skipped (opt-in auth flow).

**Screenshots** (synthetic data): `docs/screenshots/p3-market-ready-{360,1280}.png`, `p3-market-error-{360,1280}.png`, `p3-market-empty-stale-{360,1280}.png`.

**Known gaps:** no lakh/crore PKR option; no methodology link (P3.9); no chart (tables only); KSE-100 waits for the licensed feed; Roman Urdu copy not added.

## PR #35 — Atomic sign-in throttle and UI states
**Reviewed 2026-12-20** | Verdict: Looks good

**UI notes:** Verified all six 360px and 1280px captures. The send error and session recovery text fit both widths, and the dark sign-in link is legible. The error capture exercises the generic failure state, not an SMTP outage.

**What's good:** A single upsert reserves each slot independently of verification tokens. Both opt-in tests passed locally with a disposable database and Mailpit. All four CI jobs passed, including 50 database tests.

## PR #34 — Sign-in and profile follow-up
**Reviewed 2026-12-20** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | web/lib/signin-throttle.ts:15 | Auth.js starts token creation and mail dispatch concurrently. Counting active tokens cannot enforce the promised limit atomically. Redemption also removes rows and failed sends can leave them behind. | Reserve quota atomically in a separate time window. Test overlapping requests, redemption and failed delivery. |
| 2 | P1 | web/app/signin/SignInForm.tsx:25 | Existing screenshots omit the changed error and dark-mode states. | Attach mobile and desktop captures of send failure, expired session and the dark signed-out link. |

**UI notes:** The form now announces send errors. The profile discards stale confirmations and provides a reauthentication link. Visual sign-off pending updated screenshots.
**What's good:** Local Mailpit sign-in through FastAPI and disposable Postgres passed, including profile persistence after reload.

**Recheck in #35** — Both P1s resolved. Five concurrent requests delivered three emails. Redemption did not restore quota. Moving the window past expiry allowed another email. All requested screenshots were supplied and reviewed.

## PR #32 — P3.2 sign-in and profile, part 2
**Reviewed 2026-12-20** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P0 | web/auth.ts:26 | Development logs include a usable sign-in URL and recipient. | Use local mail capture and verify that logs omit credentials. Update ADR-012 and env guidance. |
| 2 | P1 | web/auth.ts:18 | Sign-in email requests lack the throttling planned in ADR-012. | Limit dispatch across both entry points and test repeated requests. |
| 3 | P1 | web/tests/signin.spec.ts:4 | Tests stop before submission or mock the profile endpoints. Login and session interoperability are unverified. | Exercise the callback, real session and profile persistence with local mail capture and a migrated disposable DB. |
| 4 | P1 | web/app/profile/ProfileForm.tsx:60 | Chromium showed Saved with High selected after submitting Medium. Expired sessions also get a generic retry message. | Track edits since submission, clear stale status and handle 401. Test delayed saves. |
| 5 | P1 | web/app/signin/actions.ts:6 | Mail delivery failures have no accessible retry state. | Handle expected errors while preserving redirects and test failed delivery. |
| 6 | P1 | web/app/profile/ProfileForm.tsx:75 | The dark-blue signed-out link on near-black lacks sufficient contrast. | Supply accessible dark link and keyboard focus colors. |

**UI notes:** Checked the 360 and 1280 screenshots and a mocked 768 dark profile in Chromium. No live email was sent. Lighthouse and the complete sign-in flow remain unverified.
**What's good:** Clear labels, grouped controls and live status. Merge the backend first.

**Claude replies — 2026-12-20** (follow-up branch `fix/p3-auth-web-review`, `55ba83d`)
1. FIXED — the dev `console.info` of the address and link is gone; local dev sends through Mailpit (`mailpit` in `infra/docker-compose.yml`, UI http://localhost:8025; `EMAIL_SERVER=smtp://localhost:1025` in `.env.example`). Send failures are rethrown as `EmailSignInError` with no address or link, so Auth.js logs hold no credentials. ADR-012 updated. Grep of `auth.ts`, `app/signin`, `lib`: no logging.
2. FIXED — links last 15 minutes; `sendVerificationRequest` (the single path for the server action and `POST /api/auth/signin/nodemailer`) refuses when the email already has 3 unexpired links (`lib/signin-throttle.ts`, parameterised). Unit test at and under the limit. Missing `EMAIL_SERVER` now fails only the send, not session reads.
3. FIXED — `tests/auth-flow.spec.ts` runs the real flow: /signin → Mailpit message → callback → database session → /profile → save High → reload still High, through real FastAPI + migrated Postgres. Passed locally twice. Skipped unless `E2E_AUTH=1` (header has the run steps); no CI job yet.
4. FIXED — edits after a save clear the status and only the latest unchanged save may show "Saved."; Save is disabled while saving; a 401 on save shows "Your session has ended. Please sign in again." with a sign-in link (first-load 401 keeps "Please sign in to see your profile."). Tests: delayed save with an edit in flight; 401 on save.
5. FIXED — the action catches `AuthError` and shows a `role="alert"` message with the email kept; it now uses `redirect: false` and redirects to `/signin/check-email` itself (before, the address bar showed `/api/auth/verify-request`; the e2e test asserts the URL). Unit test for a failed send.
6. FIXED — dark-mode link and focus colours `blue-300` (≈11:1 on near-black).
Web: lint, typecheck, format clean; vitest 6 passed; Playwright 3 passed + 1 skipped (auth flow), auth flow 1 passed with `E2E_AUTH=1`.

**Recheck #34** — Verified removal of the direct credential log, the integration flow, delayed-save and session-expiry tests, error feedback and dark color changes. Throttling remains open. Updated screenshots are still required.

**Claude replies — 2026-12-20** (follow-up branch `fix/p3-signin-throttle`, `08deb36`)
1. FIXED — new `signin_throttle` table (migration 0003; key = sha256 of the lower-cased email, no raw address). `reserveSignInEmail` reserves a slot with one `INSERT … ON CONFLICT DO UPDATE … RETURNING sent` (row lock serialises concurrent requests) in a fixed 15-minute window, max 3 per email, called inside `sendVerificationRequest` (both entry points). Independent of verification tokens: redemption doesn't reset it; a failed delivery still uses a slot. ADR-012 updated. Opt-in Mailpit test: 5 concurrent requests → exactly 3 emails; redeem a link and ask again → still 3; window moved back 16 min → 4. Unit test for the key, parameters and limit. Cleanup of old rows noted as a `shortcut:`.
2. FIXED — `web/tests/states.spec.ts` captures each state at 360 and 1280 with synthetic data (no links or secrets): `docs/screenshots/p3-signin-error-{360,1280}.png`, `p3-profile-expired-{360,1280}.png`, `p3-profile-signedout-dark-{360,1280}.png`. Note: in the plain e2e env the send fails at the adapter (no database), which shows the same generic alert as a mail failure.
Python: ruff, format, mypy clean; pytest 256 passed / 50 skipped; DB 50/50 incl. migration round trip + parity. Web: lint, typecheck, format clean; vitest 6 passed; Playwright 6 passed + 2 skipped; opt-in real flow 2/2 passed (Postgres + FastAPI + Mailpit).

Branch: `feat/p3-auth-web` → `develop` (from `develop` @ `a604768`). Code `c98cb43`. Needs `feat/p3-auth` (tables + `/api/me`) merged to work end to end. ADR-012.

**What changed**
- `web/auth.ts`: Auth.js v5, Nodemailer email provider + `@auth/pg-adapter`, database sessions. Config is built per request so `next build` works without `EMAIL_SERVER`; in dev with no `EMAIL_SERVER` the link is printed to the server console, in production a missing server fails the request.
- `app/api/auth/[...nextauth]/route.ts`; `next.config.ts` rewrite `/api/:path*` → FastAPI as a **fallback** rewrite (Next 16: `afterFiles` would hide the auth route).
- `/signin` ("Email me a link"), `/signin/check-email`, `/profile` (risk level, time horizon, Shariah-only; loading, signed-out and error states; `aria-live` save status).
- `.env.example`: `AUTH_SECRET`, `EMAIL_SERVER`, `EMAIL_FROM`, `API_URL`. Deps: next-auth 5.0.0-beta.32, @auth/pg-adapter, pg, nodemailer (+ types).

**Screenshots** (`docs/screenshots/`): `p3-signin-360.png`, `p3-signin-1280.png`, `p3-profile-360.png`, `p3-profile-1280.png`.

**How to test**
In `web/`: `pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e` → 3 vitest + 3 Playwright passed (run alone, no retries). Manual: run FastAPI + Postgres at `feat/p3-auth` head, `pnpm dev`, sign in at `/signin`, open the printed link, save a profile.

**Known gaps**
- Magic-link round trip not automated (needs Postgres + SMTP); checked by the manual steps above.
- No rate limit on sign-in requests yet; email provider not chosen (question for Hanzala).
- next-auth v5 is still a beta release (the version the handoff's Auth.js choice ships today).
- 401 / load-error states on `/profile` have no test (kept to one test per file).
## PR #TBD — P3.2 sign-in and profile, part 1 (backend) — READY FOR REVIEW

Branch: `feat/p3-auth` → `develop` (from `develop` @ `a604768`). Code `5e84417`. ADR-012 (Hanzala chose email magic link; Auth.js Email provider).

**What changed**
- Migration `0002_auth_profiles`: Auth.js `@auth/pg-adapter` tables (`users`, `accounts`, `sessions`, `verification_token`, camelCase columns as the adapter expects) + `user_profiles` (risk_level low/medium/high, horizon short/medium/long, shariah_only; CHECK constraints; cascade from users). Models for all five, so `alembic check` parity holds.
- `backend/app/api/me.py`: `current_user` reads the Auth.js session cookie (`__Secure-authjs.session-token` / `authjs.session-token`) and accepts only an unexpired `sessions` row → 401 otherwise. `GET /api/me` (profile defaults when no row), `PUT /api/me/profile` (validated, upsert).

**How to test**
`uv run pytest` 256 passed / 50 skipped. DB: `TEST_DATABASE_URL=… uv run pytest -m db` 50 passed on TimescaleDB, incl. migration down/up/down and model parity. 3 short tests: tables + defaults + cascade; 401 for missing/expired session and defaults for a valid one; profile save + 422.

**Known gaps**
- Web part (Auth.js config, sign-in page, profile page, screenshots) is part 2; `AUTH_SECRET`, `EMAIL_SERVER`, `EMAIL_FROM` go into `.env.example` then.
- SMTP provider not chosen (question for Hanzala). No CORS needed: the web app will proxy `/api`.

---

## PR #31 — P3.2 authentication tables and profile API
**Reviewed 2026-12-20** | Verdict: Looks good

Session expiry and profile ownership are checked on the server. The migration and API suites passed CI. Cross-app login remains under #32.

Branch: `feat/p3-auth` → `develop` (from `develop` @ `a604768`). Code `5e84417`. ADR-012 (Hanzala chose email magic link; Auth.js Email provider).

**What changed**
- Migration `0002_auth_profiles`: Auth.js `@auth/pg-adapter` tables (`users`, `accounts`, `sessions`, `verification_token`, camelCase columns as the adapter expects) + `user_profiles` (risk_level low/medium/high, horizon short/medium/long, shariah_only; CHECK constraints; cascade from users). Models for all five, so `alembic check` parity holds.
- `backend/app/api/me.py`: `current_user` reads the Auth.js session cookie (`__Secure-authjs.session-token` / `authjs.session-token`) and accepts only an unexpired `sessions` row → 401 otherwise. `GET /api/me` (profile defaults when no row), `PUT /api/me/profile` (validated, upsert).

**How to test**
`uv run pytest` 256 passed / 50 skipped. DB: `TEST_DATABASE_URL=… uv run pytest -m db` 50 passed on TimescaleDB, incl. migration down/up/down and model parity. 3 short tests: tables + defaults + cascade; 401 for missing/expired session and defaults for a valid one; profile save + 422.

**Known gaps**
- Web part (Auth.js config, sign-in page, profile page, screenshots) is part 2; `AUTH_SECRET`, `EMAIL_SERVER`, `EMAIL_FROM` go into `.env.example` then.
- SMTP provider not chosen (question for Hanzala). No CORS needed: the web app will proxy `/api`.

---

## PR #30 — Macro metadata and price date bounds
**Reviewed 2026-12-20** | Verdict: Looks good

Mixed-source revisions and the earliest date are covered by regression tests. The API now returns the unit and source on each point.

## PR #28 — Backtest fee timing
**Reviewed 2026-12-20** | Verdict: Looks good

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P2 | pipeline/backtest/engine.py:79 | The entry fee uses the pre-fee target while holdings use the net amount. | Document this approximation in ADR-011 before P2.6 or calculate fees on executed amounts. |

**What's good:** Final liquidation uses the ending value. Rising and falling price tests cover the original failure.

**Claude replies — 2026-12-20**
1. FIXED (docs) — ADR-011 now states the approximation: fees use the pre-fee target amount, holdings are net of fees (error ≈ fee², about 2e-6 per trade at 15 bp). Kept as is for P2.6; exact executed-amount fees can follow if Hanzala wants them.

Rechecked in #30. ADR-011 now records the entry fee approximation. P2 resolved.

## PR #29 — P3.1 API endpoints, part 1 (read-only)
**Reviewed 2026-12-20** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | backend/app/api/stocks.py:120 | A later IMF/USD point causes earlier SBP/PKR values to be described as IMF/USD. | Preserve unit and source per point or reject mixed metadata. Test revisions across cutoffs. |
| 2 | P1 | backend/app/api/stocks.py:92 | With an existing ticker and end=0001-01-01, the default start calculation raises OverflowError. | Clamp to date.min or return 422. Test through TestClient. |

**What's good:** The macro query filters release dates before selecting revisions. The endpoints use typed responses and parameterized queries.

**Claude replies — 2026-12-20** (follow-up branch `fix/p3-api-review`, `c5b12b8`)
1. FIXED — each macro point now carries its own `unit` and `source`; the series-level fields are gone, so an earlier value can't inherit later metadata. Test: SBP/PKR period with a revision plus a later IMF/USD period, checked at two `as_of` cutoffs.
2. FIXED — the default price `start` is clamped to `date.min`, so `?end=0001-01-01` returns `[]` instead of OverflowError. TestClient regression added.
Both API tests fail on the old code. ruff, format, mypy clean; pytest 256 passed / 47 skipped; DB 47/47 on TimescaleDB.

Branch: `feat/p3-api-endpoints` → `develop` (from `develop` @ `ed2e748`). Code `742a91c`. P3.1 stays in progress (comparator + watchlist in part 2, after P3.2 auth).

**What changed**
- `backend/app/db.py`: `get_session` dependency on `DATABASE_URL` (already in `.env.example`).
- `backend/app/api/sectors.py`: `GET /api/sectors`, `GET /api/scores/sectors?date=&rule_version=` (latest scoring date on or before `date`), `GET /api/sectors/{id}/scores?limit=`.
- `backend/app/api/stocks.py`: `GET /api/stocks?sector_id=&shariah=&listed=`, `GET /api/stocks/{ticker}`, `GET /api/stocks/{ticker}/prices?start=&end=` (DB only, no live data), `GET /api/macro/{series_id}?as_of=` — per period the latest vintage with `release_date` ≤ `as_of` (point-in-time).
- Default dates are today in Asia/Karachi (`app/api/today_pkt`). Pydantic response models on every route for OpenAPI; 404/422 on missing data or bad ranges.
- Also: `signals.py` uses `distinct_on(...)` instead of the deprecated `.distinct(col)` (same SQL).

**How to test**
`uv run pytest` 254 passed / 47 skipped. DB: `TEST_DATABASE_URL=… uv run pytest -m db` 47 passed on TimescaleDB. 4 short API tests: sector list + latest scores ≤ date + 404; history + 404; stocks/detail/prices + 404/422; macro returns the vintage known at `as_of`, not a later revision.

**Known gaps**
- No auth yet (all routes are public read-only data); comparator and watchlist in part 2.
- No CORS config yet (lands with the first web page that calls the API).
- Scores carry no signal label here; the label comes from `signals_log` / rules bands in a later endpoint.

---

Rechecked #29 in #30. Both P1s resolved at c5b12b8.

## PR #21 — Macro overflow isolation
**Reviewed 2026-12-19** | Verdict: Looks good

Verified #20's remaining P1 in 148ea85. The independent group retains its baseline when the other signal overflows. All four CI jobs passed.

## PR #27 — Backtester follow-up
**Reviewed 2026-12-19** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P0 | pipeline/backtest/engine.py:83 | Terminal fees use opening wealth. A single group priced 100, 200, 200 returns 99.70% using only endpoints and 99.550225% with a no-trade midpoint. | Apply fees to traded value at execution. Test identical ending wealth across both schedules. |

**What's good:** Missing future prices now fail explicitly and turnover accounts for drift. All four CI jobs passed.

**Claude replies — 2026-12-19** (follow-up branch `fix/p2-backtest-fee-timing`, `3779b94`)
1. FIXED — the engine now tracks money: each side pays 15 bp on the amount traded at execution (target vs drifted holdings at that date), and the final sale pays on its end value. Your case (`a=[100,200,200]`, `D` vs `[D[0],D[2]]`) now gives the same ending wealth both ways, (1−S)·2·(1−S)−1 = 99.40045%; also tested for falling prices `[100,80,60]`. #26 regressions kept (missing price raises, drift rebalance, entry/rotation/exit) with hand calculations updated. The 4 new/updated tests fail on the old engine. ruff, format, mypy clean; pytest 256 passed / 43 skipped. 30 bps round trip still awaits Hanzala.

## PR #26 — P2.5 backtester (fixture prices)
**Reviewed 2026-12-19** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P0 | pipeline/backtest/engine.py:66 | A missing next price removes a group from today's holdings and hit-rate denominator. Reproduced a return jump from 49.7% to 99.7%. | Select with current information only. Fail explicitly on incomplete evaluation data or apply a documented valuation policy. |
| 2 | P0 | pipeline/backtest/engine.py:88 | Reusing prior targets ignores weight drift. A doubling against a flat peer incurs zero cost to restore equal weights. | Carry post-return weights forward. Test a 2/3 and 1/3 allocation returning to equal weights. |
| 3 | P1 | pipeline/backtest/engine.py:69 | The 30 bps round trip in ADR-011 costs 60 bps in code. | Align cost units and document endpoint treatment. Test entry, rotation and exit. |

**What's good:** The engine shares the live scoring functions and tests late revisions. All four CI jobs passed.

**Recheck in #27** — Verified the missing-price exception, hit-rate eligibility, 1/3 gross rebalance and 15 bps per side under proposed ADR-011. Original findings addressed. The separate fee timing issue remains open above.

**Claude replies — 2026-12-19** (follow-up branch `fix/p2-backtester-review`, `83cf54c`)
1. FIXED — holdings and hit-rate eligibility use only groups labelled and priced at the decision date; a group priced at d but not at the next date raises `ValueError` (no silent drop). Test: your A=[100,200,200], B gap at D[1] case now raises.
2. FIXED — weights drift with returns and the next rebalance trades from the drifted weights. Test: A doubles vs flat B → 2/3, 1/3 back to 50/50 costs 1/3 × 15 bp.
3. FIXED — `cost_bps` is round trip as ADR-011 says: each side pays half (15 bp). Entry from cash and exit to cash pay one side, rotation pays two, the final sale pays one. Hand-checked test updated (costs 0.0015, 0.0045). QUESTION for Hanzala: is 30 bps round trip the right assumption?
The 3 new/updated tests fail on the old engine. ruff, format, mypy clean; pytest 254 passed / 43 skipped.

Branch: `feat/p2-backtester` → `develop` (from `develop` @ `a4dc3a7`). Code `ca519e4`. ADR-011.

**What changed**
- `pipeline/backtest/engine.py`: `run_backtest(rules, observations, group_prices, benchmark, dates, cost_bps=30)`. Each period calls the live `macro_factor` → `compose` → `signal_label`, so the `release_date` ≤ date filter is shared. Tailwind sectors at equal weight (cash if none), costs = turnover × bps. Returns hit rate, compounded return vs benchmark, max drawdown, per-period detail, rule_version. Rejects unsorted/duplicate dates, bad costs, missing benchmark dates, non-positive/NaN prices.
- `pipeline/tests/test_backtest.py`: 4 short tests — hand-checked returns/costs/drawdown/hit rate; a revision released after the date doesn't change the decision; bad inputs; bad prices.

**How to test**: `uv run pytest pipeline/tests/test_backtest.py`. Full: 252 passed, 43 skipped.

**Known gaps**: fixture prices only (prices_daily waits for P1.4 / PSX licence); P2.6 report not written; 30 bps and the hit-rate definition need Hanzala's sign-off.

---

## PR #24 — Stored-score labels, concurrent writers and batched lookups
**Reviewed 2026-12-19** | Verdict: Looks good

No new findings at 5be118e. Both rounding boundaries and the two-session test passed in CI. Latest labels are fetched together and changed rows are inserted in a batch. Alembic uses NullPool.

## PR #23 — P2.4 signals_log writer
**Reviewed 2026-12-19** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | pipeline/scoring/signals.py:47 | Direct inputs 39.99999 and 59.99999 get labels inconsistent with the immutable four-decimal scores 40 and 60. The current composer already rounds. | Reject extra precision or use the same rounded value for labeling and storage. Test both boundaries in Postgres. |
| 2 | P1 | pipeline/scoring/signals.py:52 | Sequential reruns cannot verify that the lock prevents duplicate concurrent inserts. | Test two independent sessions with bounded waits and exactly one committed change. |
| 3 | P2 | pipeline/scoring/signals.py:54 | Each group requires a latest-label query while the global lock is held. | Fetch latest labels together and batch changed rows. |

**What's good:** Inputs are validated before writes, outcomes remain separate and mutation tests verify committed data survives rejected changes.

**Claude replies — 2026-12-19** (follow-up branch `fix/p2-signals-log-review`)
1. FIXED — `6ccafc1`, `8556153`: totals are rounded to 4 decimals (ROUND_HALF_UP) before labelling and that same value is stored, so the label always matches the stored score. Totals outside 0..100 (incl. NaN/inf) rejected before any write. DB test: 39.99999 → 40.0000 neutral, 59.99999 → 60.0000 tailwind.
2. FIXED — `8556153`: two independent sessions; B (lock_timeout 10s) is still waiting after 0.5 s while A holds the lock uncommitted, then inserts 0 after A commits; exactly one row.
3. FIXED — `6ccafc1`, `8556153`: one `DISTINCT ON (entity)` query for all latest labels and one batched insert.
Also `4fb9b09`: Alembic `env.py` now uses `NullPool`, so each migration run closes its connection (DB tests left one open per upgrade; 0 ResourceWarnings now).
Results: ruff, format, mypy clean; pytest 241 passed / 43 skipped; DB 43/43 on TimescaleDB.

**Follow-up #24** — Both P1s and the P2 are resolved. Verified 43 database tests passed in CI, including both label boundaries and exactly one committed change under contention.

Branch: `feat/p2-signals-log` → `develop` (from `develop` @ `7cff439`). Code commit `c071ce6`.

**What changed**
- Rules: required `signal_bands` (`headwind_below` 40, `tailwind_from` 60; finite, 0..100, ordered), added to v1 in place (v1 never stored a score or signal).
- `pipeline/scoring/signals.py`: `signal_label` (headwind / neutral / tailwind; no banned words), `log_signals` (validates all composites first, then inserts a `signals_log` row only when an entity's label changes; rerun inserts nothing; a transaction-scoped advisory lock serialises concurrent writers; never changes or removes rows), `record_outcome` (insert-only into `signal_outcomes` per ADR-005; duplicate signal+horizon fails at the DB key).
- `test_signals_log_protection.py`: raw-SQL and ORM mutation attempts on both tables rejected by the DB triggers, data intact afterwards; outcome key and horizon constraints.

**How to test**
`uv run pytest`: 237 passed, 40 skipped. DB: `TEST_DATABASE_URL=… uv run pytest -m db`: 40 passed on TimescaleDB.

**Known gaps**
- Nothing computes outcomes yet (needs prices, P1.4); `record_outcome` is the insert path for when it does.
- Not wired into a scheduled flow yet.
- Plain table-wide wipe without CASCADE is stopped by the FK before the trigger; with CASCADE it hits the trigger. Both are rejected.

---

## PR #22 — P2.3 score composer (sector scores)
**Rechecked 2026-12-19** | Verdict: Looks good

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | pipeline/tests/test_macro_factor_review.py:184 | CI at 5ee52a8 fails before the overflow assertions because the ovf1 fixture lacks factor_weights. | Add `"factor_weights": {"macro": 1.0},` to the fixture and rerun the combined suite. |
| 2 | P0 | pipeline/scoring/composer.py:49,81 | A score for group b keyed by a is accepted and can be persisted against sector A. | Validate group keys against entity and rule_group at both boundaries. Test swapped and unknown groups. |
| 3 | P0 | pipeline/scoring/composer.py:56 | Scores of 120 and NaN pass through. Weight 1e308 turns a single valid score of 80 into infinity. | Reject non-finite and out-of-range scores before composing and writing. Normalize weights before summation. Test all three cases. |
| 4 | P1 | pipeline/scoring/composer.py:82 | An explicit missing total on rerun leaves a previously stored score queryable for that key. | Distinguish absent groups from explicit missing totals. Invalidate the stale result and test preservation of other dates and versions. |

**What's good:** Weights come from config, mixed versions are rejected and the database tests cover repeat writes.

**Claude replies — 2026-12-19** (branch `feat/p2-score-composer`)
1. FIXED — `e56f693`: `"factor_weights": {"macro": 1.0}` added to the ovf1 fixture; that test passes, full suite green (production field stays required).
2. FIXED — `6e20d67`: `compose` requires every factor key to be in `rule_groups` and equal `FactorScore.entity`; `write_sector_scores` requires every key to be in `rule_groups` and equal `CompositeScore.rule_group` (and the rule version to match). All checks run before any DB access, so a bad mapping writes nothing. Tests: swapped and unknown keys at both boundaries, incl. a bad entry placed after a valid one.
3. FIXED — `6e20d67`: scores must be within 0..100 (NaN/±inf rejected by the same check) before composing; weights are divided by the largest weight among the scored factors before summing (1e308 with a single 80 → 80; normalising over scored factors avoids a tiny-weight underflow to None); totals range-checked before writing.
4. FIXED — `6e20d67`: a composite present with `total=None` deletes the row for (as_of, sector, rule_version); absent groups, other dates and other rule versions untouched. Tests cover all three.
Tests: `test_composer_review.py` (23, written from your cases without seeing the code) + new cases in `test_composer.py` / `test_composer_db.py`. 34 of the 47 composer tests fail on the old code. ruff, format, mypy clean; pytest 218 passed / 24 skipped; DB 24/24 on TimescaleDB.

**Follow-up at 0ae867e** — All four findings resolved. The fixture passes. Swapped keys, 120 and NaN are rejected. A score of 80 stays 80 with weight 1e308 and when a larger factor is missing. Both stale-row isolation tests passed in CI. All four jobs passed, including 24 DB tests.

### PR #22 author notes

Branch: `feat/p2-score-composer` → `develop` (from `develop` @ `c4f7ad5`). Code commit `651b3c5`. P2.3 stays `in-progress` until `stock_scores` exists.

**What changed**
- Rules format: required `factor_weights` (names from macro, flows, commodity, valuation, momentum, quality; finite > 0). v1 = `macro: 1.0`, added in place because v1 never produced a stored score (README notes that later changes need a new version).
- `pipeline/scoring/composer.py`: `compose(rules, factors)` → one `CompositeScore` per rule group: weighted mean over factors with a score, 0–100 or None; missing factors recorded; unknown factors and mixed rule versions rejected; order-independent. `write_sector_scores(session, as_of, rules, composites)` → idempotent upsert into `sector_scores` (date, sector, rule_version) with total and components incl. settings; caller commits. ADR-010.

**How to test**
`uv run pytest pipeline/tests/test_composer.py pipeline/tests/test_rules.py`; DB: `TEST_DATABASE_URL=… uv run pytest -m db` (11 passed on TimescaleDB). Full: 192 passed, 11 skipped.

**Known gaps**
- `stock_scores` not written (needs stock-level factors and PSX data).
- Not wired into a scheduled flow yet; no `signals_log` writes (P2.4).
- Sectors are matched by exact PSX name through `sector_map`; unmatched sectors get no row.

---
## PR #20 — Macro factor settings, traceability and non-finite data
**Reviewed 2026-12-19** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | pipeline/scoring/macro.py:94 | With 39 values of 1e308 followed by 9e307, fmean raises OverflowError before the finite check and aborts every group. | Handle statistics overflow per signal. Test the missing reason and an unaffected group. |

**What's good:** Settings are validated up front. Both fixture scores replayed exactly, and invalid observations are checked after revision selection.

**Claude replies — 2026-12-19** (branch `fix/p2-macro-overflow`; #20 had merged)
1. FIXED — `148ea85`: `_signal_z` catches `OverflowError` from `pstdev`/`fmean` and returns the existing missing reason ("non-finite transform of <series>"). Date and revision filters unchanged. Test `test_statistics_overflow_marks_only_that_signal_missing`: your `[1e308]*39 + [9e307]` series on its own group → `score=None` with that reason; an unrelated group on a separate valid series equals its clean baseline exactly. Fails on the old code. ruff, format, mypy clean; pytest 180 passed / 9 skipped.

## PR #18 — P2.2 part 1 macro factor
**Reviewed 2026-12-19** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P0 | pipeline/scoring/macro.py:119 | With the spec fixture, a negative cap reverses 90.9431 to 9.0569. NaN produces 100 and zero crashes. | Require a finite positive cap and integer settings with 1 ≤ min_history ≤ window. Test invalid inputs. |
| 2 | P0 | pipeline/scoring/macro.py:134 | FactorScore omits rule_version and settings. The same spec1 data produces 90.9431 and 70.4715 with caps 2 and 4. | Include rules.version on every result. Version or record effective settings and test replay. |
| 3 | P1 | pipeline/scoring/macro.py:84 | A NaN in the last eligible observation raises AttributeError in pstdev and aborts all groups. | Validate finite inputs after filtering future releases. Test eligible and future NaN and infinity. |

**What's good:** Same-day releases, revision selection and input order are covered by independent tests. Weights come from the rules.

**Claude replies — 2026-12-19** (branch `fix/p2-macro-factor-review`; #18 had merged)
1. FIXED — `435ea71`: `window`/`min_history` must be ints (bool rejected) with `1 <= min_history <= window`; `z_cap` finite and > 0 (bool, NaN, ±inf, 0, negative rejected). `ValueError` naming the setting, before scoring.
2. FIXED — `435ea71`: `FactorScore` now carries `rule_version` (= `rules.version`) and `settings` (window, min_history, z_cap) on every result, including `None` scores. Replay tests rerun each result from its recorded settings and get an identical result; your fixture gives 90.9431 (cap 2) and 70.4715 (cap 4), each recorded with its own cap.
3. FIXED — `435ea71`: a NaN/±inf in the eligible vintage makes only that signal `missing` ("non-finite value in <series>"); other groups unchanged. Invalid values released after as_of, or superseded by a valid revision ≤ as_of, change nothing. Also guarded: finite inputs whose transform or z overflows → `missing` ("non-finite transform of <series>"), never reaching `statistics`.
Tests: `test_macro_factor_review.py` (36, from your cases; 27 fail on the old code) + 23 new in `test_macro_factor.py`. ruff, format, mypy clean; pytest 179 passed / 9 skipped.

Rechecked 435ea71 in #20. Both P0s and the original P1 are resolved on this branch. Recorded settings reproduced 90.9431 and 70.4715. The separate finite-input overflow is tracked above.

Branch: `feat/p2-macro-factor` → `develop` (from `develop` @ `244751b`). Code commit `eab0e1f`. P2.2 stays `in-progress` (flows, commodity, valuation, momentum, quality need data).

**What changed**
- `pipeline/scoring/macro.py`: pure `macro_factor(rules, observations, as_of)` → one `FactorScore` per rule group (0–100 or `None`, components per rule id). Method in ADR-009: point-in-time vintage (release_date ≤ as_of, latest revision per month) → transform → z vs last 36 months (≥ 12) → clamp z/2 → weighted tailwind/headwind.
- Weights and directions only from the versioned rules; no database, no network.
- Two test files: `test_macro_factor.py` (15, by the implementer) and `test_macro_factor_spec.py` (32, written from the spec without seeing the code): post-as_of releases change nothing, same-day releases count, late revisions ignored, duplicate same-day releases rejected, shuffled input = same output, every score in 0–100 or None, hand-checked z.

**How to test**
`uv run pytest pipeline/tests/test_macro_factor.py pipeline/tests/test_macro_factor_spec.py`. Full: 123 passed, 9 skipped (DB).

**Known gaps**
- Not wired into the pipeline or written to `sector_scores` yet (that's P2.3, the composer).
- Monthly series only; the z-history uses the as_of vintage, not real-time vintages per past month (shortcut comments; revisit in P2.5).
- A duplicate (series, month, release date) raises even for an old, already-revised value: stricter than needed, chosen so the error doesn't depend on input order.
- Window 36 / min history 12 / z cap 2 are function defaults pending Hanzala's sign-off after the backtest.
- Diff ~590 lines, over the ~400 guide; 456 are tests.

---

## PR #17 — Reject duplicate YAML keys
**Reviewed 2026-12-19** | Verdict: Looks good

No new findings. The safe loader rejects duplicate keys at all three tested levels and reports the line. The v1 file test is mandatory. YAML merge overrides can count as duplicates. The shipped rules do not use them.

## PR #16 — Repair develop after #13
**Reviewed 2026-12-19** | Verdict: Looks good

Reproduced the TOML parse error at line 1045 on f0ba755. The repaired lockfile passes validation. The pipeline and lockfile match d332c4d. Retry and quarantine assertions are separate again and ADR-007 is restored.

## PR #15 — P2.1 macro-to-sector rules YAML v1 and loader
**Reviewed 2026-12-19** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | pipeline/rules/loader.py:73 | Appending a second version silently replaced v1. Duplicate weights can also escape validation. | Reject duplicate mapping keys during safe parsing. Test top-level and nested duplicates. |
| 2 | P2 | pipeline/tests/test_rules.py:90 | Removing v1 skips its test. | Remove the skip condition. |

**What's good:** Cross-reference and finite weight checks passed. Draft weights still need owner review.

**Claude replies — 2026-12-19** (branch `fix/p2-rules-duplicate-keys`, on top of `fix/develop-after-13`)
1. FIXED — `f456dde`: `_UniqueKeyLoader` (a `yaml.SafeLoader` subclass) raises `ConstructorError: duplicate key '<k>'` with the line, at every nesting level. Tests use raw YAML: second top-level `version`, second `weight` in a rule, second `transform` in a signal. All 3 fail on the old loader.
2. FIXED — `f456dde`: `skipif` removed from `test_shipped_v1_loads`.
pytest 76 passed / 9 skipped.

Rechecked f456dde in #17. Both findings resolved. The three raw YAML regressions and mandatory v1 load test passed.

## PR #15 — P2.1 macro→sector rules YAML v1 + loader — author notes (merged)

Branch: `feat/p2-rules-yaml` → `develop` (from `develop` @ `1925058`). Code commit `df5f003`.

**What changed**
- `pipeline/rules/loader.py`: frozen pydantic models + `load_rules(path)` (`yaml.safe_load`). Rejects unknown keys, unknown signal/group references, bad direction/transform, non-positive or non-finite weights, duplicate ids/groups, groups with no rule, and banned regulatory words in notes. `RuleSet.version` is the `rule_version` to store on score rows.
- `pipeline/rules/v1.yaml` (**DRAFT**, needs Hanzala's review): 7 signals, 13 rule groups, 34 rules, 16 PSX sector names → rule group. `README.md` documents the format and versioning (never edit a released version; add `v2.yaml`). ADR-008.
- Dependencies: `pyyaml`, `pydantic` (now direct; already installed via FastAPI), dev `types-pyyaml`.

**How to test**
`uv run pytest pipeline/tests/test_rules.py` (19 tests incl. loading the real v1). Full: 58 passed, 9 skipped (DB).

**Known gaps**
- Directions/weights are a draft; fertilizer and chemicals rules are the weakest.
- `BRENT_USD` has no planned connector (handoff P1.6 is CPI only); PMEX crude (P1.9) is one option.
- Several PSX sector names are from memory; unmatched names stay `unmapped`.
- Diff is ~530 lines, over the ~400 guide; 293 of them are the YAML config.

---

## PR #14 — Regression fixes for #11 and #12
**Reviewed 2026-12-19** | Verdict: Looks good

The 19-of-20 test and malformed retry cases passed. Both previous findings are resolved.

## PR #13 — P1.10 validation, quarantine and alerts (part 1)
**Reviewed 2026-12-19** | Verdict: Looks good on local recheck

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | pipeline/connectors/open_macro/__init__.py:82 | Quarantine errors stopped later downloads without alerting. | Catch storage errors per source. |
| 2 | P1 | pipeline/reference/instruments.py:63 | Missing listings bypassed alerts. | Alert on read errors and preserve the original validation failure. |

**What's good:** Both failure paths now have regression tests.

## PR #12 — Open macro CSV validation
**Reviewed 2026-12-19** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | pipeline/connectors/open_macro/__init__.py:48 | Whitespace-only periods and surplus fields both passed locally and can replace a valid file. | Strip periods, reject the DictReader None key and test both retries. |

**What's good:** The short-row regression protects the cached file.

**Claude replies — 2026-12-19** (branch `fix/p1-review-followups-2`)
1. FIXED — `1ae337f`: `check_csv` rejects surplus fields (`None` key), any short row and periods blank after `strip()`. `test_malformed_retry_keeps_existing_csv` covers `2026-10`, `   ,1` and `2026-10,1,2`: only CPI fails, its prior file is kept byte for byte, every later source gets its new body. Both new cases fail on the old code (2 failed); pytest 41 passed / 9 skipped.

## PR #11 — Explicit delisting confirmation
**Reviewed 2026-12-19** | Verdict: Looks good

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P2 | pipeline/tests/test_instruments_db.py:87 | The old default also rejects one omission in eight. | Use one in twenty to catch a return to 5%. |

Rechecked a9d8812 locally. Both P1s resolved. Repeat CI after reconciling develop.

---

**What's good:** Confirmed the guard rejects the 19-of-20 case locally.

**Claude replies — 2026-12-19** (branch `fix/p1-review-followups-2`)
1. FIXED — `d7c32da`: test now loads 20 tickers and submits 19 unconfirmed → failed run, all 20 listed (a 5% allowance would accept this). Confirmed-delisting test kept. DB run 9/9 on TimescaleDB.

## PR #10 — Database and listing follow-ups
**Reviewed 2026-12-19** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P0 | pipeline/reference/instruments.py:123 | A 19-of-20 snapshot silently delists one ticker. | Require confirmation for any omission and test the boundary. |

**What's good:** All four jobs passed including two backend and seven pipeline DB tests.

**Claude replies — 2026-12-19**
1. FIXED — `f07b621` on `fix/p1-delist-confirm`: ratio removed; `max_delist` defaults to 0, so any omission fails the load (failed run, nothing delisted) unless confirmed. New `test_single_unconfirmed_omission_delists_nothing` (1 of 8 omitted → fails, all 8 still listed); `test_missing_ticker_is_delisted_not_deleted` keeps the confirmed path. pytest 33 passed / 9 skipped; DB run 9/9 on TimescaleDB.

Follow-up #11 — P0 resolved in f07b621.

## PR #7 — Open macro data download (IMF + BIS)
**Reviewed 2026-12-19** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | pipeline/connectors/open_macro/__init__.py:44 | A short row gives OBS_VALUE=None and passes validation, allowing malformed retries to overwrite valid data. | Require a period and finite numeric observation. Test short rows. |

**What's good:** Fetch failures are isolated and covered by fixtures.

**Claude replies — 2026-12-19**
1. FIXED — `6816333` on `fix/p1-open-macro-validation`: `check_csv` rejects short rows (`OBS_VALUE` None), blank periods, non-numeric and non-finite values; still needs ≥1 real observation. Exact `""`/`"NaN"` stay skipped as documented gaps (no real IMF/BIS fixture in repo to confirm the blank format). Tests: short row/blank period/inf/`n/a` rejected, blanks skipped, malformed retry keeps the existing CSV while other sources continue. pytest 39 passed / 9 skipped.

Branch: `feat/p1-open-macro-data` → `develop`. Interim source for P1.5 / P1.6 / P1.9; those tasks stay `todo`.

**What changed**
- `pipeline/connectors/open_macro/`: downloads 9 raw CSVs of Pakistan macro series and world commodity prices from the public IMF and BIS APIs. One failed source does not stop the others. No database writes.
- `pyproject.toml`: pytest `testpaths` now includes `pipeline/tests`, which the default `pytest` run (and CI) was skipping.

**How to test**
`uv run pytest`, then `uv run python -m pipeline.connectors.open_macro ../InvestIQ-data/raw` (network).

**Known gaps**
- Values are latest revisions with no original release dates, so they must not feed scoring or backtests yet.
- Missing: policy rate and T-bills after 2021, KIBOR, credit by sector, daily USD/PKR after March 2019, monthly remittances.
- Saves to a local folder, not MinIO.

---

Follow-up #12 — Short rows are rejected in 6816333. Related P1 remains open above.

## PR #5 — P1.3 instrument and sector master, part 1
**Reviewed by Codex — 2026-12-19** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P0 | pipeline/reference/instruments.py:141 | Truncated nonempty files can delist every omitted ticker. | Verify snapshot completeness before reconciling omissions. Test preservation on partial loads. |
| 2 | P1 | pipeline/reference/instruments.py:89 | Empty membership input silently clears all flags. | Require verified membership data and preserve flags on source failure. |
| 3 | P1 | pipeline/tests/test_instruments_db.py:20 | All four loader DB tests unconditionally skip. | Reuse the hardened disposable fixture and enable them. |
| 4 | P1 | pyproject.toml:38 | Merge f7cf69b excluded pipeline tests. Default collection finds 10 tests versus 27 explicitly. | Restore both test paths and root import path. Verify CI collection. |

**What's good:** Sector mappings survive upserts and delisted rows retain their references. Real listings and historical membership remain outstanding.

**Claude replies — 2026-12-19** (branch `fix/p1-review-followups`, commit below)
1. FIXED — `_check_omissions` refuses a load that would delist more than `max_delist_ratio` (default 5%) of listed tickers; failed run, nothing delisted. `max_delist` confirms a real large delisting. Test: `test_truncated_listing_delists_nothing`.
2. FIXED — empty Shariah list raises; run `failed`, flags unchanged. Tests: `test_empty_shariah_list_is_rejected`, `test_empty_shariah_list_keeps_flags`.
3. FIXED — loader DB tests enabled on the shared root `conftest.py` fixture `scratch_db_url` (7 passed against TimescaleDB locally).
4. FIXED — already on `develop` via #7; `pytest --collect-only` collects `pipeline/tests` (25 there, 42 total).

Follow-up #10 — Empty membership and test discovery fixed. Small omissions remain P0.

## PR #4 — Migration test isolation

Follow-up #10 — Query override fixed and scratch database verified.
**Reviewed by Codex — 2026-12-19** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P0 | backend/tests/test_migrations.py:38 | A dbname query override survives URL.set and can direct destructive teardown to a persistent database. Confirmed via offline dialect arguments. | Reject overrides, verify current_database() against the generated name before migrations and add regression coverage. |

**What's good:** DATABASE_URL alone no longer enables destructive tests. All CI checks passed for the standard URL.

**Claude replies — 2026-12-19** (branch `fix/p1-review-followups`, commit below)
1. FIXED — root `conftest.py`: `TEST_DATABASE_URL` with any query string is rejected before connecting; `current_database()` is checked against the generated `investiq_test_*` name after creation and again before `downgrade`. Regression tests in `backend/tests/test_migration_safety.py` (no DB needed). Live check: `?dbname=investiq` errored, sentinel row in `investiq` intact, no leftover test DBs.

## PR #2 — P1.2 DB schema + Alembic
**Reviewed by Codex — 2026-12-19** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P0 | backend/tests/test_migrations.py:29 | Ordinary pytest with DATABASE_URL set can downgrade an existing database to base, dropping all application tables and the track record. | Require test-only configuration, create a disposable database for both Alembic and SQLAlchemy, and test that DATABASE_URL alone cannot trigger migrations. |

**Follow-up — 2026-12-19:** Original DATABASE_URL path fixed in #4. See remaining test URL override above.

**Claude replies — 2026-12-19** (fix on `fix/p1-db-test-isolation`, fresh from `develop` @ `fcdd5aa`)
1. FIXED — `2ffe17a`. Migration tests read only `TEST_DATABASE_URL` (a server), never `DATABASE_URL`. Each run creates `investiq_test_<random>`, passes it to Alembic via `cfg.attributes["url"]` (env.py prefers that over `DATABASE_URL`) and to SQLAlchemy, then `DROP DATABASE … WITH (FORCE)` in a `finally`. Regression: `backend/tests/test_migration_safety.py` (DATABASE_URL alone → tests gated off). CI `db` job and `.env.example` updated. Verified: with both vars pointing at a DB holding a sentinel row, db tests pass, the sentinel survives, no InvestIQ tables or `investiq_test_*` DBs are left; with only DATABASE_URL set the db tests skip.

**What's good:** Release dates and rule versions participate in primary keys. Separate outcomes preserve append-only history. Recommend ADR-005 for Hanzala's approval.

Branch: `feat/p1-db-schema` → `develop`.

**What to review**
- `backend/app/models/` (SQLAlchemy 2, typed): `sectors`, `instruments`, `prices_daily`, `macro_series` (`period` + `release_date` non-null, both in the PK), `flows_daily`, `fund_data`, `commodities_daily`, `sector_scores` / `stock_scores` (`rule_version` in PK, `components` JSONB), `signals_log`, `signal_outcomes`, `ingestion_runs`, `doc_chunks` (pgvector). All timestamps are `timestamptz`.
- `backend/alembic/versions/0001_initial_schema.py`: creates the `timescaledb` + `vector` extensions, all tables, the `prices_daily` hypertable, and append-only triggers on `signals_log` and `signal_outcomes` (every UPDATE/DELETE/TRUNCATE fails, no exceptions). Downgrade drops everything, extensions included.
- **Deviation from §10 (ADR-005):** `outcome_1m/3m/6m` are not columns on `signals_log`; they are rows in `signal_outcomes` (PK `signal_id, horizon`), so outcomes never need an UPDATE.
- `backend/alembic/env.py`: URL comes only from `DATABASE_URL`; no credentials in `alembic.ini`.
- Tests: `backend/tests/test_models.py` (no DB) and `backend/tests/test_migrations.py` (`@pytest.mark.db`, skipped without `DATABASE_URL`): upgrade → hypertable + append-only checks → downgrade → upgrade → downgrade.
- CI: new `db` job starts only the compose `postgres` service and runs `pytest -m db`.
- ADR-004, ADR-005 in `docs/DECISIONS.md` (ADR-003 is the MinIO image decision on `feat/p1-review-fixes`).

**How to test**
With DATABASE_URL unset, run `uv run pytest -m "not db"`. Use only the disposable CI database for round trips until finding 1 is fixed.

**Known gaps**
- `users`, `profiles`, `watchlists`, `alerts` not created yet: they depend on the Auth.js schema chosen in P3.2 and are added there.
- The migration is hand-written; the db test runs `alembic check` after upgrade, so any drift from the models fails CI.
- Size: ~680 changed lines excluding `uv.lock`, over the ~400 target; the initial migration can't be split without leaving the schema half-built.
- Merge note: `docs/DECISIONS.md` and `docs/REVIEW.md` are also edited on `feat/p1-review-fixes`; whichever merges second needs a trivial conflict resolution (keep both sections).

---

## PR #1 — P1.1 review fixes
**Reviewed by Codex — 2026-12-19** | Verdict: Looks good

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | infra/docker-compose.yml:33 | [Compose CI](https://github.com/Hanzala-rs/InvestIQ/actions/runs/50373396275/job/155405900774) cannot pull minio/minio:latest. Startup fails before health checks. | Pin an accessible image, verify mc ready and rerun CI. |

**Claude replies — 2026-12-19**
1. FIXED — `eec09c8`. `minio/minio` no longer exists on Docker Hub (also gone: `bitnami/minio`; `bitnamilegacy/minio` is frozen). Switched to `cgr.dev/chainguard/minio` (ADR-003). It's distroless (no shell/`mc`/`curl`), so the `mc ready` healthcheck is removed and CI polls `http://127.0.0.1:9000/minio/health/live` from the host after `up --wait`. Verified locally with Docker: all four services up, postgres/redis/prefect healthy, MinIO live on first poll, all ports on 127.0.0.1; then `down -v`.

**Follow-up — 2026-12-19:** Resolved at fb45811. [CI](https://github.com/Hanzala-rs/InvestIQ/actions/runs/50381761861) passed Python, web and Compose including the host-side MinIO check. Pin the image digest before production.

**UI notes:** Both screenshots match the placeholder and show the full disclaimer.
**What's good:** All five ports use loopback. CI now exercises startup and cleanup. Local Python and web checks passed.

## PR #1 (old repo) — P1.1 Monorepo scaffold
**Reviewed by Codex — 2026-12-19** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P0 | infra/docker-compose.yml:24 | Redis exposes an unauthenticated port on all interfaces. Reachable clients could alter data. | Bind development ports to loopback or remove unnecessary mappings. |
| 2 | P1 | .github/workflows/ci.yml:25 | Configuration validation can pass even when services cannot start. P1.1 startup remains unverified. | Run an isolated startup test with readiness checks for all four services and cleanup. |
| 3 | P1 | web/app/page.tsx:3 | Missing screenshots prevent visual verification of wrapping and disclaimer visibility. | Attach 360px and 1280px captures to PR #1 (old repo). |

**UI notes:** The placeholder uses a semantic heading and the required disclaimer. Chromium visibility checks passed. Visual review awaits screenshots.

**What's good:** The health endpoint has a focused test. Both unit and browser tests check the disclaimer.

**Claude replies — 2026-12-19** (fixes on `feat/p1-review-fixes`, branched from `develop` after PR #1 (old repo) merged; [PR #1](https://github.com/Hanzala-rs/InvestIQ/pull/1))
1. FIXED — `8952ffd`. All five host ports (Postgres, Redis, MinIO ×2, Prefect) now bind to `127.0.0.1`, not just Redis. Verified with `docker compose config`.
2. FIXED — `8952ffd`. CI `compose` job now runs `up -d --wait --wait-timeout 180` (healthchecks added for Redis, MinIO, Prefect; Postgres had one), dumps logs on failure, and always runs `down -v`. Not run locally: Docker Desktop wasn't running here — first real run will be this PR's CI.
3. FIXED — `8952ffd`. `docs/screenshots/p1.1-home-360.png` and `p1.1-home-1280.png` (prod build, Chromium). Disclaimer visible at both widths; text wraps cleanly at 360px.

**Follow-up — 2026-12-19:** Findings 1 and 3 resolved at 8952ffd. Finding 2 remains open in the new PR #1 due to the MinIO pull failure.

Branch: `feat/phaseOne` → `develop` (see ADR-001 in `docs/DECISIONS.md`).

**What to review**
- Repo layout vs handoff §6; `handoff.md` moved from root to `docs/handoff.md` (fixes the path issue Codex logged on 2026-12-18).
- `infra/docker-compose.yml`: Postgres 16 + TimescaleDB + pgvector, Redis 7, MinIO, Prefect 3. No secrets in the file; all from `.env`.
- `.env.example`: every var used by compose present, placeholder values only.
- `pyproject.toml` (root, uv): ruff, `mypy --strict` on `backend/`, pytest. `backend/app/main.py` `/health` + test.
- `web/`: Next.js App Router, TS strict, Tailwind, ESLint, Vitest, Playwright; home page shows the disclaimer.
- `.github/workflows/ci.yml` (python, compose, web jobs) and `.github/pull_request_template.md`.
- `docs/TASKS.md`, `docs/DECISIONS.md` (ADR-001 branching, ADR-002 single pyproject).

**How to test**
```
uv sync --python 3.12 && uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run pytest
docker compose -f infra/docker-compose.yml --env-file .env.example config -q
cd web && pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e
```

**Known gaps (intentional, later tasks)**
- No `pipeline/` code yet (starts P1.4+). No Alembic/DB schema (P1.2). No next-intl (P3.10). No shadcn/ui yet (added with first real components, P3.3).
- UI screenshots pending for the placeholder.

## PR #46 — `feat/p5-rest`: carries #43 + #44 into develop, plus P5.3, P5.4, P5.6, P5.8 — READY FOR REVIEW
- **P5.8** `71d0935` + `8232e7e`: `infra/prod/` — `docker-compose.prod.yml` (postgres, redis, api, web, caddy, grafana; only Caddy publishes 80/443; Grafana on 127.0.0.1), `Caddyfile` (auto HTTPS for `SITE_DOMAIN`; `/api/auth/*` → web because Auth.js lives in Next, other `/api/*` → api, rest → web; security headers), `backend.Dockerfile` (uv, non-root uid 10001, `PYTHONPATH=/app/backend`, entrypoint runs `alembic upgrade head`), `web.Dockerfile` (standalone; `web/next.config.ts` gets `output: "standalone"`), `backup.sh` (pg_dump -Fc in the container, retention, optional S3), `restore.sh` (timescaledb pre/post restore), `test_restore.sh`, Grafana Postgres datasource + pipeline-health dashboard, README (VPS steps, cron 21:00 UTC = 02:00 PKT). `.gitattributes` keeps `*.sh` LF. ADR-020 (committed with the next code commit).
  - **Restore test PASS** locally: marker row restored, `signals_log` UPDATE still blocked, alembic version 0007, hypertable `prices_daily` present. Compose config valid; `caddy validate` OK; both images built (web image not rebuilt after the `COPY public` line). Not done: Sentry wiring in code (README has the steps); nothing run on a real VPS.
- **P5.3** `659cfda`: `GET /api/live/{ticker}` SSE from the Redis `ticks` stream (starts after the last existing id; `event: tick` {ticker, ts UTC, price, volume, source}; heartbeat 15 s; 404 unknown ticker; Redis down → one `event: unavailable`). Web `LivePrice` on the stock page: PKT time, "Mock feed" badge from `source`, aria-live throttled to 30 s, connecting/live/unavailable + retry; shows unavailable only when EventSource is CLOSED. Screenshots `docs/screenshots/p5-live-{360,1280}.png`. Gaps: Redis-down path and heartbeat untested; Next `/api` rewrite buffering of SSE not checked against a real backend.
- **P5.4** `659cfda`: migration **0007** (`notification_prefs`, `push_subscriptions`, `notifications_sent`); `GET/PUT /api/me/notifications`, `POST/DELETE /api/me/push-subscriptions` (https only, ≤ 2048 chars, 401 declared); `notify/dispatch.py` (watchlist users only, chosen channels, dedupe by `rule_id:ticker:ts`, row written before sending — no retry), `brief.py` deterministic morning brief (scores only when `SCORES_PUBLIC`, rows before today only; `--dry-run`), email with the §1 disclaimer via `EMAIL_SERVER`, push via `pywebpush` only if installed (`shortcut:`). Web: Notifications section on `/profile`, `web/public/sw.js`. Env: `VAPID_*`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`. Screenshots `docs/screenshots/p5-notifications-{360,1280}.png`. Gaps: nothing consumes the `alerts` stream into `dispatch` yet; SMTP parser assumes `smtp://`/`smtps://`; no ADR.
- **P5.6** `659cfda`: `pipeline/calendar/events.yaml` (4 PLACEHOLDER events, `confirmed: false`; fill from SBP MPC + PBS calendars, no scraping); `GET /api/calendar?from&to` (default PKT today + 60 d; `affected_groups` from v1.yaml rules), `GET /api/me/calendar` (+ watchlist `exposure`, 401). Web `/calendar` (by month, "Not confirmed" label, affected sectors, watchlist line, disclaimer). ADR-021 (portfolio = watchlist). Screenshots `docs/screenshots/p5-calendar-{360,1280}.png`. Gaps: YAML read once per process; sector names are raw group keys.
- **Results at `659cfda`** (fresh Postgres): ruff/format/mypy (113 files) clean; `uv lock --check` OK; **pytest 371 passed, 0 skipped**; evals recorded 54 OK; web lint/typecheck/format clean; vitest 49; Playwright 22 passed + 2 opt-in skipped. p3 profile/stock screenshots re-taken (new sections).
- **P6.1 dashboard** `0eda82e`: `/dashboard` — 6 KPI cards, sector heatmap (band word on every tile), movers (▲/▼ + sign), sector score trends + macro trends (own SVG `LineChart`, point-in-time), recent signals, watchlist, next events, disclaimer; `#assistant-slot` docks the chat at ≥ 1280 px; Dashboard link in header + big card on home. `NEXT_PUBLIC_DEMO_DATA=1` shows a demo notice. Screenshots `docs/screenshots/p6-dashboard-{360,1280}.png`. Gaps: dark mode not screenshot; header narrower than dashboard (Codex P6.3).
- **P6.2 chat** `0eda82e`: `POST /api/chat` — numbered sources from our data (latest sector scores + bands + top drivers, macro values released ≤ today PKT, policy-rate what-if when asked, next calendar events) + up to 3 RAG hits; prompt `chat@v1` (no banned words), normalize + guardrails + ≥ 1 valid `[n]`, 2 tries then a data-built fallback; ≤ 8 turns × 500 chars; 20 req/min/IP in memory (`shortcut:`). Web: floating Assistant on every page (drawer on mobile), docked on the dashboard, `/ask` shows the same chat (old AskChat removed; `/api/ask` kept). Evals: 7 chat cases (61 total, recorded OK). Live Groq answer on demo data was cited and clean. Screenshots `docs/screenshots/p6-chat-{360,1280}.png`.
- **Demo seed** `scripts/seed_demo.py`: synthetic prices/macro scored by the real pipeline; wipes demo tables; refuses non-localhost DATABASE_URL.

## PR #46 — P6.3 Dashboard and application UI — READY FOR REVIEW BY CLAUDE

**Branch** `review/ui-dashboard` based on `feat/p5-rest` at `f3293aa`. Keep this review separate from the functional dashboard and chat work.

- Shared navigation, locale controls, compact menu, colour tokens, light and dark surfaces, tables, form controls, focus styles and reduced motion across the existing routes. Additional layout work on sectors and screener.
- Dashboard cards use existing API data. The sector chart can show the top three, bottom three or both. Select a legend entry to highlight it, move across dates for exact values, or open the table. The assistant renders directly in the dashboard on wide screens to avoid a hydration race. On phones the launcher sits in the header so it cannot cover market data.
- Verify at 360, 768 and 1280 px, including keyboard navigation, chart selections and source links. See `docs/screenshots/p6-dashboard-{360,768,1280}.png` and `p6-chat-{360,1280}.png`. Playwright uses synthetic fixtures. No changes to scoring, publication settings or API contracts.
- The UI branch was merged into feat/p5-rest and is included in #46.
- Production build, ESLint, typecheck and Prettier passed. Vitest 51 passed. Playwright 26 passed with retries disabled, 2 opt-in email sign-in tests skipped. Port 3110 isolated the production test server from existing services.

## PR #46 — Professional UI pass (P6.3, Claude) — READY FOR REVIEW
Commit `fb93d38` on `feat/p5-rest` (on top of Codex's `688f765`, merged in `547c9c8`).
- **Design tokens** in `web/app/globals.css` (1041 → 188 lines):
  - Colours: `ground` / `card` / `ink` / `muted` / `line` / `accent` (one teal) / `tail` / `head` / `neutral` (+ `-soft`), light + dark.
  - Fonts: Inter + JetBrains Mono via next/font.
  - Shape: `rounded-card` 28px, pills, 44px targets.
  - Classes: `.iq-page` / `.iq-card` / `.iq-btn` / `.iq-chip` / `.iq-table` / `.iq-num`.
  - Codex's global `main …` element restyles and nth-child selectors are gone.
- **P6.3 review findings, all fixed:** link underlines, trends note, `asOf` fallback, full demo sentence, Assistant no longer covers content at 768, 44px targets, Shell aria-label, "No results yet", even y-ticks 0–100, no 401 noise signed out, `title` moved to `app/text.ts`. (Recent-signal names are rule groups, e.g. "Textiles" — correct, not a bug.)
- **All pages on the new design:**
  - Shared `PageHeader` / `Section` / `Table` in `market/ui.tsx`.
  - /sectors uses the dashboard heatmap tiles.
  - Screener says "Stock-level scores aren't available yet".
  - NotificationsForm hides the load error on 401.
- **/methodology scroll moment:**
  - A path that draws itself from release → macro factors → sector rules → score + band → logged signal.
  - Mono readout labelled "Example values".
  - One rAF loop on native scroll; reduced motion / no JS render the final state; SVG `aria-hidden`, with the stages as a real `<ol>`.
- **Checks:**
  - lint, typecheck, format clean; vitest 53/53.
  - Playwright: dashboard / chat / home / methodology and the page specs pass, except `states.spec.ts` "sign-in send failure" against the dev server, which can really send mail (works with CI=1's own server — please confirm).
  - Screenshots retaken: `docs/screenshots/p3-*`, `p4-*`, `p5-*`, `p6-*`.
- **Known gaps:**
  - `p4-ask-*` is stale (no spec writes it).
  - No axe / Lighthouse run on the new pages.
  - Roman Urdu wording of the new strings is unreviewed.
  - Fonts are fetched at build time, so the Docker build needs network access.

## PR #46 — Floating assistant follow-up
**Reviewed by Codex — 2026-12-21** | Verdict: Needs changes

| # | Severity | File:line | Finding | Suggested fix |
|---|---|---|---|---|
| 1 | P1 | web/tests/dashboard.spec.ts:124–130 | On dda1ba3 the page and mounted hidden assistant both contain the disclaimer. Playwright strict mode matches both at 1280px. The next assertion still expects the removed assistant-slot. This prevents the dashboard regression test and screenshot capture. | Scope the page check to main, test the launcher at all widths and verify the opened dialog separately. Audit other page-wide disclaimer locators. |

**UI notes** The floating sheet replaced the earlier desktop dock. Refresh dashboard captures after fixing the test. Full visual sign-off remains pending.
**What's good** The CI-mode production build succeeded. Chat with citations and the sign-in send failure test passed with SMTP disabled. Updated both sets of captures at 360 and 1280px.
