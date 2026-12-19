import pytest

from pipeline.rules.loader import BANNED, SignalBands
from pipeline.scoring.signals import signal_label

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
