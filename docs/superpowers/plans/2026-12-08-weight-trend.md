# N2: Body-weight trend line and goal date

Round 2 ranking N2 (score 86). The weekly rate (#759) says how fast the weight moves; it does not
say what the weight is under the daily noise, nor when the goal (`S.targetW`) arrives.

Idea sources, reimplemented from descriptions only (no code copied): openScale's smoothed
weight line (moving average or exponential smoothing, the line broken where readings stop for a
long time). Neither openScale nor Strength Journeys projects a goal date; that part is ours.

## Pure helpers (lib/bodyweight.js, tests in lib/bodyweight.test.js)

- `TREND_ALPHA = 0.1` per day, `TREND_GAP_DAYS = 14`.
- `weightTrend(bodyweight, { alpha, gapDays })` -> `[{ d, w, trend, seg }]`, oldest first.
  Exponential smoothing whose weight follows the days elapsed (`1 - (1 - alpha) ** days`), so
  a weigh-in after three days moves the line more than one the next morning. A gap longer than
  `gapDays` starts a new segment that begins at that weigh-in. Entries with no day or no weight
  are skipped; the stored order is not relied on.
- `goalDate(rate, from, target, { now, maxWeeks = 104 })` -> iso date or null. Null without
  `rate.enough`, without a target, when the goal is reached (within 0.05), when the rate moves
  away from it or is flat, or when it is more than `maxWeeks` off (a guess that far out is
  noise). `from` is the latest trend value.

## UI

- `LineChart` gets a `trend` prop: segments `[[{ t, y }]]` drawn as a thin line over the
  weigh-ins, counted into the y range. One polyline per segment, so a long gap is not bridged.
- Home and Stats pass the trend of the weigh-ins they show (computed over the whole history so
  the start of the window is already settled) and add "trend X" to each point's tooltip note.
- `WeightRate` adds "At this rate, goal by {date}" when `goalDate` has one.

## Strings

`trend {0}`, `At this rate, goal by {0}`: all 25 packs.

## Verification

Full frontend suite, locales and source-strings checks, MCP tests.
