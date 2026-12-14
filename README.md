# The Daily Dividend Tool

A single-file React component (`DailyDividendTool.jsx`) — an early prototype of a
dividend-portfolio planner with a hardcoded stock universe (233 tickers: REITs, BDCs,
covered-call and weekly ETFs, CEFs, preferreds, etc.). Yields and pay dates are
estimates as of December 14, 2026 and do not update on their own.

The original goal: a dividend landing on every business day. The calendar counts
business days (weekends and NYSE holidays never pay), shows gap days, and can add
the fewest stocks that fill them.

Features in the prototype: income calendar, coverage analysis, yield calculations,
allocation modes, and holdings management. Sharing was designed around compressed
app state in URLs (no backend).

## Status: parked

This project is **not being developed further**. The concept was shelved because
AI chatbots commoditize this kind of planning — dividend planning is a prompt now,
not a product. The file is kept here for reference.
