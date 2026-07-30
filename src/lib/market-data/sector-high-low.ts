import type {
  SectorBreadthSnapshot,
  SectorBreadthStock,
} from "./sector-breadth";
import type { SectorName } from "./sector-classifications";

export type DisplaySectorName =
  | "Technology"
  | "Healthcare"
  | "Financial Services"
  | "Consumer Cyclical"
  | "Communication Services"
  | "Industrials"
  | "Consumer Defensive"
  | "Energy"
  | "Real Estate"
  | "Basic Materials"
  | "Utilities"
  | "Ungrouped";

export type SectorFilter = "All sectors" | DisplaySectorName;

export type HighLowIndustryGroup = {
  name: string;
  sector: DisplaySectorName;
  stocks: SectorBreadthStock[];
  totalVolume: number;
};

export type HighLowSide = {
  count: number;
  groups: HighLowIndustryGroup[];
  percent: number;
};

export type HighLowBoard = {
  highs: HighLowSide;
  lows: HighLowSide;
};

const DISPLAY_SECTORS: DisplaySectorName[] = [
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
];

const SECTOR_NAMES: Record<SectorName, DisplaySectorName> = {
  "Communication Services": "Communication Services",
  "Consumer Discretionary": "Consumer Cyclical",
  "Consumer Staples": "Consumer Defensive",
  Energy: "Energy",
  Financials: "Financial Services",
  "Health Care": "Healthcare",
  Industrials: "Industrials",
  "Information Technology": "Technology",
  Materials: "Basic Materials",
  "Real Estate": "Real Estate",
  Utilities: "Utilities",
};

const INDUSTRY_RULES: Array<[RegExp, string]> = [
  [/^(services[- ]+)?prepackaged software$/i, "Software - Application"],
  [/software.*application/i, "Software - Application"],
  [/software.*infrastructure/i, "Software - Infrastructure"],
  [/(computer programming|computer integrated systems|computer processing & data preparation|information technology services)/i, "Information Technology Services"],
  [/(semiconductor equipment|special industry machinery.*semiconductor)/i, "Semiconductor Equipment & Materials"],
  [/semiconductors?( & related devices)?/i, "Semiconductors"],
  [/(electronic computers|computer & office equipment|computer peripheral equipment|computer storage devices|computer terminals)/i, "Computer Hardware"],
  [/(electronic components|printed circuit boards)/i, "Electronic Components"],
  [/(radio & tv broadcasting & communications equipment|telephone & telegraph apparatus|communication equipment)/i, "Communication Equipment"],
  [/(surgical & medical instruments|medical instruments & supplies)/i, "Medical Instruments & Supplies"],
  [/(electromedical|medical devices)/i, "Medical Devices"],
  [/(pharmaceutical preparations|drug manufacturers.*general)/i, "Drug Manufacturers - General"],
  [/(medicinal chemicals|botanical products|in vitro & in vivo diagnostic substances|drug manufacturers.*specialty)/i, "Drug Manufacturers - Specialty & Generic"],
  [/(biological products|biotechnology)/i, "Biotechnology"],
  [/(laboratory analytical instruments|measuring & controlling devices|scientific & technical instruments)/i, "Scientific & Technical Instruments"],
  [/(finance services|security & commodity exchanges|financial data)/i, "Financial Data & Stock Exchanges"],
  [/(insurance agents|insurance brokers)/i, "Insurance Brokers"],
  [/(travel agencies|travel services)/i, "Travel Services"],
  [/(engineering services|heavy construction|general contractors|engineering & construction)/i, "Engineering & Construction"],
  [/(electrical industrial apparatus|electrical equipment & parts)/i, "Electrical Equipment & Parts"],
  [/(special industry machinery|specialty industrial machinery)/i, "Specialty Industrial Machinery"],
  [/(health services|health information services)/i, "Health Information Services"],
  [/(misc health & allied services|offices & clinics of doctors)/i, "Medical Care Facilities"],
  [/retail[- ]+eating places/i, "Restaurants"],
  [/retail[- ]+auto dealers & gasoline stations/i, "Auto & Truck Dealerships"],
  [/water transportation/i, "Marine Shipping"],
  [/crude petroleum & natural gas/i, "Oil & Gas E&P"],
  [/oil & gas field machinery/i, "Oil & Gas Equipment & Services"],
  [/mortgage bankers & loan correspondents/i, "Mortgage Finance"],
  [/refuse systems/i, "Waste Management"],
  [/radio broadcasting stations/i, "Broadcasting"],
  [/business services,? nec/i, "Specialty Business Services"],
  [/motorcycles, bicycles & parts/i, "Recreational Vehicles"],
  [/cigarettes/i, "Tobacco"],
  [/cleaning, polishing and sanitation preparations/i, "Household & Personal Products"],
  [/miscellaneous electrical machinery/i, "Electrical Equipment & Parts"],
  [/guided missiles & space vehicles/i, "Aerospace & Defense"],
];

export function sectorFilterOptions(): SectorFilter[] {
  return ["All sectors", ...DISPLAY_SECTORS];
}

export function displaySectorName(sector: SectorName): DisplaySectorName {
  return SECTOR_NAMES[sector];
}

export function displayIndustryName(industry: string) {
  const normalized = industry
    .trim()
    .replace(/^services[-\s]+/i, "Services ")
    .replace(/\s+/g, " ");

  for (const [pattern, label] of INDUSTRY_RULES) {
    if (pattern.test(normalized)) {
      return label;
    }
  }

  return titleCaseIndustry(normalized);
}

export function buildHighLowBoard(
  snapshot: SectorBreadthSnapshot,
  selectedSector: SectorFilter,
): HighLowBoard {
  const stocks = [
    ...snapshot.sectors.flatMap((sector) => {
      const displaySector = displaySectorName(sector.name);

      return sector.industries.flatMap((industry) =>
        industry.stocks.map((stock) => ({
          industry: displayIndustryName(industry.name),
          sector: displaySector,
          stock,
        })),
      );
    }),
    ...snapshot.ungroupedStocks.map((stock) => ({
      industry: "Ungrouped",
      sector: "Ungrouped" as const,
      stock,
    })),
  ].filter(
    (item) =>
      selectedSector === "All sectors" || item.sector === selectedSector,
  );

  const highStocks = stocks.filter((item) => item.stock.todayPercent >= 4);
  const lowStocks = stocks.filter((item) => item.stock.todayPercent <= -4);
  const moverCount = highStocks.length + lowStocks.length;

  return {
    highs: {
      count: highStocks.length,
      groups: groupStocks(highStocks, "highs"),
      percent: percentOf(highStocks.length, moverCount),
    },
    lows: {
      count: lowStocks.length,
      groups: groupStocks(lowStocks, "lows"),
      percent: percentOf(lowStocks.length, moverCount),
    },
  };
}

function groupStocks(
  items: Array<{
    industry: string;
    sector: DisplaySectorName;
    stock: SectorBreadthStock;
  }>,
  direction: "highs" | "lows",
) {
  const groups = new Map<string, HighLowIndustryGroup>();

  for (const item of items) {
    const key = `${item.sector}\u0000${item.industry}`;
    const group = groups.get(key) ?? {
      name: item.industry,
      sector: item.sector,
      stocks: [],
      totalVolume: 0,
    };

    group.stocks.push(item.stock);
    group.totalVolume += item.stock.volume;
    groups.set(key, group);
  }

  return [...groups.values()]
    .map((group) => ({
      ...group,
      stocks: [...group.stocks].sort((left, right) =>
        direction === "highs"
          ? right.todayPercent - left.todayPercent ||
            left.symbol.localeCompare(right.symbol)
          : left.todayPercent - right.todayPercent ||
            left.symbol.localeCompare(right.symbol),
      ),
    }))
    .sort(
      (left, right) =>
        Number(right.name === "Ungrouped") -
          Number(left.name === "Ungrouped") ||
        right.totalVolume - left.totalVolume ||
        left.name.localeCompare(right.name),
    );
}

function percentOf(value: number, total: number) {
  return total === 0 ? 0 : Math.round((value / total) * 100);
}

function titleCaseIndustry(value: string) {
  const lowercaseWords = new Set(["and", "for", "in", "of", "on", "the", "to"]);

  return value
    .toLowerCase()
    .split(" ")
    .map((word, index) => {
      if (word === "&") {
        return word;
      }
      if (index > 0 && lowercaseWords.has(word)) {
        return word;
      }
      return word
        .split("-")
        .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
        .join("-");
    })
    .join(" ")
    .replace(/\bnec\b/gi, "NEC");
}
