# P&L Calendar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an authenticated `/calendar` page that summarizes current-year trade P&L by month and drills into a selected month's daily calendar grid.

**Architecture:** Keep data loading server-side through `src/lib/app-data.ts`, with pure calendar aggregation isolated in `src/lib/trades/calendar.ts`. Render the page through an App Router server page and a stateless React view component that uses normal links for month selection.

**Tech Stack:** Next.js App Router, React 19, TypeScript, Tailwind CSS, Vitest.

---

## File Structure

- Create `src/lib/trades/calendar.ts`: pure types and aggregation helpers for year/month/day/weekly calendar data.
- Create `src/lib/trades/calendar.test.ts`: TDD coverage for US market date grouping, totals, open stop-loss P&L, unknown P&L, day cells, and weekly totals.
- Modify `src/lib/app-data.ts`: add `getPnlCalendarData(userId, options)` loader that fetches current-year trades and open stop groups, maps rows, and delegates to calendar aggregation.
- Modify `src/lib/app-data.test.ts`: add loader test with mocked Supabase query chain.
- Create `src/components/pnl-calendar-view.tsx`: stateless calendar UI with month tiles and selected-month grid.
- Create `src/components/pnl-calendar-view.test.tsx`: render-to-string coverage for all month tiles, selected month heading, daily cells, and month links.
- Create `src/app/calendar/page.tsx`: authenticated dynamic page using `AppShell`, `requireUser`, `getPnlCalendarData`, and `PnlCalendarView`.
- Modify `src/components/app-shell.tsx`: add Calendar nav item with a Lucide calendar icon.

---

### Task 1: Calendar Aggregation

**Files:**
- Create: `src/lib/trades/calendar.ts`
- Test: `src/lib/trades/calendar.test.ts`

- [ ] **Step 1: Write failing aggregation tests**

Create `src/lib/trades/calendar.test.ts`:

```ts
import { buildPnlCalendar, selectedCalendarMonth } from "@/lib/trades/calendar";

describe("buildPnlCalendar", () => {
  it("groups trades by US market opening date and rolls totals into months", () => {
    const calendar = buildPnlCalendar({
      now: new Date("2026-07-08T12:00:00.000Z"),
      trades: [
        {
          id: "late-us",
          symbol: "AMD",
          status: "CLOSED",
          openedAt: "2026-04-02T03:30:00.000Z",
          realizedPnl: 120,
          stopGroups: [],
        },
        {
          id: "april",
          symbol: "NVDA",
          status: "CLOSED",
          openedAt: "2026-04-02T14:30:00.000Z",
          realizedPnl: -25.335,
          stopGroups: [],
        },
        {
          id: "ignored-year",
          symbol: "OLD",
          status: "CLOSED",
          openedAt: "2025-12-31T14:30:00.000Z",
          realizedPnl: 999,
          stopGroups: [],
        },
      ],
    });

    const march = calendar.months[2];
    const april = calendar.months[3];

    expect(calendar.year).toBe(2026);
    expect(march.pnl).toBe(120);
    expect(march.tradeCount).toBe(1);
    expect(april.pnl).toBe(-25.34);
    expect(april.tradeCount).toBe(1);
  });

  it("uses stop-loss P&L for open trades and counts missing stop P&L as unknown value", () => {
    const calendar = buildPnlCalendar({
      now: new Date("2026-07-08T12:00:00.000Z"),
      trades: [
        {
          id: "open-risk",
          symbol: "TSLA",
          status: "OPEN",
          openedAt: "2026-04-06T14:30:00.000Z",
          realizedPnl: null,
          stopGroups: [{ stopUnrealizedPnl: -40 }, { stopUnrealizedPnl: 10 }],
        },
        {
          id: "open-missing-risk",
          symbol: "PLTR",
          status: "OPEN",
          openedAt: "2026-04-06T15:30:00.000Z",
          realizedPnl: null,
          stopGroups: [{ stopUnrealizedPnl: null }],
        },
      ],
    });

    const april = calendar.months[3];
    const day = selectedCalendarMonth(calendar, 4).weeks[1].days[1];

    expect(april.pnl).toBe(-30);
    expect(april.tradeCount).toBe(2);
    expect(april.unknownPnlTradeCount).toBe(1);
    expect(day.date).toBe("2026-04-06");
    expect(day.pnl).toBe(-30);
    expect(day.tradeCount).toBe(2);
    expect(day.unknownPnlTradeCount).toBe(1);
  });

  it("builds selected month day cells and weekly totals", () => {
    const calendar = buildPnlCalendar({
      now: new Date("2026-07-08T12:00:00.000Z"),
      trades: [
        {
          id: "week-win",
          symbol: "AAPL",
          status: "CLOSED",
          openedAt: "2026-04-01T14:30:00.000Z",
          realizedPnl: 166.83,
          stopGroups: [],
        },
        {
          id: "week-loss",
          symbol: "MSFT",
          status: "CLOSED",
          openedAt: "2026-04-02T14:30:00.000Z",
          realizedPnl: -66.83,
          stopGroups: [],
        },
      ],
    });

    const april = selectedCalendarMonth(calendar, 4);

    expect(april.name).toBe("April");
    expect(april.pnl).toBe(100);
    expect(april.weeks).toHaveLength(5);
    expect(april.weeks[0].days[0]).toMatchObject({
      date: "2026-03-29",
      dayOfMonth: 29,
      inMonth: false,
      pnl: null,
      tradeCount: 0,
    });
    expect(april.weeks[0].days[3]).toMatchObject({
      date: "2026-04-01",
      dayOfMonth: 1,
      inMonth: true,
      pnl: 166.83,
      tradeCount: 1,
    });
    expect(april.weeks[0].total).toMatchObject({
      label: "Week 1",
      pnl: 100,
      tradeCount: 2,
    });
  });
});
```

- [ ] **Step 2: Run aggregation tests to verify RED**

Run: `npm test -- src/lib/trades/calendar.test.ts`

Expected: fail because `src/lib/trades/calendar.ts` does not exist.

- [ ] **Step 3: Implement pure calendar aggregation**

Create `src/lib/trades/calendar.ts` with exported input/output types, `buildPnlCalendar(input)`, `selectedCalendarMonth(calendar, monthNumber)`, US market date formatting through `Intl.DateTimeFormat` with `America/New_York`, money rounding, month grid generation, day totals, month totals, and weekly totals.

- [ ] **Step 4: Run aggregation tests to verify GREEN**

Run: `npm test -- src/lib/trades/calendar.test.ts`

Expected: pass.

- [ ] **Step 5: Commit aggregation**

Run:

```bash
git add src/lib/trades/calendar.ts src/lib/trades/calendar.test.ts
git commit -m "feat: add pnl calendar aggregation"
```

---

### Task 2: Calendar Data Loader

**Files:**
- Modify: `src/lib/app-data.ts`
- Test: `src/lib/app-data.test.ts`

- [ ] **Step 1: Write failing loader test**

Add a `getPnlCalendarData` test to `src/lib/app-data.test.ts` that mocks `trades` and `trade_stop_groups`, verifies the loader queries the current-year window, attaches stop groups to open trades, and returns April day/month totals.

- [ ] **Step 2: Run loader test to verify RED**

Run: `npm test -- src/lib/app-data.test.ts -t "getPnlCalendarData"`

Expected: fail because `getPnlCalendarData` is not exported.

- [ ] **Step 3: Implement loader**

Add `getPnlCalendarData(userId, options)` to `src/lib/app-data.ts`. It should use `createSupabaseServerClient()`, query `trades` for current-year `opened_at` range, load `trade_stop_groups` for open trade IDs through existing `loadStopGroupRows`, map rows to `PnlCalendarTradeInput`, and call `buildPnlCalendar`.

- [ ] **Step 4: Run loader test to verify GREEN**

Run: `npm test -- src/lib/app-data.test.ts -t "getPnlCalendarData"`

Expected: pass.

- [ ] **Step 5: Commit loader**

Run:

```bash
git add src/lib/app-data.ts src/lib/app-data.test.ts
git commit -m "feat: load pnl calendar data"
```

---

### Task 3: Calendar View Component

**Files:**
- Create: `src/components/pnl-calendar-view.tsx`
- Test: `src/components/pnl-calendar-view.test.tsx`

- [ ] **Step 1: Write failing component tests**

Create tests that render `PnlCalendarView` with a small fixture from `buildPnlCalendar`, assert all twelve month links exist, selected April heading appears, day cells include P&L/trade count, and links use `/calendar?month=4`.

- [ ] **Step 2: Run component tests to verify RED**

Run: `npm test -- src/components/pnl-calendar-view.test.tsx`

Expected: fail because `PnlCalendarView` does not exist.

- [ ] **Step 3: Implement component**

Create a stateless server-compatible component that renders month tiles and the selected month grid. Use normal `<Link>` elements for month selection, existing `formatMoney`, fixed grid dimensions, and restrained existing app colors.

- [ ] **Step 4: Run component tests to verify GREEN**

Run: `npm test -- src/components/pnl-calendar-view.test.tsx`

Expected: pass.

- [ ] **Step 5: Commit component**

Run:

```bash
git add src/components/pnl-calendar-view.tsx src/components/pnl-calendar-view.test.tsx
git commit -m "feat: add pnl calendar view"
```

---

### Task 4: App Route And Navigation

**Files:**
- Create: `src/app/calendar/page.tsx`
- Modify: `src/components/app-shell.tsx`

- [ ] **Step 1: Add route and navigation**

Create `/calendar/page.tsx` as a dynamic server page. Require the user, await `searchParams`, parse the selected month, call `getPnlCalendarData`, and render `PnlCalendarView` in `AppShell`. Add a Calendar item to `AppShell` using `CalendarDays` from `lucide-react`.

- [ ] **Step 2: Run targeted tests**

Run: `npm test -- src/lib/trades/calendar.test.ts src/lib/app-data.test.ts src/components/pnl-calendar-view.test.tsx`

Expected: pass.

- [ ] **Step 3: Commit route**

Run:

```bash
git add src/app/calendar/page.tsx src/components/app-shell.tsx
git commit -m "feat: add pnl calendar page"
```

---

### Task 5: Full Verification And Visual Check

**Files:**
- No planned code changes.

- [ ] **Step 1: Run full test suite**

Run: `npm test`

Expected: pass.

- [ ] **Step 2: Run lint**

Run: `npm run lint`

Expected: pass.

- [ ] **Step 3: Run production build**

Run: `npm run build`

Expected: pass.

- [ ] **Step 4: Start local app and inspect `/calendar`**

Run: `npm run dev`

Open `/calendar`. If auth blocks visual inspection, record that limitation and use build/test evidence. If the page loads, capture a screenshot for PR notes.

- [ ] **Step 5: Final git status**

Run: `git status --short --branch`

Expected: only intentional committed changes plus pre-existing untracked local folders.
