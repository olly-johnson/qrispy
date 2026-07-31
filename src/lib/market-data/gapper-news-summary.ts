import type {
  GapperNewsSourceLayer,
  NormalizedGapperNewsSource,
} from "./gapper-news-sources";

export type NewsSummaryProviderId = "openai";

export type NewsSummaryModelSelection = {
  model: string;
  provider: NewsSummaryProviderId;
};

export type NewsSummaryConfidence = "high" | "low" | "medium";
export type GuidanceStatus =
  | "not_applicable"
  | "not_reported"
  | "reported"
  | "unverified";

export type GapperEarningsResearchSource = {
  publishedUtc: string | null;
  publisher: string | null;
  snippet: string | null;
  title: string;
  type:
    | "company_filing"
    | "company_release"
    | "consensus"
    | "earnings_call"
    | "prior_year_report";
  url: string;
};

export type ExtractedGapperNews = {
  catalysts: Array<{ sourceIds: string[]; summary: string; type: string }>;
  confidence: NewsSummaryConfidence;
  earnings: {
    adjustedEps: {
      actual: number | null;
      estimate: number | null;
      priorYear: number | null;
    };
    revenue: {
      actual: number | null;
      estimate: number | null;
      priorYear: number | null;
    };
  };
  fullYearGuidance: GapperGuidanceMetrics;
  headline: string;
  nextQuarterGuidance: GapperGuidanceMetrics;
  notableNews: string[];
  researchSources?: GapperEarningsResearchSource[];
};

export type GapperGuidanceMetrics = {
  eps: GapperGuidanceMetric;
  revenue: GapperGuidanceMetric;
  status: GuidanceStatus;
};

export type GapperGuidanceMetric = {
  high: number | null;
  low: number | null;
  priorYear: number | null;
  value: number | null;
};

export type NewsSummaryProvider = {
  extract(input: {
    model: string;
    previousCloseAt: string;
    sourceLayer: GapperNewsSourceLayer;
    sources: NormalizedGapperNewsSource[];
    symbol: string;
  }): Promise<ExtractedGapperNews>;
};

export type NewsSummaryResult =
  | (Omit<ExtractedGapperNews, "researchSources"> & {
      sourceLayer: Exclude<GapperNewsSourceLayer, "none">;
      sources: NormalizedGapperNewsSource[];
      status: "success";
      symbol: string;
    })
  | { message: string; sourceLayer: "none"; status: "no_news"; symbol: string }
  | {
      error: string;
      sourceLayer: GapperNewsSourceLayer;
      status: "error";
      symbol: string;
    };

const SUPPORTED_MODELS = {
  openai: ["gpt-5.5", "gpt-4o-2024-08-06", "gpt-4o-mini"],
} as const;

export function calculateChangePercent(
  actual: number | null,
  baseline: number | null,
) {
  if (actual == null || baseline == null || baseline === 0) {
    return null;
  }

  return ((actual - baseline) / Math.abs(baseline)) * 100;
}

export function resolveNewsSummaryModel({
  requestedModel,
  requestedProvider,
}: {
  requestedModel: string;
  requestedProvider: string;
}): NewsSummaryModelSelection {
  if (requestedProvider !== "openai") {
    throw new Error("Unsupported news summary provider");
  }

  if (
    !SUPPORTED_MODELS.openai.includes(
      requestedModel as (typeof SUPPORTED_MODELS.openai)[number],
    )
  ) {
    throw new Error("Unsupported news summary model");
  }

  return { model: requestedModel, provider: "openai" };
}

export async function batchSummarizeGapperNews({
  model = "gpt-5.5",
  provider,
  requests,
}: {
  model?: string;
  provider: NewsSummaryProvider;
  requests: Array<{
    previousCloseAt: string;
    sourceLayer: GapperNewsSourceLayer;
    sources: NormalizedGapperNewsSource[];
    symbol: string;
  }>;
}): Promise<NewsSummaryResult[]> {
  return Promise.all(
    requests.map(async (request) => {
      if (request.sourceLayer === "none") {
        return {
          message:
            "No Massive, Marketaux, OpenAI web, or Grok context found after previous close.",
          sourceLayer: "none" as const,
          status: "no_news" as const,
          symbol: request.symbol,
        };
      }

      try {
        const extracted = await provider.extract({ ...request, model });
        const { researchSources = [], ...summary } = extracted;

        return {
          ...summary,
          sourceLayer: request.sourceLayer,
          sources: mergeResearchSources(request.sources, researchSources),
          status: "success" as const,
          symbol: request.symbol,
        };
      } catch (error) {
        return {
          error: error instanceof Error ? error.message : String(error),
          sourceLayer: request.sourceLayer,
          status: "error" as const,
          symbol: request.symbol,
        };
      }
    }),
  );
}

export function createOpenAiNewsSummaryProvider({
  apiKey,
  fetcher = fetch,
}: {
  apiKey: string;
  fetcher?: typeof fetch;
}): NewsSummaryProvider {
  return {
    async extract(input) {
      const response = await fetcher("https://api.openai.com/v1/responses", {
        body: JSON.stringify({
          input: [
            {
              content: [
                {
                  text: [
                    "Extract market-moving news catalysts as JSON.",
                    "Return a one-sentence headline answering why the stock is gapping today.",
                    "Return one to three material catalysts.",
                    "Use the supplied sources for today's catalyst. Catalyst sourceIds must refer only to supplied source IDs.",
                    "First decide whether the supplied sources describe a new quarterly or annual earnings report published after the previous-close cutoff.",
                    "If this is a new earnings report, you MUST use web search to research the earnings fields before returning JSON.",
                    "Do not stop searching after the first article or when a source omits a field.",
                    "Find the current official investor-relations earnings release or SEC 8-K/10-Q/10-K filing, including its non-GAAP reconciliation.",
                    "Find the official report for the same fiscal quarter one year earlier; never substitute the immediately preceding quarter.",
                    "Find a credible same-period consensus estimate source for adjusted EPS and revenue.",
                    "Search the earnings release, filed exhibits, prepared remarks, and earnings-call transcript for next-quarter and full-year guidance.",
                    "Prefer company filings and releases for actuals, prior-year values, and guidance. Use third-party sources only for consensus estimates or when they faithfully quote the company.",
                    "Populate researchSources with every filing, company release, prior-year report, call transcript, and consensus page used for earnings fields.",
                    "For adjusted EPS, use diluted non-GAAP/adjusted EPS on the basis used by consensus.",
                    "If adjusted diluted EPS is not stated but adjusted net income and the applicable diluted weighted-average share count are stated in company materials, return those inputs in earningsCalculation so the app can calculate EPS.",
                    "Never calculate adjusted EPS from GAAP net income.",
                    "Return null only after the required searches cannot establish a numeric field. Never invent a number.",
                    "Return null for unavailable numeric fields.",
                    "Return reported revenue values as raw US dollars, not millions or billions.",
                    "For point guidance, set value and leave low/high null. For range guidance, set low/high and leave value null. Monetary revenue guidance must be raw US dollars.",
                    "Set guidance status to reported when company materials give quantitative guidance.",
                    "Set guidance status to not_reported when the authoritative current release, prepared remarks, or earnings call were located and reviewed but contain no quantitative guidance, including when management explicitly withholds guidance.",
                    "Set guidance status to unverified only when authoritative current materials could not be located or reviewed well enough to determine whether guidance was given, and not_applicable when there is no new earnings report.",
                    "For guidance priorYear, use the comparable point or range midpoint from the same fiscal period one year earlier when available.",
                    "The app calculates YoY and beat percentages; do not put percentage strings in numeric fields.",
                    "Use confidence to express uncertainty instead of inventing facts.",
                    "When sourceLayer is grok, treat Grok/X context as social context unless it links to credible sources.",
                    `Symbol: ${input.symbol}`,
                    `Previous close cutoff: ${input.previousCloseAt}`,
                    `Source layer: ${input.sourceLayer}`,
                    `Sources: ${JSON.stringify(input.sources)}`,
                  ].join("\n"),
                  type: "input_text",
                },
              ],
              role: "user",
            },
          ],
          model: input.model,
          text: {
            format: {
              name: "gapper_news_summary",
              schema: NEWS_SUMMARY_JSON_SCHEMA,
              strict: true,
              type: "json_schema",
            },
          },
          tools: [{ type: "web_search" }],
        }),
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
        },
        method: "POST",
      });

      if (!response.ok) {
        throw new Error(
          `OpenAI news summary request failed with ${response.status}`,
        );
      }

      const outputText = extractOpenAiResponseText(await response.json());

      if (!outputText) {
        throw new Error("OpenAI news summary response did not include text output");
      }

      return normalizeOpenAiEarningsExtraction(
        JSON.parse(outputText) as OpenAiEarningsExtraction,
      );
    },
  };
}

const nullableNumber = { anyOf: [{ type: "number" }, { type: "null" }] };
const nullableString = { anyOf: [{ type: "string" }, { type: "null" }] };

const NEWS_SUMMARY_JSON_SCHEMA = {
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
    earningsCalculation: {
      additionalProperties: false,
      properties: {
        currentAdjustedNetIncome: nullableNumber,
        currentDilutedShares: nullableNumber,
        priorYearAdjustedNetIncome: nullableNumber,
        priorYearDilutedShares: nullableNumber,
      },
      required: [
        "currentAdjustedNetIncome",
        "currentDilutedShares",
        "priorYearAdjustedNetIncome",
        "priorYearDilutedShares",
      ],
      type: "object",
    },
    fullYearGuidance: guidanceSchema(),
    headline: { type: "string" },
    nextQuarterGuidance: guidanceSchema(),
    notableNews: { items: { type: "string" }, type: "array" },
    researchSources: {
      items: {
        additionalProperties: false,
        properties: {
          publishedUtc: nullableString,
          publisher: nullableString,
          snippet: nullableString,
          title: { type: "string" },
          type: {
            enum: [
              "company_filing",
              "company_release",
              "consensus",
              "earnings_call",
              "prior_year_report",
            ],
            type: "string",
          },
          url: { type: "string" },
        },
        required: [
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
    "confidence",
    "earnings",
    "earningsCalculation",
    "fullYearGuidance",
    "headline",
    "nextQuarterGuidance",
    "notableNews",
    "researchSources",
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
        enum: [
          "reported",
          "not_reported",
          "not_applicable",
          "unverified",
        ],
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

type OpenAiEarningsExtraction = ExtractedGapperNews & {
  earningsCalculation: {
    currentAdjustedNetIncome: number | null;
    currentDilutedShares: number | null;
    priorYearAdjustedNetIncome: number | null;
    priorYearDilutedShares: number | null;
  };
  researchSources: GapperEarningsResearchSource[];
};

function normalizeOpenAiEarningsExtraction(
  extracted: OpenAiEarningsExtraction,
): ExtractedGapperNews {
  const { earningsCalculation, ...summary } = extracted;
  const adjustedEps = summary.earnings.adjustedEps;

  return {
    ...summary,
    earnings: {
      ...summary.earnings,
      adjustedEps: {
        ...adjustedEps,
        actual:
          adjustedEps.actual ??
          calculatePerShare(
            earningsCalculation.currentAdjustedNetIncome,
            earningsCalculation.currentDilutedShares,
          ),
        priorYear:
          adjustedEps.priorYear ??
          calculatePerShare(
            earningsCalculation.priorYearAdjustedNetIncome,
            earningsCalculation.priorYearDilutedShares,
          ),
      },
    },
  };
}

function calculatePerShare(
  adjustedNetIncome: number | null,
  dilutedShares: number | null,
) {
  if (
    adjustedNetIncome == null ||
    dilutedShares == null ||
    dilutedShares <= 0
  ) {
    return null;
  }

  return adjustedNetIncome / dilutedShares;
}

function mergeResearchSources(
  sources: NormalizedGapperNewsSource[],
  researchSources: GapperEarningsResearchSource[],
) {
  const merged = [...sources];
  const knownUrls = new Set(
    sources
      .map((source) => source.url)
      .filter((url): url is string => typeof url === "string"),
  );

  for (const [index, source] of researchSources.entries()) {
    if (!source.url || knownUrls.has(source.url)) {
      continue;
    }

    knownUrls.add(source.url);
    merged.push({
      id: `research:${index}:${source.url}`,
      layer: "web",
      publishedUtc: source.publishedUtc,
      publisher: source.publisher,
      snippet: source.snippet,
      title: source.title,
      url: source.url,
    });
  }

  return merged;
}

function extractOpenAiResponseText(payload: unknown) {
  const row = payload as {
    output?: Array<{ content?: Array<{ text?: string; type?: string }> }>;
    output_text?: string;
  };

  if (typeof row.output_text === "string") {
    return row.output_text;
  }

  return row.output
    ?.flatMap((item) => item.content ?? [])
    .map((content) => content.text)
    .find((text): text is string => typeof text === "string" && text.length > 0);
}
