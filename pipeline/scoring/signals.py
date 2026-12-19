"""Turn composite scores into signal labels and append label changes to signals_log (P2.4).

signals_log is the public track record: append-only (DB triggers, ADR-005). A row is written
only when a group's label differs from its latest row for the same rule_version, so a rerun
with the same labels inserts nothing. Outcomes go to signal_outcomes, also append-only.
"""

import math
from collections.abc import Mapping
from decimal import ROUND_HALF_UP, Decimal

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import distinct_on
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
        if comp.total is not None and not 0 <= comp.total <= 100:  # also rejects NaN/inf
            raise ValueError(f"composite {key!r}: total {comp.total!r} not in 0..100")
    # Label the exact value signals_log stores (Numeric 8,4), so stored score and label agree.
    stored = {
        g: Decimal(str(c.total)).quantize(Decimal("0.0001"), ROUND_HALF_UP)
        for g, c in composites.items()
        if c.total is not None
    }
    labels = {g: signal_label(float(v), rules.signal_bands) for g, v in stored.items()}
    if not labels:
        return 0
    # Serialise concurrent runs until commit, so two writers can't both log the same change.
    session.execute(sa.select(sa.func.pg_advisory_xact_lock(_LOCK_KEY)))
    latest = dict(
        session.execute(
            sa.select(SignalLog.entity, SignalLog.signal)
            .where(SignalLog.entity.in_(labels), SignalLog.rule_version == rules.version)
            .order_by(SignalLog.entity, SignalLog.id.desc())
            .ext(distinct_on(SignalLog.entity))
        ).all()
    )
    rows = [
        {"entity": g, "signal": labels[g], "score": stored[g], "rule_version": rules.version}
        for g in sorted(labels)
        if latest.get(g) != labels[g]
    ]
    if rows:
        session.execute(sa.insert(SignalLog), rows)

    return len(rows)


def record_outcome(session: Session, signal_id: int, horizon: str, value: float) -> None:
    """Append one outcome; a second one for the same (signal, horizon) fails at the DB key."""
    if horizon not in HORIZONS:
        raise ValueError(f"horizon must be one of {sorted(HORIZONS)}, got {horizon!r}")
    if not math.isfinite(value):
        raise ValueError(f"value must be finite, got {value!r}")
    session.execute(
        sa.insert(SignalOutcome).values(signal_id=signal_id, horizon=horizon, value=value)
    )
