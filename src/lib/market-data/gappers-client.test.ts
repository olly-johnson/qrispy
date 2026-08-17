import { describe, expect, it } from "vitest";

import {
  buildGappersSummaryRequests,
  clearGappersNewsSummaryCache,
  formatGappersSummaryEarningsLines,
  getCachedGappersSummaryResults,
  hasGappersSummaryEarningsOrGuidance,
  getLastGappersSummaryResults,
  DEFAULT_GAPPERS_FILTERS,
  filterGappersRows,
  parseGappersFiltersSearchParams,
  saveLastGappersSummaryResults,
  saveGappersSummaryResults,
  serializeGappersFiltersSearchParams,
} from "./gappers-client";
import type { GappersNewsSummaryResult } from "./gappers-client";
import type { GappersRow } from "./gappers";

describe("filterGappersRows", () => {
  it("uses default price, gap, dollar volume, and type filters", () => {
    expect(
      filterGappersRows(
        [
          row("ACME", "Stock", 1, 6, 100_000),
          row("LOWP", "Stock", 0.5, 20, 200_000),
          row("LOWG", "Stock", 4, 5.9, 200_000),
          row("LOWD", "ETF", 4, 8, 99_999),
          row("IETF", "ETF", 4, 8, 250_000),
        ],
        DEFAULT_GAPPERS_FILTERS,
      ).map((item) => item.symbol),
    ).toEqual(["ACME", "IETF"]);
  });

  it("can hide stocks or ETFs independently", () => {
    const rows = [row("ACME", "Stock", 1, 6, 100_000), row("IETF", "ETF", 4, 8, 250_000)];

    expect(
      filterGappersRows(rows, {
        ...DEFAULT_GAPPERS_FILTERS,
        includeEtfs: false,
      }).map((item) => item.symbol),
    ).toEqual(["ACME"]);

    expect(
      filterGappersRows(rows, {
        ...DEFAULT_GAPPERS_FILTERS,
        includeStocks: false,
      }).map((item) => item.symbol),
    ).toEqual(["IETF"]);
  });
});

describe("buildGappersSummaryRequests", () => {
  it("builds summary API rows for selected visible symbols", () => {
    const rows = [
      row("ACME", "Stock", 1, 6, 100_000),
      row("IETF", "ETF", 4, 8, 250_000),
    ];

    expect(
      buildGappersSummaryRequests(rows, new Set(["IETF", "MISS"])),
    ).toEqual([
      {
        activeVolume: 10_000,
        companyName: "IETF",
        gapPercent: 8,
        previousClose: 1,
        previousCloseAt: "2026-06-03T20:00:00.000Z",
        price: 4,
        symbol: "IETF",
      },
    ]);
  });
});

describe("gappers search params", () => {
  it("parses numeric and type criteria from search params", () => {
    expect(
      parseGappersFiltersSearchParams({
        includeEtfs: "false",
        includeStocks: "true",
        minDollarVolume: "250000",
        minGapPercent: "3.5",
        minPrice: "0.1",
      }),
    ).toEqual({
      includeEtfs: false,
      includeStocks: true,
      minDollarVolume: 250_000,
      minGapPercent: 3.5,
      minPrice: 0.1,
    });
  });

  it("serializes criteria so URL changes can refresh server results", () => {
    expect(
      serializeGappersFiltersSearchParams({
        includeEtfs: false,
        includeStocks: true,
        minDollarVolume: 250_000,
        minGapPercent: 3.5,
        minPrice: 0.1,
      }).toString(),
    ).toBe(
      "minPrice=0.1&minGapPercent=3.5&minDollarVolume=250000&includeStocks=true&includeEtfs=false",
    );
  });
});

describe("gapper summary cache", () => {
  it("restores structured summary results for matching request/provider/model", () => {
    const storage = new MemoryStorage();
    const requests = [
      {
        previousCloseAt: "2026-06-15T20:00:00.000Z",
        symbol: "ACME",
      },
    ];
    const results = [structuredResult()];

    saveGappersSummaryResults({
      model: "gpt-4o-mini",
      now: 1_000,
      provider: "openai",
      requests,
      results,
      storage,
    });

    expect(
      getCachedGappersSummaryResults({
        maxAgeMs: 60_000,
        model: "gpt-4o-mini",
        now: 2_000,
        provider: "openai",
        requests,
        storage,
      }),
    ).toEqual({ cachedResults: results, missingRequests: [] });
  });

  it("hides earnings when every earnings and guidance field is empty", () => {
    expect(hasGappersSummaryEarningsOrGuidance(structuredResult())).toBe(false);
  });

  it("shows earnings when an EPS, revenue, or guidance field is present", () => {
    expect(
      hasGappersSummaryEarningsOrGuidance({
        ...structuredResult(),
        earnings: {
          adjustedEps: { actual: 1.2, estimate: 1.1, priorYear: 0.9 },
          revenue: { actual: null, estimate: null, priorYear: null },
        },
      }),
    ).toBe(true);
  });

  it("shows the earnings block when research confirms guidance was not reported", () => {
    expect(
      hasGappersSummaryEarningsOrGuidance({
        ...structuredResult(),
        nextQuarterGuidance: {
          ...structuredResult().nextQuarterGuidance,
          status: "not_reported",
        },
      }),
    ).toBe(true);
  });

  it("formats earnings and guidance as actual, YoY percent, and beat percent lines", () => {
    expect(
      formatGappersSummaryEarningsLines({
        ...structuredResult(),
        earnings: {
          adjustedEps: { actual: 25.11, estimate: 20.2, priorYear: 1.91 },
          revenue: {
            actual: 41_460_000_000,
            estimate: 35_820_000_000,
            priorYear: 9_300_000_000,
          },
        },
        fullYearGuidance: {
          eps: { high: null, low: null, priorYear: null, value: null },
          revenue: { high: null, low: null, priorYear: null, value: null },
          status: "not_reported",
        },
        nextQuarterGuidance: {
          eps: { high: 28.5, low: 28.38, priorYear: 2.78, value: null },
          revenue: {
            high: 50_500_000_000,
            low: 49_500_000_000,
            priorYear: 11_310_000_000,
            value: null,
          },
          status: "reported",
        },
      }),
    ).toEqual([
      "Adjusted EPS $25.11 / YoY 1215% / Beat 24.3%",
      "Rev $41.46B / YoY 346% / Beat 15.7%",
      "Guidance Next Quarter: EPS $28.38–$28.50 / YoY 923% / Rev $49.5B–$50.5B / YoY 342%",
      "Full Year Guidance: Not reported",
    ]);
  });

  it("shows point guidance without requiring a prior-year comparison", () => {
    expect(
      formatGappersSummaryEarningsLines({
        ...structuredResult(),
        fullYearGuidance: {
          eps: { high: null, low: null, priorYear: null, value: null },
          revenue: {
            high: null,
            low: null,
            priorYear: null,
            value: 200_000_000_000,
          },
          status: "reported",
        },
        nextQuarterGuidance: {
          eps: { high: null, low: null, priorYear: null, value: 1.25 },
          revenue: { high: null, low: null, priorYear: null, value: null },
          status: "reported",
        },
      }).slice(2),
    ).toEqual([
      "Guidance Next Quarter: EPS $1.25 / YoY N/A / Rev N/A",
      "Full Year Guidance: EPS N/A / Rev $200B / YoY N/A",
    ]);
  });

  it("renders every unavailable earnings value as N/A", () => {
    expect(formatGappersSummaryEarningsLines(structuredResult())).toEqual([
      "Adjusted EPS N/A / YoY N/A / Beat N/A",
      "Rev N/A / YoY N/A / Beat N/A",
      "Guidance Next Quarter: Not applicable",
      "Full Year Guidance: Not applicable",
    ]);
  });

  it("matches the verified CRGO earnings snapshot units and calculations", () => {
    expect(
      formatGappersSummaryEarningsLines({
        ...structuredResult(),
        earnings: {
          adjustedEps: { actual: -0.04, estimate: null, priorYear: -0.05 },
          revenue: {
            actual: 7_691_000,
            estimate: 7_445_000,
            priorYear: 7_467_000,
          },
        },
        fullYearGuidance: {
          eps: { high: null, low: null, priorYear: null, value: null },
          revenue: {
            high: 31_000_000,
            low: 30_400_000,
            priorYear: 29_500_000,
            value: null,
          },
          status: "reported",
        },
        nextQuarterGuidance: {
          eps: { high: null, low: null, priorYear: null, value: null },
          revenue: {
            high: 7_800_000,
            low: 7_700_000,
            priorYear: 7_650_000,
            value: null,
          },
          status: "reported",
        },
      }),
    ).toEqual([
      "Adjusted EPS -$0.04 / YoY 20% / Beat N/A",
      "Rev $7.691M / YoY 3% / Beat 3.3%",
      "Guidance Next Quarter: EPS N/A / Rev $7.7M–$7.8M / YoY 1%",
      "Full Year Guidance: EPS N/A / Rev $30.4M–$31M / YoY 4%",
    ]);
  });

  it("clears saved summaries and the last displayed results without affecting other storage", () => {
    const storage = new MemoryStorage();
    const requests = [
      {
        previousCloseAt: "2026-06-18T20:00:00.000Z",
        symbol: "STI",
      },
    ];
    const results = [
      {
        message: "No Massive news found after previous close.",
        status: "no_news" as const,
        symbol: "STI",
      },
    ];

    saveGappersSummaryResults({
      model: "gpt-4o-mini",
      now: 1_000,
      provider: "openai",
      requests,
      results,
      storage,
    });
    saveLastGappersSummaryResults({ now: 1_000, results, storage });
    storage.setItem("qrispy:unrelated", "keep");

    clearGappersNewsSummaryCache({ storage });

    expect(
      getCachedGappersSummaryResults({
        maxAgeMs: 60_000,
        model: "gpt-4o-mini",
        now: 2_000,
        provider: "openai",
        requests,
        storage,
      }),
    ).toEqual({ cachedResults: [], missingRequests: requests });
    expect(
      getLastGappersSummaryResults({
        maxAgeMs: 60_000,
        now: 2_000,
        storage,
      }),
    ).toEqual([]);
    expect(storage.getItem("qrispy:unrelated")).toBe("keep");
  });

  it("restores fresh summary results for matching request/provider/model", () => {
    const storage = new MemoryStorage();
    const requests = [
      {
        previousCloseAt: "2026-06-05T20:00:00.000Z",
        symbol: "STI",
      },
    ];
    const results = [
      {
        message: "No Massive news found after previous close.",
        status: "no_news" as const,
        symbol: "STI",
      },
    ];

    saveGappersSummaryResults({
      model: "gpt-4o-mini",
      now: 1000,
      provider: "openai",
      requests,
      results,
      storage,
    });

    expect(
      getCachedGappersSummaryResults({
        maxAgeMs: 60_000,
        model: "gpt-4o-mini",
        now: 2000,
        provider: "openai",
        requests,
        storage,
      }),
    ).toEqual({
      cachedResults: results,
      missingRequests: [],
    });
  });

  it("does not restore summaries cached under the previous source contract", () => {
    const storage = new MemoryStorage();
    const requests = [
      {
        previousCloseAt: "2026-06-15T20:00:00.000Z",
        symbol: "ACME",
      },
    ];
    const result = {
      message:
        "No Massive, Marketaux, OpenAI web, or Grok context found after previous close.",
      sourceLayer: "none" as const,
      status: "no_news" as const,
      symbol: "ACME",
    };

    storage.setItem(
      "qrispy:gapper-news-summary:v5:openai:gpt-4o-mini:ACME:2026-06-15T20:00:00.000Z",
      JSON.stringify({ result, savedAt: 1000 }),
    );

    expect(
      getCachedGappersSummaryResults({
        maxAgeMs: 60_000,
        model: "gpt-4o-mini",
        now: 2000,
        provider: "openai",
        requests,
        storage,
      }),
    ).toEqual({ cachedResults: [], missingRequests: requests });
  });

  it("returns expired or unmatched summary requests as missing", () => {
    const storage = new MemoryStorage();
    const requests = [
      {
        previousCloseAt: "2026-06-05T20:00:00.000Z",
        symbol: "STI",
      },
    ];

    saveGappersSummaryResults({
      model: "gpt-4o-mini",
      now: 1000,
      provider: "openai",
      requests,
      results: [
        {
          message: "No Massive news found after previous close.",
          status: "no_news",
          symbol: "STI",
        },
      ],
      storage,
    });

    expect(
      getCachedGappersSummaryResults({
        maxAgeMs: 60_000,
        model: "gpt-4o-mini",
        now: 70_001,
        provider: "openai",
        requests,
        storage,
      }),
    ).toEqual({
      cachedResults: [],
      missingRequests: requests,
    });

    expect(
      getCachedGappersSummaryResults({
        maxAgeMs: 60_000,
        model: "gpt-4o-2024-08-06",
        now: 2000,
        provider: "openai",
        requests,
        storage,
      }),
    ).toEqual({
      cachedResults: [],
      missingRequests: requests,
    });
  });

  it("expires cached summaries when a trading-day premarket session opens", () => {
    const storage = new MemoryStorage();
    const requests = [
      {
        previousCloseAt: "2026-06-17T20:00:00.000Z",
        symbol: "STI",
      },
    ];

    saveGappersSummaryResults({
      model: "gpt-4o-mini",
      now: Date.parse("2026-06-18T07:45:00.000Z"),
      provider: "openai",
      requests,
      results: [
        {
          message: "No Massive news found after previous close.",
          status: "no_news",
          symbol: "STI",
        },
      ],
      storage,
    });

    expect(
      getCachedGappersSummaryResults({
        maxAgeMs: 7 * 24 * 60 * 60 * 1000,
        model: "gpt-4o-mini",
        now: Date.parse("2026-06-18T07:59:59.000Z"),
        provider: "openai",
        requests,
        storage,
      }).cachedResults.map((result) => result.symbol),
    ).toEqual(["STI"]);

    expect(
      getCachedGappersSummaryResults({
        maxAgeMs: 7 * 24 * 60 * 60 * 1000,
        model: "gpt-4o-mini",
        now: Date.parse("2026-06-18T08:00:00.000Z"),
        provider: "openai",
        requests,
        storage,
      }),
    ).toEqual({
      cachedResults: [],
      missingRequests: requests,
    });
  });

  it("does not reset cached summaries at 4:00 AM ET on market holidays or weekends", () => {
    const storage = new MemoryStorage();
    const requests = [
      {
        previousCloseAt: "2026-06-18T20:00:00.000Z",
        symbol: "STI",
      },
    ];
    const results = [
      {
        message: "No Massive news found after previous close.",
        status: "no_news" as const,
        symbol: "STI",
      },
    ];

    saveGappersSummaryResults({
      model: "gpt-4o-mini",
      now: Date.parse("2026-06-18T20:00:00.000Z"),
      provider: "openai",
      requests,
      results,
      storage,
    });

    for (const now of [
      "2026-06-19T08:30:00.000Z",
      "2026-06-20T08:30:00.000Z",
    ]) {
      expect(
        getCachedGappersSummaryResults({
          maxAgeMs: 7 * 24 * 60 * 60 * 1000,
          model: "gpt-4o-mini",
          now: Date.parse(now),
          provider: "openai",
          requests,
          storage,
        }),
      ).toEqual({
        cachedResults: results,
        missingRequests: [],
      });
    }

    expect(
      getCachedGappersSummaryResults({
        maxAgeMs: 7 * 24 * 60 * 60 * 1000,
        model: "gpt-4o-mini",
        now: Date.parse("2026-06-22T08:00:00.000Z"),
        provider: "openai",
        requests,
        storage,
      }),
    ).toEqual({
      cachedResults: [],
      missingRequests: requests,
    });
  });

  it("restores the last displayed summary results while they are fresh", () => {
    const storage = new MemoryStorage();
    const results = [
      {
        message: "No Massive news found after previous close.",
        status: "no_news" as const,
        symbol: "STI",
      },
    ];

    saveLastGappersSummaryResults({ now: 1000, results, storage });

    expect(
      getLastGappersSummaryResults({
        maxAgeMs: 60_000,
        now: 2000,
        storage,
      }),
    ).toEqual(results);
    expect(
      getLastGappersSummaryResults({
        maxAgeMs: 60_000,
        now: 70_001,
        storage,
      }),
    ).toEqual([]);
  });

  it("expires the last displayed summary results when a trading-day premarket session opens", () => {
    const storage = new MemoryStorage();
    const results = [
      {
        message: "No Massive news found after previous close.",
        status: "no_news" as const,
        symbol: "STI",
      },
    ];

    saveLastGappersSummaryResults({
      now: Date.parse("2026-06-18T20:00:00.000Z"),
      results,
      storage,
    });

    expect(
      getLastGappersSummaryResults({
        maxAgeMs: 7 * 24 * 60 * 60 * 1000,
        now: Date.parse("2026-06-19T08:30:00.000Z"),
        storage,
      }),
    ).toEqual(results);
    expect(
      getLastGappersSummaryResults({
        maxAgeMs: 7 * 24 * 60 * 60 * 1000,
        now: Date.parse("2026-06-22T08:00:00.000Z"),
        storage,
      }),
    ).toEqual([]);
  });
});

function structuredResult(): Extract<
  GappersNewsSummaryResult,
  { status: "success" }
> {
  return {
    catalysts: [{ summary: "Moving with NVDA earnings.", type: "Sympathy" }],
    confidence: "medium",
    earnings: {
      adjustedEps: { actual: null, estimate: null, priorYear: null },
      revenue: { actual: null, estimate: null, priorYear: null },
    },
    fullYearGuidance: {
      eps: { high: null, low: null, priorYear: null, value: null },
      revenue: { high: null, low: null, priorYear: null, value: null },
      status: "not_applicable",
    },
    headline: "ACME is gapping up with AI peers.",
    nextQuarterGuidance: {
      eps: { high: null, low: null, priorYear: null, value: null },
      revenue: { high: null, low: null, priorYear: null, value: null },
      status: "not_applicable",
    },
    notableNews: [],
    sourceLayer: "web",
    sources: [
      {
        id: "web:1",
        layer: "web",
        publishedUtc: null,
        publisher: "Example",
        snippet: "AI peers are moving.",
        title: "AI peers rally",
        url: "https://example.com/ai",
      },
    ],
    status: "success",
    symbol: "ACME",
  };
}

function row(
  symbol: string,
  securityType: GappersRow["securityType"],
  price: number,
  gapPercent: number,
  activeDollarVolume: number,
): GappersRow {
  return {
    activeDollarVolume,
    activeVolume: 10_000,
    gapPercent,
    lastUpdatedAt: null,
    name: symbol,
    previousClose: 1,
    previousCloseAt: "2026-06-03T20:00:00.000Z",
    price,
    securityType,
    symbol,
  };
}

class MemoryStorage {
  private readonly values = new Map<string, string>();

  get length() {
    return this.values.size;
  }

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  key(index: number) {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string) {
    this.values.delete(key);
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}
