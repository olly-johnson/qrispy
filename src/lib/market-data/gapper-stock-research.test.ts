import { describe, expect, it, vi } from "vitest";

import {
  createGeminiStockResearchProvider,
  researchGappersWithGemini,
  type GeminiTickerResearch,
} from "./gapper-stock-research";

describe("createGeminiStockResearchProvider", () => {
  it("sends each ticker through Gemini search with the stock-research quality contract", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          steps: [
            { type: "google_search_call" },
            {
              content: [{ text: JSON.stringify(verifiedResearch()), type: "text" }],
              type: "model_output",
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const provider = createGeminiStockResearchProvider({
      apiKey: "gemini-key",
      fetcher,
    });

    await expect(
      provider.research({
        activeVolume: 3_700_000,
        companyName: "Freightos Limited",
        gapPercent: 25.9,
        previousClose: 1.35,
        previousCloseAt: "2026-08-14T20:00:00.000Z",
        price: 1.7,
        symbol: "CRGO",
      }),
    ).resolves.toEqual(verifiedResearch());

    const [url, init] = fetcher.mock.calls[0];
    const body = JSON.parse(init.body);

    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    expect(init.headers).toMatchObject({
      "Api-Revision": "2026-05-20",
      "x-goog-api-key": "gemini-key",
    });
    expect(body.model).toBe("gemini-3.6-flash");
    expect(body.tools).toEqual([
      { search_types: ["web_search"], type: "google_search" },
      { type: "url_context" },
    ]);
    expect(body.response_format).toMatchObject({
      mime_type: "application/json",
      type: "text",
    });
    expect(body.response_format.schema.properties.researchStatus.enum).toEqual([
      "verified_news",
      "no_verified_news",
      "inconclusive",
    ]);
    expect(body.system_instruction).toContain("Never invent a number");
    expect(body.system_instruction).toContain("company investor-relations");
    expect(body.system_instruction).toContain("same fiscal quarter");
    expect(body.system_instruction).toContain("analyst estimates as company guidance");
    expect(body.system_instruction).toContain("N/A");
    expect(body.input).toContain("CRGO");
    expect(body.input).toContain("Freightos Limited");
    expect(body.input).toContain("3,700,000");
    expect(body.input).toContain("2026-08-14T20:00:00.000Z");
  });

  it("rejects malformed structured output instead of guessing", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          steps: [
            {
              content: [{ text: JSON.stringify({ headline: "Unsupported" }), type: "text" }],
              type: "model_output",
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const provider = createGeminiStockResearchProvider({
      apiKey: "gemini-key",
      fetcher,
    });

    await expect(
      provider.research({
        activeVolume: 100_000,
        companyName: "Acme",
        gapPercent: 10,
        previousClose: 1,
        previousCloseAt: "2026-08-14T20:00:00.000Z",
        price: 1.1,
        symbol: "ACME",
      }),
    ).rejects.toThrow("Gemini stock research response was incomplete");
  });
});

describe("researchGappersWithGemini", () => {
  it("researches a ticker even when no upstream news provider found an article", async () => {
    const provider = {
      research: vi.fn(async () => verifiedResearch()),
    };

    const results = await researchGappersWithGemini({
      provider,
      requests: [request()],
    });

    expect(provider.research).toHaveBeenCalledWith(request());
    expect(results).toEqual([
      expect.objectContaining({
        caution: "The move is amplified by micro-cap liquidity.",
        companyName: "Freightos Limited",
        interpretation: "Fundamentally positive earnings reaction.",
        sourceLayer: "web",
        status: "success",
        symbol: "CRGO",
      }),
    ]);
    expect(results[0]).toMatchObject({
      sources: [
        {
          layer: "web",
          title: "Freightos reports Q2 2026 results",
          url: "https://example.com/crgo-q2",
        },
      ],
    });
  });

  it("keeps inconclusive research distinct from verified no-news", async () => {
    const provider = {
      research: vi
        .fn()
        .mockResolvedValueOnce({
          ...emptyResearch(),
          message: "Search completed and found no material post-close catalyst.",
          researchStatus: "no_verified_news",
        })
        .mockResolvedValueOnce({
          ...emptyResearch(),
          message: "The primary release could not be opened.",
          researchStatus: "inconclusive",
        }),
    };

    await expect(
      researchGappersWithGemini({
        provider,
        requests: [request("NONE"), request("MAYBE")],
      }),
    ).resolves.toEqual([
      {
        message: "Search completed and found no material post-close catalyst.",
        sourceLayer: "none",
        status: "no_news",
        symbol: "NONE",
      },
      {
        message: "The primary release could not be opened.",
        sourceLayer: "none",
        status: "inconclusive",
        symbol: "MAYBE",
      },
    ]);
  });
});

function request(symbol = "CRGO") {
  return {
    activeVolume: 3_700_000,
    companyName: "Freightos Limited",
    gapPercent: 25.9,
    previousClose: 1.35,
    previousCloseAt: "2026-08-14T20:00:00.000Z",
    price: 1.7,
    symbol,
  };
}

function verifiedResearch(): GeminiTickerResearch {
  return {
    catalysts: [
      {
        sourceIds: ["source-1"],
        summary: "Freightos reported stronger-than-expected Q2 revenue.",
        type: "Earnings",
      },
    ],
    caution: "The move is amplified by micro-cap liquidity.",
    companyName: "Freightos Limited",
    confidence: "high",
    earnings: {
      adjustedEps: { actual: -0.04, estimate: null, priorYear: -0.05 },
      revenue: { actual: 7_691_000, estimate: 7_445_000, priorYear: 7_467_000 },
    },
    earningsPeriod: {
      fiscalQuarter: "Q2",
      fiscalYear: "2026",
      releaseDate: "2026-08-17",
    },
    exchange: "NASDAQ",
    fullYearGuidance: {
      eps: { high: null, low: null, priorYear: null, value: null },
      revenue: { high: 31_000_000, low: 30_400_000, priorYear: 29_500_000, value: null },
      status: "reported",
    },
    headline: "CRGO is surging on strong Q2 results.",
    interpretation: "Fundamentally positive earnings reaction.",
    message: "Verified post-close earnings catalyst.",
    nextQuarterGuidance: {
      eps: { high: null, low: null, priorYear: null, value: null },
      revenue: { high: 7_800_000, low: 7_700_000, priorYear: 7_650_000, value: null },
      status: "reported",
    },
    notableNews: ["Transactions increased 15% to 458,000."],
    researchStatus: "verified_news",
    retrievedAtUtc: "2026-08-17T18:25:00.000Z",
    sources: [
      {
        id: "source-1",
        publishedUtc: "2026-08-17T11:00:00.000Z",
        publisher: "Freightos",
        snippet: "Supports Q2 adjusted EPS, revenue and guidance.",
        title: "Freightos reports Q2 2026 results",
        type: "company_release",
        url: "https://example.com/crgo-q2",
      },
    ],
  };
}

function emptyResearch(): GeminiTickerResearch {
  return {
    catalysts: [],
    caution: null,
    companyName: "Acme",
    confidence: "low",
    earnings: {
      adjustedEps: { actual: null, estimate: null, priorYear: null },
      revenue: { actual: null, estimate: null, priorYear: null },
    },
    earningsPeriod: {
      fiscalQuarter: null,
      fiscalYear: null,
      releaseDate: null,
    },
    exchange: null,
    fullYearGuidance: emptyGuidance(),
    headline: "No verified current catalyst.",
    interpretation: null,
    message: "No verified current catalyst.",
    nextQuarterGuidance: emptyGuidance(),
    notableNews: [],
    researchStatus: "no_verified_news",
    retrievedAtUtc: "2026-08-17T18:25:00.000Z",
    sources: [],
  };
}

function emptyGuidance() {
  return {
    eps: { high: null, low: null, priorYear: null, value: null },
    revenue: { high: null, low: null, priorYear: null, value: null },
    status: "not_applicable" as const,
  };
}
