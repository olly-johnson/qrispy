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
          openedAt: "2026-04-01T03:30:00.000Z",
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

  it("keeps separate trade entries for the selected day", () => {
    const calendar = buildPnlCalendar({
      now: new Date("2026-07-08T12:00:00.000Z"),
      selectedDay: "2026-04-06",
      trades: [
        {
          href: "/trades/groups/group-1",
          id: "car-long",
          symbol: "CAR",
          status: "CLOSED",
          openedAt: "2026-04-06T14:30:00.000Z",
          realizedPnl: 25,
          stopGroups: [],
          targetKind: "group",
        },
        {
          href: "/trades/groups/group-1",
          id: "car-short",
          symbol: "CAR",
          status: "CLOSED",
          openedAt: "2026-04-06T15:30:00.000Z",
          realizedPnl: -10,
          stopGroups: [],
          targetKind: "group",
        },
      ],
    });
    const day = selectedCalendarMonth(calendar, 4).weeks[1].days[1];

    expect(calendar.selectedDay).toBe("2026-04-06");
    expect(day.trades).toEqual([
      {
        href: "/trades/groups/group-1",
        id: "car-long",
        pnl: 25,
        status: "CLOSED",
        symbol: "CAR",
        targetKind: "group",
      },
      {
        href: "/trades/groups/group-1",
        id: "car-short",
        pnl: -10,
        status: "CLOSED",
        symbol: "CAR",
        targetKind: "group",
      },
    ]);
  });

  it("attaches compact breadth data to matching market dates", () => {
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
      trades: [],
    });
    const day = selectedCalendarMonth(calendar, 4).weeks[1].days[1];

    expect(day.breadth).toEqual({
      date: "2026-04-06",
      down13In34Days: 90,
      down4Percent: 12,
      ratio5Day: 1.7,
      up13In34Days: 180,
      up4Percent: 36,
    });
    expect(calendar.days["2026-04-06"].breadth).toEqual(day.breadth);
  });
});
