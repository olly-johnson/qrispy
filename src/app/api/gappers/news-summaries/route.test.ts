import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  createGeminiStockResearchProvider: vi.fn(),
  getCurrentUser: vi.fn(),
  getGeminiStockResearchConfig: vi.fn(),
  researchGappersWithGemini: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));

vi.mock("@/lib/env", () => ({
  getGeminiStockResearchConfig: mocks.getGeminiStockResearchConfig,
}));

vi.mock("@/lib/market-data/gapper-stock-research", () => ({
  createGeminiStockResearchProvider: mocks.createGeminiStockResearchProvider,
  researchGappersWithGemini: mocks.researchGappersWithGemini,
}));

describe("POST /api/gappers/news-summaries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentUser.mockResolvedValue({
      email: "owner@example.com",
      id: "user-1",
    });
    mocks.getGeminiStockResearchConfig.mockReturnValue({
      apiKey: "gemini-key",
      model: "gemini-3.6-flash",
    });
    mocks.createGeminiStockResearchProvider.mockReturnValue({
      research: vi.fn(),
    });
    mocks.researchGappersWithGemini.mockResolvedValue([]);
  });

  it("returns JSON when the user is not authenticated", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);

    const response = await post([ticker()]);

    expect(response.status).toBe(401);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      error: "Sign in to research gappers.",
    });
    expect(mocks.researchGappersWithGemini).not.toHaveBeenCalled();
  });

  it("rejects empty selections", async () => {
    const response = await post([]);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Select at least one ticker.",
    });
  });

  it("reports a missing Gemini key", async () => {
    mocks.getGeminiStockResearchConfig.mockReturnValue(null);

    const response = await post([ticker()]);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Gemini API key is not configured for stock research.",
    });
  });

  it("researches every ticker directly with Gemini", async () => {
    const provider = { research: vi.fn() };
    const results = [
      {
        message: "No verified current catalyst.",
        sourceLayer: "none",
        status: "no_news",
        symbol: "ACME",
      },
    ];
    mocks.createGeminiStockResearchProvider.mockReturnValue(provider);
    mocks.researchGappersWithGemini.mockResolvedValue(results);

    const response = await post([ticker()]);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ results });
    expect(mocks.createGeminiStockResearchProvider).toHaveBeenCalledWith({
      apiKey: "gemini-key",
      model: "gemini-3.6-flash",
    });
    expect(mocks.researchGappersWithGemini).toHaveBeenCalledWith({
      provider,
      requests: [ticker()],
    });
  });

  it("rejects incomplete ticker market context", async () => {
    const response = await post([
      {
        previousCloseAt: "2026-08-14T20:00:00.000Z",
        symbol: "ACME",
      },
    ]);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Ticker research requests require current market context.",
    });
  });

  it("returns JSON when Gemini research setup fails", async () => {
    mocks.researchGappersWithGemini.mockRejectedValue(new TypeError("fetch failed"));

    const response = await post([ticker()]);

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: "Unable to research gappers right now. fetch failed",
    });
  });
});

function ticker() {
  return {
    activeVolume: 250_000,
    companyName: "Acme Corp.",
    gapPercent: 12.5,
    previousClose: 4,
    previousCloseAt: "2026-08-14T20:00:00.000Z",
    price: 4.5,
    symbol: "ACME",
  };
}

function post(tickers: unknown[]) {
  return POST(
    new Request("http://localhost/api/gappers/news-summaries", {
      body: JSON.stringify({ tickers }),
      headers: { "content-type": "application/json" },
      method: "POST",
    }),
  );
}
