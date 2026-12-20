from app.llm.guardrails import check, guarded, normalize

SRC = {"ticker": "HBL", "score": 61.37, "factors": [{"name": "momentum", "z": -1.25}]}


def test_clean_text_passes() -> None:
    assert check("HBL scores 61.4; momentum is a headwind at -1.25.", SRC) == []


def test_banned_words_flagged() -> None:
    for text in ("Banks look like a buy", "worth holding", "abhi bech dein"):
        assert check(text, SRC) == ["banned_word"], text


def test_price_prediction_flagged() -> None:
    assert "price_prediction" in check("HBL could reach PKR 150 by June", SRC)


def test_numbers_must_come_from_source() -> None:
    assert check("Score is 72.", SRC) == ["unknown_number"]
    assert check("Score is about 61.", SRC) == []


def test_guarded_retries_then_falls_back() -> None:
    outs = iter(["A buy at 61.", "HBL scores 61.4."])
    first = guarded(lambda: next(outs), SRC, fallback="No explanation available.")
    assert (first.text, first.used_fallback) == ("HBL scores 61.4.", False)
    bad = guarded(lambda: "Buy now.", SRC, fallback="No explanation available.")
    assert bad.used_fallback and bad.text == "No explanation available."
    assert bad.violations == ["banned_word"]


def test_normalize_typographic_unicode() -> None:
    raw = "KSE\u2011100 fell \u20113.1\u202f% in Nov\u00a02026 "
    raw += "\u30101\u3011 \uff3b2\uff3d \u201cok\u201d"
    assert normalize(raw) == 'KSE-100 fell -3.1 % in Nov 2026 [1] [2] "ok"'
    assert not check(normalize("3.1\u202f%"), {"x": "3.1"})


def test_prompts_have_no_banned_words() -> None:
    from app.llm import ask, explain

    for prompt in (ask.SYSTEM_PROMPT, explain.SYSTEM_PROMPT, *ask.LANG_INSTRUCTION.values()):
        assert "banned_word" not in check(prompt, {})
