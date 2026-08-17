import type {
  GapperGuidanceMetrics,
  NewsSummaryConfidence,
} from "./gapper-news-summary";
import type { NormalizedGapperNewsSource } from "./gapper-news-sources";

export type GapperStockResearchRequest = {
  activeVolume: number;
  companyName: string;
  gapPercent: number;
  previousClose: number;
  previousCloseAt: string;
  price: number;
  symbol: string;
};

export type GeminiResearchStatus =
  | "inconclusive"
  | "no_verified_news"
  | "verified_news";

export type GeminiTickerResearch = {
  catalysts: Array<{ sourceIds: string[]; summary: string; type: string }>;
  caution: string | null;
  companyName: string | null;
  confidence: NewsSummaryConfidence;
  earnings: {
    adjustedEps: ResearchMetric;
    revenue: ResearchMetric;
  };
  earningsPeriod: {
    fiscalQuarter: string | null;
    fiscalYear: string | null;
    releaseDate: string | null;
  };
  exchange: string | null;
  fullYearGuidance: GapperGuidanceMetrics;
  headline: string;
  interpretation: string | null;
  message: string;
  nextQuarterGuidance: GapperGuidanceMetrics;
  notableNews: string[];
  researchStatus: GeminiResearchStatus;
  retrievedAtUtc: string;
  sources: GeminiResearchSource[];
};

export type GeminiResearchSource = {
  id: string;
  publishedUtc: string | null;
  publisher: string | null;
  snippet: string | null;
  title: string;
  type:
    | "company_filing"
    | "company_release"
    | "consensus"
    | "market_data"
    | "news"
    | "other";
  url: string;
};

export type GeminiStockResearchProvider = {
  research(request: GapperStockResearchRequest): Promise<GeminiTickerResearch>;
};

export type GapperStockResearchResult =
  | {
      catalysts: GeminiTickerResearch["catalysts"];
      caution: string | null;
      companyName: string | null;
      confidence: NewsSummaryConfidence;
      earnings: GeminiTickerResearch["earnings"];
      earningsPeriod: GeminiTickerResearch["earningsPeriod"];
      exchange: string | null;
      fullYearGuidance: GapperGuidanceMetrics;
      headline: string;
      interpretation: string | null;
      nextQuarterGuidance: GapperGuidanceMetrics;
      notableNews: string[];
      retrievedAtUtc: string;
      sourceLayer: "web";
      sources: NormalizedGapperNewsSource[];
      status: "success";
      symbol: string;
    }
  | {
      message: string;
      sourceLayer: "none";
      status: "inconclusive" | "no_news";
      symbol: string;
    }
  | {
      error: string;
      sourceLayer: "none";
      status: "error";
      symbol: string;
    };

type ResearchMetric = {
  actual: number | null;
  estimate: number | null;
  priorYear: number | null;
};

export function createGeminiStockResearchProvider({
  apiKey,
  fetcher = fetch,
  model = "gemini-3.6-flash",
  now = () => new Date(),
}: {
  apiKey: string;
  fetcher?: typeof fetch;
  model?: string;
  now?: () => Date;
}): GeminiStockResearchProvider {
  return {
    async research(request) {
      const response = await fetcher(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        {
          body: JSON.stringify({
            input: buildResearchInput(request, now()),
            model,
            response_format: {
              mime_type: "application/json",
              schema: GEMINI_STOCK_RESEARCH_SCHEMA,
              type: "text",
            },
            system_instruction: STOCK_RESEARCH_SYSTEM_INSTRUCTION,
            tools: [
              { search_types: ["web_search"], type: "google_search" },
              { type: "url_context" },
            ],
          }),
          headers: {
            "Api-Revision": "2026-05-20",
            "content-type": "application/json",
            "x-goog-api-key": apiKey,
          },
          method: "POST",
        },
      );

      if (!response.ok) {
        throw new Error(`Gemini stock research request failed with ${response.status}`);
      }

      const text = extractInteractionText(await response.json());
      if (!text) {
        throw new Error("Gemini stock research response did not include text output");
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error("Gemini stock research response was not valid JSON");
      }

      if (!isCompleteResearch(parsed)) {
        throw new Error("Gemini stock research response was incomplete");
      }

      validateResearchClaims(parsed);
      return parsed;
    },
  };
}

export async function researchGappersWithGemini({
  provider,
  requests,
}: {
  provider: GeminiStockResearchProvider;
  requests: GapperStockResearchRequest[];
}): Promise<GapperStockResearchResult[]> {
  return Promise.all(
    requests.map(async (request) => {
      try {
        const research = await provider.research(request);

        if (research.researchStatus === "no_verified_news") {
          return {
            message: research.message,
            sourceLayer: "none" as const,
            status: "no_news" as const,
            symbol: request.symbol,
          };
        }

        if (
          research.researchStatus === "inconclusive" ||
          research.sources.length === 0
        ) {
          return {
            message:
              research.researchStatus !== "inconclusive" &&
              research.sources.length === 0
                ? "Gemini found a possible catalyst but returned no verifiable source links."
                : research.message,
            sourceLayer: "none" as const,
            status: "inconclusive" as const,
            symbol: request.symbol,
          };
        }

        return {
          catalysts: research.catalysts,
          caution: research.caution,
          companyName: research.companyName,
          confidence: research.confidence,
          earnings: research.earnings,
          earningsPeriod: research.earningsPeriod,
          exchange: research.exchange,
          fullYearGuidance: research.fullYearGuidance,
          headline: research.headline,
          interpretation: research.interpretation,
          nextQuarterGuidance: research.nextQuarterGuidance,
          notableNews: research.notableNews,
          retrievedAtUtc: research.retrievedAtUtc,
          sourceLayer: "web" as const,
          sources: research.sources.map(normalizeResearchSource),
          status: "success" as const,
          symbol: request.symbol,
        };
      } catch (error) {
        return {
          error: error instanceof Error ? error.message : String(error),
          sourceLayer: "none" as const,
          status: "error" as const,
          symbol: request.symbol,
        };
      }
    }),
  );
}

const STOCK_RESEARCH_SYSTEM_INSTRUCTION = `You are a rigorous US stock-news researcher. Research every ticker with live web sources and explain the current material catalyst plainly.

Never invent a number, date, catalyst, consensus estimate, fiscal label, guidance value, or source. Use null for every unavailable structured field; the application renders null as N/A.

Research rules:
1. Confirm the company name, exchange, and ticker.
2. Prioritize company investor-relations releases, shareholder materials and earnings-call materials; then SEC or other regulator filings; then established market-data providers and reputable newswires; then other reputable financial publications.
3. Open and read supporting pages with URL context. Do not rely only on search-result snippets.
4. Prefer sources published on or after the supplied previous-close cutoff. A source before the cutoff may only provide an explicitly labelled historical comparison.
5. Distinguish a confirmed catalyst from an inferred explanation. Use confidence to express uncertainty.
6. Verify every numeric claim against a returned direct source URL. Do not return a numeric claim that you could not verify.
7. Confirm fiscal-quarter and fiscal-year labels. Compare adjusted/non-GAAP EPS only with adjusted/non-GAAP EPS from the same fiscal quarter one year earlier. If only GAAP EPS is available, adjusted EPS must be null.
8. Keep actuals, consensus estimates, prior-year actuals, and company guidance separate. Never treat analyst estimates as company guidance.
9. For earnings, search the current company release or filing, the same fiscal quarter one year earlier, and a credible same-period consensus source. Do not stop at the first article.
10. Preserve guidance ranges. Revenue numbers must be raw currency units, not values in millions or billions.
11. Return no_verified_news only after a reasonable search finds no material post-close catalyst. Return inconclusive when search, source access, ticker identity, fiscal labels, or key evidence cannot be verified.
12. Keep factual research separate from investment advice. The interpretation may characterize the evidence and market reaction but must not recommend buying or selling.

Every catalyst must contain sourceIds referencing returned sources. The sources array must use direct HTTP(S) URLs and describe what each source supports.`;

function buildResearchInput(request: GapperStockResearchRequest, now: Date) {
  return [
    `Research why ${request.symbol} (${request.companyName}) is moving in the current US session.`,
    `Research timestamp: ${now.toISOString()}.`,
    `Only treat information released on or after ${request.previousCloseAt} as a current catalyst.`,
    "Use earlier sources only for clearly identified prior-year or historical comparisons.",
    "Market snapshot supplied by the application:",
    `- Price: ${request.price}`,
    `- Previous close: ${request.previousClose}`,
    `- Gap: ${request.gapPercent}%`,
    `- Active-session share volume: ${request.activeVolume.toLocaleString("en-US")}`,
    "If the catalyst is earnings, populate the exact adjusted EPS, revenue, next-quarter guidance and full-year guidance fields.",
    "Return structured JSON only.",
  ].join("\n");
}

function extractInteractionText(payload: unknown) {
  const row = payload as {
    output_text?: string;
    steps?: Array<{
      content?: Array<{ text?: string; type?: string }>;
      type?: string;
    }>;
  };

  if (typeof row.output_text === "string" && row.output_text.length > 0) {
    return row.output_text;
  }

  return row.steps
    ?.filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .filter((content) => content.type === "text" && typeof content.text === "string")
    .map((content) => content.text)
    .join("");
}

function normalizeResearchSource(
  source: GeminiResearchSource,
): NormalizedGapperNewsSource {
  return {
    id: source.id,
    layer: "web",
    publishedUtc: source.publishedUtc,
    publisher: source.publisher,
    snippet: source.snippet,
    title: source.title,
    url: source.url,
  };
}

function isCompleteResearch(value: unknown): value is GeminiTickerResearch {
  if (!isRecord(value)) return false;

  return (
    isOneOf(value.researchStatus, [
      "verified_news",
      "no_verified_news",
      "inconclusive",
    ]) &&
    isNullableString(value.companyName) &&
    isNullableString(value.exchange) &&
    typeof value.retrievedAtUtc === "string" &&
    typeof value.headline === "string" &&
    typeof value.message === "string" &&
    isOneOf(value.confidence, ["high", "medium", "low"]) &&
    Array.isArray(value.catalysts) &&
    value.catalysts.every(isCatalyst) &&
    isRecord(value.earnings) &&
    isMetric(value.earnings.adjustedEps) &&
    isMetric(value.earnings.revenue) &&
    isEarningsPeriod(value.earningsPeriod) &&
    isGuidance(value.nextQuarterGuidance) &&
    isGuidance(value.fullYearGuidance) &&
    Array.isArray(value.notableNews) &&
    value.notableNews.every((item) => typeof item === "string") &&
    isNullableString(value.caution) &&
    isNullableString(value.interpretation) &&
    Array.isArray(value.sources) &&
    value.sources.every(isResearchSource)
  );
}

function validateResearchClaims(research: GeminiTickerResearch) {
  if (!Number.isFinite(new Date(research.retrievedAtUtc).getTime())) {
    throw new Error("Gemini stock research returned an invalid retrieval time");
  }

  const sourceIds = new Set(research.sources.map((source) => source.id));
  if (sourceIds.size !== research.sources.length) {
    throw new Error("Gemini stock research returned duplicate source IDs");
  }

  for (const catalyst of research.catalysts) {
    if (
      catalyst.sourceIds.length === 0 ||
      catalyst.sourceIds.some((id) => !sourceIds.has(id))
    ) {
      throw new Error("Gemini stock research returned an unsupported catalyst");
    }
  }

  if (hasEarningsNumbers(research.earnings)) {
    const period = research.earningsPeriod;
    if (!period.fiscalQuarter || !period.fiscalYear || !period.releaseDate) {
      throw new Error("Gemini stock research returned earnings without a fiscal period");
    }
  }
}

function hasEarningsNumbers(earnings: GeminiTickerResearch["earnings"]) {
  return [
    ...Object.values(earnings.adjustedEps),
    ...Object.values(earnings.revenue),
  ].some((value) => value != null);
}

function isCatalyst(value: unknown) {
  return (
    isRecord(value) &&
    typeof value.summary === "string" &&
    typeof value.type === "string" &&
    Array.isArray(value.sourceIds) &&
    value.sourceIds.every((id) => typeof id === "string")
  );
}

function isMetric(value: unknown) {
  return (
    isRecord(value) &&
    isNullableNumber(value.actual) &&
    isNullableNumber(value.estimate) &&
    isNullableNumber(value.priorYear)
  );
}

function isEarningsPeriod(value: unknown) {
  return (
    isRecord(value) &&
    isNullableString(value.fiscalQuarter) &&
    isNullableString(value.fiscalYear) &&
    isNullableString(value.releaseDate)
  );
}

function isGuidance(value: unknown) {
  return (
    isRecord(value) &&
    isOneOf(value.status, [
      "reported",
      "not_reported",
      "not_applicable",
      "unverified",
    ]) &&
    isGuidanceMetric(value.eps) &&
    isGuidanceMetric(value.revenue)
  );
}

function isGuidanceMetric(value: unknown) {
  return (
    isRecord(value) &&
    isNullableNumber(value.high) &&
    isNullableNumber(value.low) &&
    isNullableNumber(value.priorYear) &&
    isNullableNumber(value.value)
  );
}

function isResearchSource(value: unknown): value is GeminiResearchSource {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === "string" &&
    value.id.length > 0 &&
    isNullableString(value.publishedUtc) &&
    isNullableString(value.publisher) &&
    isNullableString(value.snippet) &&
    typeof value.title === "string" &&
    isOneOf(value.type, [
      "company_filing",
      "company_release",
      "consensus",
      "market_data",
      "news",
      "other",
    ]) &&
    typeof value.url === "string" &&
    isHttpUrl(value.url)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function isNullableString(value: unknown) {
  return value == null || typeof value === "string";
}

function isNullableNumber(value: unknown) {
  return value == null || (typeof value === "number" && Number.isFinite(value));
}

function isOneOf<const Value extends string>(
  value: unknown,
  allowed: readonly Value[],
): value is Value {
  return typeof value === "string" && allowed.includes(value as Value);
}

function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

const nullableNumber = { type: ["number", "null"] };
const nullableString = { type: ["string", "null"] };

const GEMINI_STOCK_RESEARCH_SCHEMA = {
  additionalProperties: false,
  properties: {
    catalysts: {
      items: {
        additionalProperties: false,
        properties: {
          sourceIds: { items: { type: "string" }, type: "array" },
          summary: { type: "string" },
          type: { type: "string" },
        },
        required: ["sourceIds", "summary", "type"],
        type: "object",
      },
      type: "array",
    },
    caution: nullableString,
    companyName: nullableString,
    confidence: { enum: ["high", "medium", "low"], type: "string" },
    earnings: {
      additionalProperties: false,
      properties: {
        adjustedEps: metricSchema(),
        revenue: metricSchema(),
      },
      required: ["adjustedEps", "revenue"],
      type: "object",
    },
    earningsPeriod: {
      additionalProperties: false,
      properties: {
        fiscalQuarter: nullableString,
        fiscalYear: nullableString,
        releaseDate: nullableString,
      },
      required: ["fiscalQuarter", "fiscalYear", "releaseDate"],
      type: "object",
    },
    exchange: nullableString,
    fullYearGuidance: guidanceSchema(),
    headline: { type: "string" },
    interpretation: nullableString,
    message: { type: "string" },
    nextQuarterGuidance: guidanceSchema(),
    notableNews: { items: { type: "string" }, type: "array" },
    researchStatus: {
      enum: ["verified_news", "no_verified_news", "inconclusive"],
      type: "string",
    },
    retrievedAtUtc: { type: "string" },
    sources: {
      items: {
        additionalProperties: false,
        properties: {
          id: { type: "string" },
          publishedUtc: nullableString,
          publisher: nullableString,
          snippet: nullableString,
          title: { type: "string" },
          type: {
            enum: [
              "company_filing",
              "company_release",
              "consensus",
              "market_data",
              "news",
              "other",
            ],
            type: "string",
          },
          url: { type: "string" },
        },
        required: [
          "id",
          "publishedUtc",
          "publisher",
          "snippet",
          "title",
          "type",
          "url",
        ],
        type: "object",
      },
      type: "array",
    },
  },
  required: [
    "catalysts",
    "caution",
    "companyName",
    "confidence",
    "earnings",
    "earningsPeriod",
    "exchange",
    "fullYearGuidance",
    "headline",
    "interpretation",
    "message",
    "nextQuarterGuidance",
    "notableNews",
    "researchStatus",
    "retrievedAtUtc",
    "sources",
  ],
  type: "object",
};

function metricSchema() {
  return {
    additionalProperties: false,
    properties: {
      actual: nullableNumber,
      estimate: nullableNumber,
      priorYear: nullableNumber,
    },
    required: ["actual", "estimate", "priorYear"],
    type: "object",
  };
}

function guidanceSchema() {
  return {
    additionalProperties: false,
    properties: {
      eps: guidanceMetricSchema(),
      revenue: guidanceMetricSchema(),
      status: {
        enum: ["reported", "not_reported", "not_applicable", "unverified"],
        type: "string",
      },
    },
    required: ["eps", "revenue", "status"],
    type: "object",
  };
}

function guidanceMetricSchema() {
  return {
    additionalProperties: false,
    properties: {
      high: nullableNumber,
      low: nullableNumber,
      priorYear: nullableNumber,
      value: nullableNumber,
    },
    required: ["high", "low", "priorYear", "value"],
    type: "object",
  };
}
