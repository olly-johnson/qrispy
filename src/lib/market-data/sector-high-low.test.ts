import { describe, expect, it } from "vitest";

import {
  buildHighLowBoard,
  displayIndustryName,
  displaySectorName,
  sectorFilterOptions,
} from "./sector-high-low";
import {
  buildSectorBreadthSnapshot,
  type HistoricalBreadthMetrics,
} from "./sector-breadth";
import type { NormalizedMarketSnapshot } from "./market-universe";
import type { SectorName, StockClassification } from "./sector-classifications";

const historicalMetrics: HistoricalBreadthMetrics = {
  down13In34Days: null,
  historyEndDate: null,
  isStale: false,
  ratio10Day: null,
  ratio5Day: null,
  t2108: null,
  t2108Covered: 0,
  up13In34Days: null,
};

describe("market taxonomy labels", () => {
  it("uses the sector names from the reference board", () => {
    expect(sectorFilterOptions()).toEqual([
      "All sectors",
      "Technology",
      "Healthcare",
      "Financial Services",
      "Consumer Cyclical",
      "Communication Services",
      "Industrials",
      "Consumer Defensive",
      "Energy",
      "Real Estate",
      "Basic Materials",
      "Utilities",
      "Ungrouped",
    ]);
    expect(displaySectorName("Information Technology")).toBe("Technology");
    expect(displaySectorName("Health Care")).toBe("Healthcare");
    expect(displaySectorName("Financials")).toBe("Financial Services");
  });

  it("normalizes SIC descriptions to the industry names used by the board", () => {
    expect(displayIndustryName("SERVICES-PREPACKAGED SOFTWARE")).toBe(
      "Software - Application",
    );
    expect(displayIndustryName("SEMICONDUCTORS & RELATED DEVICES")).toBe(
      "Semiconductors",
    );
    expect(displayIndustryName("SURGICAL & MEDICAL INSTRUMENTS & APPARATUS")).toBe(
      "Medical Instruments & Supplies",
    );
    expect(
      displayIndustryName("SERVICES-COMPUTER PROCESSING & DATA PREPARATION"),
    ).toBe("Information Technology Services");
    expect(displayIndustryName("CRUDE PETROLEUM & NATURAL GAS")).toBe(
      "Oil & Gas E&P",
    );
    expect(displayIndustryName("RETAIL-EATING PLACES")).toBe("Restaurants");
  });
});

describe("buildHighLowBoard", () => {
  it("groups four-percent movers by industry and keeps unmapped stocks in Ungrouped", () => {
    const snapshot = buildSectorBreadthSnapshot({
      classifications: [
        classification(
          "APP",
          "Application Co",
          "Information Technology",
          "SERVICES-PREPACKAGED SOFTWARE",
        ),
        classification(
          "APP2",
          "Second Application Co",
          "Information Technology",
          "SERVICES-PREPACKAGED SOFTWARE",
        ),
        classification(
          "CHIP",
          "Chip Co",
          "Information Technology",
          "SEMICONDUCTORS & RELATED DEVICES",
        ),
        classification("BANK", "Bank Co", "Financials", "Commercial Banks"),
      ],
      historicalMetrics,
      loadedAt: "2026-07-30T14:00:00.000Z",
      snapshots: [
        marketSnapshot("APP", 110, 100, 100_000),
        marketSnapshot("APP2", 104, 100, 10_000),
        marketSnapshot("CHIP", 105, 100, 200_000),
        marketSnapshot("BANK", 94, 100, 25_000),
        marketSnapshot("MISS", 92, 100, 20_000),
        marketSnapshot("QUIET", 101, 100, 300_000),
      ],
      stockNames: {
        MISS: "Missing Industries",
        QUIET: "Quiet Co",
      },
      totalCommonStocks: 6,
    });

    const board = buildHighLowBoard(snapshot, "All sectors");

    expect(board.highs.count).toBe(3);
    expect(board.lows.count).toBe(2);
    expect(board.highs.percent).toBe(60);
    expect(board.lows.percent).toBe(40);
    expect(board.highs.groups.map((group) => group.name)).toEqual([
      "Software - Application",
      "Semiconductors",
    ]);
    expect(board.highs.groups.map((group) => group.stocks.length)).toEqual([2, 1]);
    expect(board.lows.groups.map((group) => group.name)).toEqual([
      "Ungrouped",
      "Commercial Banks",
    ]);
    expect(board.lows.groups[0]?.stocks[0]).toEqual(
      expect.objectContaining({
        name: "Missing Industries",
        symbol: "MISS",
        todayPercent: -8,
      }),
    );
  });

  it("filters both columns by the selected display sector", () => {
    const snapshot = buildSectorBreadthSnapshot({
      classifications: [
        classification(
          "APP",
          "Application Co",
          "Information Technology",
          "SERVICES-PREPACKAGED SOFTWARE",
        ),
        classification("BANK", "Bank Co", "Financials", "Commercial Banks"),
      ],
      historicalMetrics,
      loadedAt: "2026-07-30T14:00:00.000Z",
      snapshots: [
        marketSnapshot("APP", 106, 100, 100_000),
        marketSnapshot("BANK", 94, 100, 25_000),
      ],
      totalCommonStocks: 2,
    });

    const board = buildHighLowBoard(snapshot, "Technology");

    expect(board.highs.count).toBe(1);
    expect(board.lows.count).toBe(0);
    expect(board.highs.groups[0]?.sector).toBe("Technology");
  });
});

function classification(
  ticker: string,
  name: string,
  sector: SectorName,
  industry: string,
): StockClassification {
  return {
    industry,
    name,
    sector,
    source: "sic-derived",
    ticker,
  };
}

function marketSnapshot(
  symbol: string,
  price: number,
  previousClose: number,
  volume: number,
): NormalizedMarketSnapshot {
  return {
    lastUpdatedAt: "2026-07-30T14:00:00.000Z",
    price,
    previousClose,
    symbol,
    volume,
  };
}
