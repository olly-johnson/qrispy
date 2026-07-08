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
});
