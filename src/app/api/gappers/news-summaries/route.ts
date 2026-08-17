import { getCurrentUser } from "@/lib/auth/session";
import { getGeminiStockResearchConfig } from "@/lib/env";
import {
  createGeminiStockResearchProvider,
  researchGappersWithGemini,
  type GapperStockResearchRequest,
} from "@/lib/market-data/gapper-stock-research";

export const dynamic = "force-dynamic";

type SummaryRequestBody = {
  tickers?: unknown[];
};

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json(
      { error: "Sign in to research gappers." },
      { status: 401 },
    );
  }

  const body = (await request.json()) as SummaryRequestBody;
  const tickers = Array.isArray(body.tickers) ? body.tickers : [];

  if (tickers.length === 0) {
    return Response.json(
      { error: "Select at least one ticker." },
      { status: 400 },
    );
  }

  if (!tickers.every(isTickerResearchRequest)) {
    return Response.json(
      { error: "Ticker research requests require current market context." },
      { status: 400 },
    );
  }

  const configured = getGeminiStockResearchConfig();
  if (!configured) {
    return Response.json(
      { error: "Gemini API key is not configured for stock research." },
      { status: 400 },
    );
  }

  const requests = tickers.map((ticker) => ({
    ...ticker,
    symbol: ticker.symbol.toUpperCase(),
  }));
  const provider = createGeminiStockResearchProvider({
    apiKey: configured.apiKey,
    model: configured.model,
  });

  try {
    const results = await researchGappersWithGemini({ provider, requests });
    return Response.json({ results });
  } catch (error) {
    console.error("[api/gappers/news-summaries] Gemini research failed", error);

    return Response.json(
      { error: `Unable to research gappers right now. ${errorMessage(error)}` },
      { status: 502 },
    );
  }
}

function isTickerResearchRequest(
  value: unknown,
): value is GapperStockResearchRequest {
  if (!value || typeof value !== "object") return false;

  const ticker = value as Record<string, unknown>;

  return (
    isFiniteNumber(ticker.activeVolume) &&
    typeof ticker.companyName === "string" &&
    ticker.companyName.length > 0 &&
    isFiniteNumber(ticker.gapPercent) &&
    isFiniteNumber(ticker.previousClose) &&
    typeof ticker.previousCloseAt === "string" &&
    Number.isFinite(new Date(ticker.previousCloseAt).getTime()) &&
    isFiniteNumber(ticker.price) &&
    typeof ticker.symbol === "string" &&
    ticker.symbol.length > 0
  );
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
