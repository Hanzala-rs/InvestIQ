from pathlib import Path

import pytest
from sqlalchemy.orm import Session

from pipeline.rules.loader import BANNED, SignalBands, load_rules
from pipeline.scoring.composer import CompositeScore
from pipeline.scoring.signals import log_signals, signal_label

BANDS = SignalBands(headwind_below=40, tailwind_from=60)


@pytest.mark.parametrize(
    ("total", "label"),
    [(0, "headwind"), (39.999, "headwind"), (40, "neutral"), (59.999, "neutral"),
     (60, "tailwind"), (100, "tailwind")],
)  # fmt: skip
def test_label_boundaries(total: float, label: str) -> None:
    assert signal_label(total, BANDS) == label


@pytest.mark.parametrize("total", [-0.01, 100.01, float("nan"), float("inf"), float("-inf")])
def test_invalid_total_raises(total: float) -> None:
    with pytest.raises(ValueError, match="total"):
        signal_label(total, BANDS)


def test_labels_use_no_banned_words() -> None:
    for total in (10, 50, 90):
        assert not BANNED.search(signal_label(total, BANDS))


@pytest.mark.parametrize("total", [float("inf"), float("-inf"), float("nan"), 100.5])
def test_log_signals_rejects_bad_totals_before_db(total: float) -> None:
    rules = load_rules(Path(__file__).parents[1] / "rules" / "v1.yaml")
    group = sorted(rules.rule_groups)[0]
    comp = CompositeScore(rule_group=group, total=total, components={}, rule_version=rules.version)
    with pytest.raises(ValueError, match="not in 0..100"):
        log_signals(Session(), rules, {group: comp})  # unbound session: fails before any DB access
