from app.llm.guardrails import check, guarded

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
