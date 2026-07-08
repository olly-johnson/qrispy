import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { buildPnlCalendar } from "@/lib/trades/calendar";

import { PnlCalendarView } from "./pnl-calendar-view";

describe("PnlCalendarView", () => {
  it("renders month links and the selected month daily grid", () => {
    const calendar = buildPnlCalendar({
      now: new Date("2026-07-08T12:00:00.000Z"),
      selectedMonth: 4,
      trades: [
        {
          id: "win",
          symbol: "AMD",
          status: "CLOSED",
          openedAt: "2026-04-01T14:30:00.000Z",
          realizedPnl: 166.83,
          stopGroups: [],
        },
        {
          id: "loss",
          symbol: "NVDA",
          status: "CLOSED",
          openedAt: "2026-04-02T14:30:00.000Z",
          realizedPnl: -66.83,
          stopGroups: [],
        },
      ],
    });

    const html = renderToStaticMarkup(<PnlCalendarView calendar={calendar} />);

    expect(html).toContain("2026 P&amp;L Calendar");
    expect(html).toContain('href="/calendar?month=1"');
    expect(html).toContain('href="/calendar?month=12"');
    expect(html).toContain('aria-current="true"');
    expect(html).toContain("April, 2026");
    expect(html).toContain("Monthly P&amp;L:");
    expect(html).toContain("$100");
    expect(html).toContain("Week 1");
    expect(html).toContain("2 trades");
    expect(html).toContain("aria-label=\"2026-04-01 P&amp;L $167, 1 trade\"");
  });

  it("renders selected day trades as separate links", () => {
    const calendar = buildPnlCalendar({
      now: new Date("2026-07-08T12:00:00.000Z"),
      selectedDay: "2026-04-06",
      selectedMonth: 4,
      trades: [
        {
          href: "/trades/open-april",
          id: "open-april",
          symbol: "NVDA",
          status: "OPEN",
          openedAt: "2026-04-06T14:30:00.000Z",
          realizedPnl: null,
          stopGroups: [{ stopUnrealizedPnl: -15 }],
        },
        {
          href: "/trades/groups/group-1",
          id: "grouped-car-long",
          symbol: "CAR",
          status: "CLOSED",
          openedAt: "2026-04-06T14:30:00.000Z",
          realizedPnl: 20,
          stopGroups: [],
          targetKind: "group",
        },
        {
          href: "/trades/groups/group-1",
          id: "grouped-car-short",
          symbol: "CAR",
          status: "CLOSED",
          openedAt: "2026-04-06T15:30:00.000Z",
          realizedPnl: 30,
          stopGroups: [],
          targetKind: "group",
        },
      ],
    });

    const html = renderToStaticMarkup(<PnlCalendarView calendar={calendar} />);

    expect(html).toContain('href="/calendar?month=4&amp;day=2026-04-06"');
    expect(html).toContain('aria-current="date"');
    expect(html).toContain("Trades on 6 Apr");
    expect(html).toContain('href="/trades/open-april"');
    expect(html).toContain("NVDA");
    expect(html).toContain("Stop P&amp;L");
    expect(html.match(/href="\/trades\/groups\/group-1"/g)).toHaveLength(2);
    expect(html.match(/CAR/g)).toHaveLength(2);
    expect(html).toContain("Campaign");
  });

  it("renders compact breadth indicators in day cells and selected day details", () => {
    const calendar = buildPnlCalendar({
      breadthRows: [
        {
          date: "2026-04-06",
          down13In34Days: 90,
          down4Percent: 12,
          ratio5Day: 1.7,
          up13In34Days: 180,
          up4Percent: 36,
        },
      ],
      now: new Date("2026-07-08T12:00:00.000Z"),
      selectedDay: "2026-04-06",
      selectedMonth: 4,
      trades: [],
    });

    const html = renderToStaticMarkup(<PnlCalendarView calendar={calendar} />);

    expect(html).toContain("4% 36/12");
    expect(html).toContain("13% 180/90");
    expect(html).toContain("5d 1.70");
    expect(html).toContain("Breadth");
    expect(html).toContain("4% up/down");
    expect(html).toContain("13% in 34 days");
    expect(html).toContain("5 day ratio");
    expect(html).toContain("1.70:1");
  });
});
