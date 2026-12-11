# Token Radar — pre-token protocols ranked by implied value

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/elient747/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/elient747/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

An original static dashboard that ranks pre-token DefiLlama protocols by
implied value, with a farm plan for each one. Entry for make.fun's
[Build the best token launch radar](https://make.fun/bounty/token-radar-01)
bounty ($1,325, 10 places, 1st $1,000; closes 14 Dec 2026 17:00 WIB).

## The model (radar-2)

A flat TVL multiple prices every category the same, and the market does
not. So each protocol is priced against the live-token protocols in its
own category, using only the sealed snapshot's figures:

- **Category multiple** — the median market-cap/TVL ratio of live-token
  protocols in the same category (at least 3 of them), clamped to
  0.02–1.5; thin categories fall back to the snapshot-wide median. The
  multiples are computed from the snapshot at run time, never hand-kept.
- **Growth** — seven-day TVL change, clamped to −60…+120%.
- **Maturity** — how long the protocol has run with no token.
- **Chain reach** — a small bonus per extra chain, capped at three.

`implied = round(TVL × category_multiple × growth × maturity × chains)`

The board ranks **every rankable pre-token protocol in the snapshot —
226 rows**, watchlist (40) plus all others, with wrapped, staked and
bridged products of tokens that already trade excluded: a wrapped token
is not a launch waiting to happen, however large its TVL is. Each row
carries a seven-step farm plan derived from the protocol's own category,
chains, TVL and age. Implied value is a model, not a price and not a
promise.

## Run it

Node 22 or later, standard library only, no install, no network:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

That writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and
`dossier.json` into the output directory. Running it twice into two
different output folders produces byte-identical output. Open
`out/dashboard/index.html` in a browser to use the dashboard offline;
it reads only the `data.js` beside it.

## Layout

- `main.ts` — the entry point: reads the snapshot, builds the board,
  writes the outputs and the dossier.
- `lib/model.ts` — the comparables model, the board builder and the
  gate checks.
- `vendor/makefun-board.ts` — make.fun's dossier library, unchanged.
- `dashboard/` — the static page (index.html, app.css, app.js).
- `screenshots/` — the board, a detail view and a filtered view.

Snapshot: DefiLlama protocol index as of 2026-11-14 (758 protocols,
40 on the watchlist).
