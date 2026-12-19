"""Turn composite scores into signal labels and append label changes to signals_log (P2.4).

signals_log is the public track record: append-only (DB triggers, ADR-005). A row is written
only when a group's label differs from its latest row for the same rule_version, so a rerun
with the same labels inserts nothing. Outcomes go to signal_outcomes, also append-only.
"""

import math
from collections.abc import Mapping

import sqlalchemy as sa
from sqlalchemy.orm import Session

from app.models import SignalLog, SignalOutcome
from pipeline.rules.loader import RuleSet, SignalBands
from pipeline.scoring.composer import CompositeScore

HORIZONS = frozenset({"1m", "3m", "6m"})


def signal_label(total: float, bands: SignalBands) -> str:
    """'headwind' below headwind_below, 'tailwind' from tailwind_from, else 'neutral'."""
    if not math.isfinite(total) or not 0 <= total <= 100:
        raise ValueError(f"total must be finite and in 0..100, got {total!r}")
    if total < bands.headwind_below:
        return "headwind"
    if total >= bands.tailwind_from:
        return "tailwind"
    return "neutral"


_LOCK_KEY = 0x5167_4C6F  # arbitrary constant for pg_advisory_xact_lock


def log_signals(session: Session, rules: RuleSet, composites: Mapping[str, CompositeScore]) -> int:
    """Insert one signals_log row per group whose label changed; returns rows inserted.

    Validates everything before writing; never updates or deletes. The caller commits.
    """
    groups = set(rules.rule_groups)
    for key, comp in composites.items():
        if key != comp.rule_group or key not in groups:
            raise ValueError(f"composite {key!r}: key/rule_group mismatch or unknown group")
        if comp.rule_version != rules.version:
            raise ValueError(f"composite {key!r}: rule_version {comp.rule_version!r}")
    labelled = [
        (g, signal_label(c.total, rules.signal_bands), c.total)
        for g, c in sorted(composites.items())
        if c.total is not None
    ]
    # Serialise concurrent runs until commit, so two writers can't both log the same change.
    session.execute(sa.select(sa.func.pg_advisory_xact_lock(_LOCK_KEY)))
    inserted = 0
    for group, label, total in labelled:
        last = session.scalar(
            sa.select(SignalLog.signal)
            .where(SignalLog.entity == group, SignalLog.rule_version == rules.version)
            .order_by(SignalLog.id.desc())
            .limit(1)
        )
        if last != label:
            session.execute(
                sa.insert(SignalLog).values(
                    entity=group, signal=label, score=total, rule_version=rules.version
                )
            )
            inserted += 1
    return inserted


def record_outcome(session: Session, signal_id: int, horizon: str, value: float) -> None:
    """Append one outcome; a second one for the same (signal, horizon) fails at the DB key."""
    if horizon not in HORIZONS:
        raise ValueError(f"horizon must be one of {sorted(HORIZONS)}, got {horizon!r}")
    if not math.isfinite(value):
        raise ValueError(f"value must be finite, got {value!r}")
    session.execute(
        sa.insert(SignalOutcome).values(signal_id=signal_id, horizon=horizon, value=value)
    )
