import { tradeHeadlinePnlValue } from "@/lib/trades/display";

export type PnlCalendarTradeInput = {
  href?: string;
  id: string;
  symbol: string;
  status: string;
  openedAt: string;
  realizedPnl: number | null;
  stopGroups: Array<{ stopUnrealizedPnl: number | null }>;
  targetKind?: "group" | "trade";
};

export type PnlCalendarTradeEntry = {
  href: string;
  id: string;
  pnl: number | null;
  status: string;
  symbol: string;
  targetKind: "group" | "trade";
};

export type PnlCalendarBreadth = {
  date: string;
  down13In34Days: number;
  down4Percent: number;
  ratio5Day: number;
  up13In34Days: number;
  up4Percent: number;
};

export type PnlCalendarDay = {
  breadth: PnlCalendarBreadth | null;
  date: string;
  dayOfMonth: number;
  inMonth: boolean;
  pnl: number | null;
  trades: PnlCalendarTradeEntry[];
  tradeCount: number;
  unknownPnlTradeCount: number;
};

export type PnlCalendarWeekTotal = {
  label: string;
  pnl: number | null;
  tradeCount: number;
  unknownPnlTradeCount: number;
};

export type PnlCalendarWeek = {
  days: PnlCalendarDay[];
  total: PnlCalendarWeekTotal;
};

export type PnlCalendarMonthSummary = {
  month: number;
  name: string;
  pnl: number | null;
  tradeCount: number;
  unknownPnlTradeCount: number;
};

export type PnlCalendarSelectedMonth = PnlCalendarMonthSummary & {
  weeks: PnlCalendarWeek[];
};

export type PnlCalendar = {
  year: number;
  months: PnlCalendarMonthSummary[];
  days: Record<string, PnlCalendarDayBucket>;
  selectedDay: string | null;
  selectedMonth: number;
};

export type PnlCalendarDayBucket = {
  breadth: PnlCalendarBreadth | null;
  pnl: number | null;
  trades: PnlCalendarTradeEntry[];
  tradeCount: number;
  unknownPnlTradeCount: number;
  valuedTradeCount: number;
};

type PnlCalendarInput = {
  breadthRows?: PnlCalendarBreadth[];
  now?: Date;
  selectedDay?: string;
  selectedMonth?: number;
  trades: PnlCalendarTradeInput[];
};

type DayBucket = {
  pnlTotal: number;
  trades: PnlCalendarTradeEntry[];
  valuedTradeCount: number;
  tradeCount: number;
  unknownPnlTradeCount: number;
};

const MARKET_TIME_ZONE = "America/New_York";
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function buildPnlCalendar(input: PnlCalendarInput): PnlCalendar {
  const now = input.now ?? new Date();
  const currentMarketDate = marketDateParts(now.toISOString());
  const year = currentMarketDate.year;
  const buckets = buildDayBuckets(input.trades, year);
  const breadthByDate = buildBreadthByDate(input.breadthRows ?? [], year);

  return {
    year,
    months: MONTH_NAMES.map((name, index) =>
      buildMonthSummary({
        buckets,
        month: index + 1,
        name,
        year,
      }),
    ),
    days: serializeBuckets(buckets, breadthByDate),
    selectedDay: validSelectedDay(input.selectedDay, year),
    selectedMonth: validMonth(input.selectedMonth) ?? currentMarketDate.month,
  };
}

export function selectedCalendarMonth(
  calendar: PnlCalendar,
  monthNumber = calendar.selectedMonth,
): PnlCalendarSelectedMonth {
  const month = validMonth(monthNumber) ?? calendar.selectedMonth;
  const summary = calendar.months[month - 1];
  const buckets = deserializeBuckets(calendar.days);
  const breadthByDate = deserializeBreadth(calendar.days);

  return {
    ...summary,
    weeks: buildMonthWeeks({
      buckets,
      breadthByDate,
      month,
      year: calendar.year,
    }),
  };
}

export function buildSelectedCalendarMonth(input: {
  calendar: PnlCalendar;
  trades: PnlCalendarTradeInput[];
  month?: number;
}): PnlCalendarSelectedMonth {
  const month = validMonth(input.month) ?? input.calendar.selectedMonth;
  const buckets = buildDayBuckets(input.trades, input.calendar.year);
  const breadthByDate = deserializeBreadth(input.calendar.days);
  const summary = buildMonthSummary({
    buckets,
    month,
    name: MONTH_NAMES[month - 1],
    year: input.calendar.year,
  });

  return {
    ...summary,
    weeks: buildMonthWeeks({
      breadthByDate,
      buckets,
      month,
      year: input.calendar.year,
    }),
  };
}

function buildDayBuckets(trades: PnlCalendarTradeInput[], year: number) {
  const buckets = new Map<string, DayBucket>();

  for (const trade of trades) {
    const openedDate = marketDateParts(trade.openedAt);
    if (openedDate.year !== year) {
      continue;
    }

    const bucket = buckets.get(openedDate.date) ?? {
      pnlTotal: 0,
      trades: [],
      valuedTradeCount: 0,
      tradeCount: 0,
      unknownPnlTradeCount: 0,
    };
    const pnl = tradeHeadlinePnlValue(trade);

    bucket.tradeCount += 1;
    bucket.trades.push({
      href: trade.href ?? `/trades/${trade.id}`,
      id: trade.id,
      pnl,
      status: trade.status,
      symbol: trade.symbol,
      targetKind: trade.targetKind ?? "trade",
    });
    if (pnl == null) {
      bucket.unknownPnlTradeCount += 1;
    } else {
      bucket.valuedTradeCount += 1;
      bucket.pnlTotal += pnl;
    }

    buckets.set(openedDate.date, bucket);
  }

  return buckets;
}

function serializeBuckets(
  buckets: Map<string, DayBucket>,
  breadthByDate: Map<string, PnlCalendarBreadth>,
) {
  const dates = new Set([...buckets.keys(), ...breadthByDate.keys()]);

  return Object.fromEntries(
    Array.from(dates, (date) => {
      const bucket = buckets.get(date);

      if (!bucket) {
        return [
          date,
          {
            breadth: breadthByDate.get(date) ?? null,
            pnl: 0,
            trades: [],
            tradeCount: 0,
            unknownPnlTradeCount: 0,
            valuedTradeCount: 0,
          },
        ];
      }

      return [
        date,
        {
          breadth: breadthByDate.get(date) ?? null,
          pnl: bucketPnl(bucket),
          trades: bucket.trades,
          tradeCount: bucket.tradeCount,
          unknownPnlTradeCount: bucket.unknownPnlTradeCount,
          valuedTradeCount: bucket.valuedTradeCount,
        },
      ];
    }),
  );
}

function deserializeBuckets(days: Record<string, PnlCalendarDayBucket>) {
  return new Map(
    Object.entries(days).map(([date, day]) => [
      date,
      {
        pnlTotal: day.pnl ?? 0,
        trades: day.trades,
        tradeCount: day.tradeCount,
        unknownPnlTradeCount: day.unknownPnlTradeCount,
        valuedTradeCount: day.valuedTradeCount,
      },
    ]),
  );
}

function deserializeBreadth(days: Record<string, PnlCalendarDayBucket>) {
  return new Map(
    Object.entries(days)
      .filter((entry): entry is [string, PnlCalendarDayBucket & { breadth: PnlCalendarBreadth }] =>
        entry[1].breadth != null,
      )
      .map(([date, day]) => [date, day.breadth]),
  );
}

function buildMonthSummary(input: {
  buckets: Map<string, DayBucket>;
  month: number;
  name: string;
  year: number;
}): PnlCalendarMonthSummary {
  let pnlTotal = 0;
  let valuedTradeCount = 0;
  let tradeCount = 0;
  let unknownPnlTradeCount = 0;

  for (const [date, bucket] of input.buckets.entries()) {
    if (!date.startsWith(`${input.year}-${pad2(input.month)}-`)) {
      continue;
    }

    pnlTotal += bucket.pnlTotal;
    valuedTradeCount += bucket.valuedTradeCount;
    tradeCount += bucket.tradeCount;
    unknownPnlTradeCount += bucket.unknownPnlTradeCount;
  }

  return {
    month: input.month,
    name: input.name,
    pnl: bucketPnl({
      pnlTotal,
      tradeCount,
      unknownPnlTradeCount,
      valuedTradeCount,
    }),
    tradeCount,
    unknownPnlTradeCount,
  };
}

function buildMonthWeeks(input: {
  breadthByDate: Map<string, PnlCalendarBreadth>;
  buckets: Map<string, DayBucket>;
  month: number;
  year: number;
}) {
  const firstDay = new Date(Date.UTC(input.year, input.month - 1, 1));
  const startOffset = firstDay.getUTCDay();
  const start = new Date(firstDay);
  start.setUTCDate(firstDay.getUTCDate() - startOffset);
  const lastDay = new Date(Date.UTC(input.year, input.month, 0));
  const endOffset = 6 - lastDay.getUTCDay();
  const end = new Date(lastDay);
  end.setUTCDate(lastDay.getUTCDate() + endOffset);

  const weeks: PnlCalendarWeek[] = [];
  const cursor = new Date(start);
  let weekIndex = 1;

  while (cursor <= end) {
    const days = Array.from({ length: 7 }, () => {
      const date = utcDateString(cursor);
      const inMonth = cursor.getUTCMonth() === input.month - 1;
      const day = buildDayCell({
        breadth: input.breadthByDate.get(date) ?? null,
        bucket: input.buckets.get(date),
        date,
        dayOfMonth: cursor.getUTCDate(),
        inMonth,
      });

      cursor.setUTCDate(cursor.getUTCDate() + 1);
      return day;
    });

    weeks.push({
      days,
      total: buildWeekTotal(days, weekIndex),
    });
    weekIndex += 1;
  }

  return weeks;
}

function buildDayCell(input: {
  breadth: PnlCalendarBreadth | null;
  bucket: DayBucket | undefined;
  date: string;
  dayOfMonth: number;
  inMonth: boolean;
}): PnlCalendarDay {
  const bucket = input.bucket;
  if (!bucket) {
    return {
      breadth: input.inMonth ? input.breadth : null,
      date: input.date,
      dayOfMonth: input.dayOfMonth,
      inMonth: input.inMonth,
      pnl: input.inMonth ? 0 : null,
      trades: [],
      tradeCount: 0,
      unknownPnlTradeCount: 0,
    };
  }

  return {
    breadth: input.inMonth ? input.breadth : null,
    date: input.date,
    dayOfMonth: input.dayOfMonth,
    inMonth: input.inMonth,
    pnl: bucketPnl(bucket),
    trades: bucket.trades,
    tradeCount: bucket.tradeCount,
    unknownPnlTradeCount: bucket.unknownPnlTradeCount,
  };
}

function buildBreadthByDate(rows: PnlCalendarBreadth[], year: number) {
  return new Map(
    rows
      .filter((row) => row.date.startsWith(`${year}-`))
      .map((row) => [row.date, row]),
  );
}

function buildWeekTotal(days: PnlCalendarDay[], weekIndex: number) {
  let pnlTotal = 0;
  let valuedTradeCount = 0;
  let tradeCount = 0;
  let unknownPnlTradeCount = 0;

  for (const day of days) {
    if (!day.inMonth) {
      continue;
    }

    tradeCount += day.tradeCount;
    unknownPnlTradeCount += day.unknownPnlTradeCount;
    if (day.pnl != null && day.tradeCount > day.unknownPnlTradeCount) {
      valuedTradeCount += day.tradeCount - day.unknownPnlTradeCount;
      pnlTotal += day.pnl;
    }
  }

  return {
    label: `Week ${weekIndex}`,
    pnl: bucketPnl({
      pnlTotal,
      tradeCount,
      unknownPnlTradeCount,
      valuedTradeCount,
    }),
    tradeCount,
    unknownPnlTradeCount,
  };
}

function bucketPnl(bucket: {
  pnlTotal: number;
  tradeCount: number;
  unknownPnlTradeCount: number;
  valuedTradeCount: number;
}) {
  if (bucket.valuedTradeCount === 0 && bucket.tradeCount > 0) {
    return null;
  }

  if (bucket.tradeCount === 0) {
    return 0;
  }

  return roundMoney(bucket.pnlTotal);
}

function marketDateParts(value: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    month: "2-digit",
    timeZone: MARKET_TIME_ZONE,
    year: "numeric",
  }).formatToParts(new Date(value));
  const partValue = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value);
  const year = partValue("year");
  const month = partValue("month");
  const day = partValue("day");

  return {
    date: `${year}-${pad2(month)}-${pad2(day)}`,
    day,
    month,
    year,
  };
}

function validMonth(month: number | undefined) {
  if (month == null || !Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }

  return month;
}

function validSelectedDay(value: string | undefined, year: number) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  if (!value.startsWith(`${year}-`)) {
    return null;
  }

  return value;
}

function utcDateString(date: Date) {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(
    date.getUTCDate(),
  )}`;
}

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function roundMoney(value: number) {
  return (Math.sign(value) * Math.round((Math.abs(value) + Number.EPSILON) * 100)) / 100;
}
