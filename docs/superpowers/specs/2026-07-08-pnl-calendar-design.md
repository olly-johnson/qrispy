# P&L Calendar Design

## Summary

Add an authenticated `/calendar` page that shows the current year's monthly P&L at a glance and lets the user click a month to inspect day-level P&L in a calendar grid.

## Goals

- Show all twelve months in the current year with total P&L and trade count.
- Let the user select a month on the same page and view a daily calendar breakdown similar to the reference image.
- Group trades by opening date in US market time.
- Include open trades using stop-loss P&L when stop-loss values are available.
- Show compact market breadth context on each date when Stockbee history exists.
- Reuse existing Qrispy trade and P&L rules instead of creating a second interpretation of trade outcomes.

## Non-Goals

- No editing trades, stops, or review fields from the calendar.
- No historical year picker in the first version.
- No dashboard metric changes.
- No new Supabase tables or migrations. Use existing `trades`, `trade_stop_groups`, trade review group tables, and `stockbee_breadth_rows` data.

## Data Rules

The calendar will load reconstructed trades for the authenticated user for the current year. A trade belongs to a day based on `opened_at` converted to US market time.

Closed trades contribute `realizedPnl`.

Open trades contribute their stop-loss P&L using the existing headline trade P&L rule: sum available `stopUnrealizedPnl` values from the trade's stop groups. If an open trade has no usable stop-loss P&L, that trade contributes no numeric P&L and the day/month should still count the trade.

Totals are rounded as money after aggregation and do not invent a value for unknown open-trade risk.

Breadth rows are keyed by market date from the existing `stockbee_breadth_rows` table. The calendar only needs `up_4_percent`, `down_4_percent`, `up_13_in_34_days`, `down_13_in_34_days`, and `ratio_5_day`. Missing breadth rows should leave the date cell unchanged rather than failing the calendar.

## Page Structure

`/calendar` will be a dynamic server-rendered App Router page wrapped in `AppShell`.

The server page will:

- require the authenticated user,
- load current-year calendar data,
- parse `searchParams.month`,
- default the selected month to the current US market month when no valid month is supplied,
- pass serializable data into the calendar UI.

Month selection uses normal links to `/calendar?month=N`, keeping the first version server-rendered and avoiding extra client state.

## UI

The first section shows a compact current-year overview: twelve month tiles with month name, P&L, and trade count. Positive values use the existing emerald tone, negative values use rose, and unknown/zero values stay muted.

The selected month section shows:

- month heading and monthly P&L,
- weekday columns from Sunday through Saturday,
- a weekly total column,
- each in-month day cell with day number, P&L, and trade count,
- a compact breadth strip in day cells when data exists: 4% up/down, 13% up/down, and 5d ratio,
- a selected-day detail panel with the trades opened that day plus fuller breadth labels,
- muted leading/trailing days from adjacent months only for grid alignment,
- empty trading days as `$0` and `0 trades`,
- day cells are links that preserve the selected month and date.

On small screens, the month overview remains compact and the day grid can horizontally scroll rather than collapsing into unreadable cards.

## Implementation Units

- Calendar aggregation module at `src/lib/trades/calendar.ts` for pure date and P&L logic.
- Loader in `src/lib/app-data.ts` to fetch trades and stop groups.
- `/calendar/page.tsx` route.
- `PnlCalendarView` component for month tiles and selected-month grid.
- Navigation entry in `AppShell`.

## Testing

Tests will be written before implementation.

Aggregation tests should cover:

- grouping by US market opening date,
- current-year monthly totals,
- selected-month daily totals,
- weekly totals,
- closed trade realized P&L,
- open trade stop-loss P&L,
- open trades with missing stop-loss P&L still counted but not valued.

UI/page tests should cover:

- month tiles rendering all twelve months,
- selected month rendering the correct heading and daily cells,
- month selection links preserving `/calendar?month=N`.

## Verification

Before opening the PR:

- run the targeted calendar tests,
- run `npm test`,
- run `npm run lint`,
- run `npm run build`,
- start the local app and capture a screenshot of `/calendar` if authentication and local env allow browser verification.
