# Open macro data (IMF + BIS)

Downloads Pakistan macro series as raw CSV. Interim source while SBP sites return 403 to automated requests; it does not replace the SBP connector (P1.5).

```
uv run python -m pipeline.connectors.open_macro ../InvestIQ-data/raw
```

Files go to `<output>/<imf|bis>/<UTC date>/`. Keep the output outside the repo.

A body that fails validation is never written there: it is saved unchanged to `<output>/quarantine/<imf|bis>/<file>.<UTC timestamp>` (no `.csv` suffix) for inspection, the previous good file is kept, and an alert is raised (`pipeline.alerts`). Fetch errors only alert. Never load anything from `quarantine/`.

| Data | Source | Frequency | Coverage on 2026-12-19 |
|---|---|---|---|
| USD/PKR | IMF `ER`, BIS `WS_XRU` | Monthly | 1957 to Oct 2026 (BIS: Sep) |
| USD/PKR | BIS `WS_XRU` | Daily | 1994 to Mar 2019 |
| CPI index | IMF `CPI` | Monthly | Jul 2008 to Nov 2026 |
| Reserves excluding gold, USD | IMF `IL` | Monthly | 1950 to Oct 2026 |
| Bank credit to private sector (total), PKR | IMF `MFS_ODC` | Monthly | Dec 2001 to Oct 2026 |
| Workers' remittances, USD | IMF `BOP` | Quarterly | 1976 to Q3 2026 |
| World gold, Brent, cotton | IMF `PCPS` | Monthly | 1992 to Nov 2026 |
| Discount, T-bill and other rates | IMF `MFS_IR` | Monthly | Ends 2021, T-bills have gaps |

## Known issues
- **No release dates.** These are the latest revised values. Do not load them into `macro_series` for scoring or backtests until each row has a real `release_date` (look-ahead risk).
- Missing: policy rate and T-bills after 2021, KIBOR, credit by sector, daily USD/PKR after March 2019, monthly remittances.
- Commodity prices are world prices, not PMEX settlement prices.
- Values are already in full units; do not apply the CSV's `SCALE` column.
- Check IMF and BIS terms of use before commercial launch.
