import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/lib/auth/session", () => ({
  requireUser: vi.fn(async () => ({ email: "test@example.com", id: "user-1" })),
}));

vi.mock("@/lib/app-data", () => ({
  getDashboardData: vi.fn(async () => ({
    positions: [
      {
        id: "position-1",
        symbol: "CAR",
        quantity: 100,
        averagePrice: 10,
        marketValue: 1200,
        stopUnrealizedPnl: -50,
        stopGroups: [
          {
            id: "stop-group-1",
            tradeId: "trade-1",
            entryDate: "2026-07-08",
            direction: "LONG",
            quantity: 100,
            avgEntryPrice: 10,
            stopLossPrice: 9.5,
            stopUnrealizedPnl: -50,
          },
        ],
      },
    ],
  })),
}));

import PositionsPage from "./page";

describe("PositionsPage", () => {
  it("links position rows to the trade stop-loss editor instead of rendering inline stop controls", async () => {
    const html = renderToStaticMarkup(await PositionsPage());

    expect(html).toContain('href="/trades/trade-1"');
    expect(html).toContain("CAR");
    expect(html).not.toContain('name="stopLoss"');
    expect(html).not.toContain("<details");
  });
});
