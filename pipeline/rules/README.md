# Macro → sector rules

Versioned YAML that says how each macro signal affects each group of PSX sectors.
Scoring (P2.2/P2.3) reads one version; every score row stores its `rule_version`.
`loader.py` parses and validates a file; unknown keys are rejected.

**`v1.yaml` is a draft.** Weights and directions need Hanzala's review before scores go live (ADR-008).

## Format

| Key | Type | Meaning |
|---|---|---|
| `version` | string | Rule version, e.g. `"v1"`. Stored as `rule_version` on every score row. |
| `effective_from` | date | First scoring date this version is meant for. |
| `factor_weights` | map | Factor name (`macro`, `flows`, `commodity`, `valuation`, `momentum`, `quality`) → weight (finite, > 0) used by the score composer. At least one. |
| `signal_bands` | map | `headwind_below`, `tailwind_from`: composite total cut-offs (finite, 0 ≤ headwind_below ≤ tailwind_from ≤ 100). Total < headwind_below → `headwind`, ≥ tailwind_from → `tailwind`, else `neutral`; logged to `signals_log` (P2.4). |
| `signals` | map | Signal name (`[a-z][a-z0-9_]*`) → `series_id` + `transform`. |
| `signals.<name>.series_id` | string ≤ 64 | `macro_series.series_id` the signal is computed from. |
| `signals.<name>.transform` | enum | How the raw series becomes the signal (below). |
| `rule_groups` | list | Unique group names (`[a-z][a-z0-9_]*`); each needs at least one rule. |
| `sector_map` | map | PSX sector name, uppercase as PSX writes it → rule group. Quote names with `&`. |
| `rules` | list | One entry per (group, signal) relationship. |
| `rules[].id` | string | Unique id (`[a-z][a-z0-9_]*`), by convention `<group>_<signal>`. |
| `rules[].rule_group` | string | A name from `rule_groups`. |
| `rules[].signal` | string | A name from `signals`. |
| `rules[].direction` | `tailwind` \| `headwind` | Effect on the group when the signal **rises**. |
| `rules[].weight` | number | Finite, > 0. Relative importance inside the group; v1 uses 0.5–1.5. |
| `rules[].note` | string | One short neutral sentence; may be shown to users and used by the explainer. |

### Transforms

| Transform | Signal value |
|---|---|
| `level` | Latest value as released |
| `change_1m` / `change_3m` / `change_12m` | Latest value minus the value 1 / 3 / 12 months earlier |
| `yoy` | Percent change vs the same period a year earlier |

All values are point-in-time: only rows with `release_date` ≤ the scoring date are used.

Sectors not in `sector_map` keep `rule_group = 'unmapped'` (ADR-006) and get no macro score.

## Versioning

- Never edit a released version in place. Copy `v1.yaml` to `v2.yaml`, bump `version`, set a new `effective_from`, and change the copy.
- Old score rows keep their `rule_version`, so past scores stay reproducible.
- `factor_weights` was added to `v1` in place because v1 had not produced a stored score yet; once scores are stored, any change needs a new version.
- `signal_bands` was added to `v1` in place for the same reason: v1 had not stored a score or signal yet.

## Series ids

To be produced by the P1.5 (SBP) and P1.6 (PBS CPI) connectors; none are stored yet.

| `series_id` | What | Intended source |
|---|---|---|
| `SBP_POLICY_RATE` | SBP policy rate, % | SBP EasyData (P1.5) |
| `PBS_CPI_INDEX` | National CPI index (yoy computed by the transform) | PBS monthly CPI release (P1.6) |
| `SBP_USDPKR` | USD/PKR interbank rate, PKR per USD (rise = weaker PKR) | SBP EasyData (P1.5) |
| `SBP_REMITTANCES` | Workers' remittances, USD, monthly | SBP EasyData (P1.5) |
| `SBP_PRIVATE_CREDIT` | Credit to the private sector, PKR stock | SBP EasyData (P1.5) |
| `SBP_FX_RESERVES` | SBP liquid FX reserves, USD | SBP EasyData (P1.5) |
| `BRENT_USD` | Brent crude, USD/bbl, monthly average | No connector planned: PMEX crude (P1.9) or another source — Hanzala to decide |
