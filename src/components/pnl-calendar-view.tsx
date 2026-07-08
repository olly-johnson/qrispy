import Link from "next/link";

import { formatMoney } from "@/components/format";
import {
  selectedCalendarMonth,
  type PnlCalendar,
  type PnlCalendarBreadth,
  type PnlCalendarDay,
  type PnlCalendarMonthSummary,
  type PnlCalendarTradeEntry,
  type PnlCalendarWeekTotal,
} from "@/lib/trades/calendar";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function PnlCalendarView({ calendar }: { calendar: PnlCalendar }) {
  const month = selectedCalendarMonth(calendar);
  const selectedDay = selectedMonthDay(calendar.selectedDay, month.weeks);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{calendar.year} P&L Calendar</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Trades grouped by US market opening date
          </p>
        </div>
        <div className="rounded-md border border-white/10 bg-white/[0.045] px-4 py-3 text-right">
          <div className="text-xs uppercase tracking-[0.14em] text-zinc-500">
            Year P&L
          </div>
          <div className={`mt-1 font-mono text-xl font-semibold ${pnlClass(yearPnl(calendar))}`}>
            {formatMoney(yearPnl(calendar))}
          </div>
        </div>
      </div>

      <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {calendar.months.map((summary) => (
          <MonthTile
            key={summary.month}
            selected={summary.month === calendar.selectedMonth}
            summary={summary}
          />
        ))}
      </section>

      <section className="mt-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">
            {month.name}, {calendar.year}
          </h2>
          <div className="font-mono text-sm text-zinc-400">
            Monthly P&L:{" "}
            <span className={`font-semibold ${pnlClass(month.pnl)}`}>
              {formatMoney(month.pnl)}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border border-white/10">
          <div className="min-w-[980px] bg-[#101521]">
            <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_minmax(9rem,0.8fr)] border-b border-white/10 bg-black/20 text-center text-xs font-semibold uppercase tracking-[0.12em] text-zinc-500">
              {WEEKDAY_LABELS.map((label) => (
                <div className="px-3 py-3" key={label}>
                  {label}
                </div>
              ))}
              <div className="px-3 py-3">Total</div>
            </div>
            {month.weeks.map((week) => (
              <div
                className="grid min-h-32 grid-cols-[repeat(7,minmax(0,1fr))_minmax(9rem,0.8fr)] border-b border-white/10 last:border-b-0"
                key={week.total.label}
              >
                {week.days.map((day) => (
                  <DayCell
                    day={day}
                    key={day.date}
                    monthNumber={month.month}
                    selected={day.date === calendar.selectedDay}
                  />
                ))}
                <WeekTotalCell total={week.total} />
              </div>
            ))}
          </div>
        </div>
        {selectedDay ? <SelectedDayTrades day={selectedDay} /> : null}
      </section>
    </div>
  );
}

function MonthTile({
  selected,
  summary,
}: {
  selected: boolean;
  summary: PnlCalendarMonthSummary;
}) {
  return (
    <Link
      aria-current={selected ? "true" : undefined}
      className={`block rounded-md border p-4 transition ${
        selected
          ? "border-cyan-300/50 bg-cyan-300/[0.08]"
          : "border-white/10 bg-white/[0.045] hover:border-cyan-300/40 hover:bg-white/[0.06]"
      }`}
      href={`/calendar?month=${summary.month}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="font-semibold text-zinc-100">{summary.name}</div>
        <div className="font-mono text-xs text-zinc-500">
          {summary.tradeCount} {summary.tradeCount === 1 ? "trade" : "trades"}
        </div>
      </div>
      <div className={`mt-3 font-mono text-lg font-semibold ${pnlClass(summary.pnl)}`}>
        {formatMoney(summary.pnl)}
      </div>
    </Link>
  );
}

function DayCell({
  day,
  monthNumber,
  selected,
}: {
  day: PnlCalendarDay;
  monthNumber: number;
  selected: boolean;
}) {
  const ariaLabel = `${day.date} P&L ${formatMoney(day.pnl)}, ${day.tradeCount} ${
    day.tradeCount === 1 ? "trade" : "trades"
  }`;
  const className = `block min-h-32 border-r border-white/10 p-3 transition ${
    day.inMonth
      ? selected
        ? "bg-cyan-300/[0.08] outline outline-1 -outline-offset-1 outline-cyan-300/50"
        : "bg-white/[0.025] hover:bg-white/[0.055]"
      : "bg-black/20 text-zinc-700"
  }`;
  const content = (
    <>
      <div className="font-mono text-lg font-semibold">{day.dayOfMonth}</div>
      {day.inMonth ? (
        <div className="mt-6">
          <div className={`font-mono text-base font-semibold ${pnlClass(day.pnl)}`}>
            {formatMoney(day.pnl)}
          </div>
          <div className="mt-1 text-sm text-zinc-400">
            {day.tradeCount} {day.tradeCount === 1 ? "trade" : "trades"}
          </div>
          {day.breadth ? <DayBreadthMini breadth={day.breadth} /> : null}
        </div>
      ) : null}
    </>
  );

  if (!day.inMonth) {
    return (
      <div aria-label={ariaLabel} className={className}>
        {content}
      </div>
    );
  }

  return (
    <Link
      aria-current={selected ? "date" : undefined}
      aria-label={ariaLabel}
      className={className}
      href={`/calendar?month=${monthNumber}&day=${day.date}`}
    >
      {content}
    </Link>
  );
}

function SelectedDayTrades({ day }: { day: PnlCalendarDay }) {
  return (
    <div className="mt-4 rounded-md border border-white/10 bg-white/[0.035]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div>
          <h3 className="font-semibold text-zinc-100">Trades on {formatDayLabel(day.date)}</h3>
          <div className="mt-1 text-sm text-zinc-500">
            {day.tradeCount} {day.tradeCount === 1 ? "trade" : "trades"}
          </div>
        </div>
        <div className={`font-mono text-base font-semibold ${pnlClass(day.pnl)}`}>
          {formatMoney(day.pnl)}
        </div>
      </div>
      {day.breadth ? <SelectedDayBreadth breadth={day.breadth} /> : null}
      {day.trades.length > 0 ? (
        <div className="divide-y divide-white/10">
          {day.trades.map((trade) => (
            <SelectedDayTradeLink key={trade.id} trade={trade} />
          ))}
        </div>
      ) : (
        <div className="px-4 py-5 text-sm text-zinc-500">No trades opened on this date.</div>
      )}
    </div>
  );
}

function DayBreadthMini({ breadth }: { breadth: PnlCalendarBreadth }) {
  return (
    <div className="mt-3 grid gap-1 font-mono text-[10px] leading-none text-zinc-500">
      <div aria-label={`4% ${formatBreadthCount(breadth.up4Percent)}/${formatBreadthCount(breadth.down4Percent)}`}>
        <span className="mr-1 text-zinc-500">4%</span>
        <span className={breadthCountClass("up", breadth.up4Percent, breadth.down4Percent)}>
          {formatBreadthCount(breadth.up4Percent)}
        </span>
        <span className="text-zinc-600">/</span>
        <span className={breadthCountClass("down", breadth.up4Percent, breadth.down4Percent)}>
          {formatBreadthCount(breadth.down4Percent)}
        </span>
      </div>
      <div aria-label={`13% ${formatBreadthCount(breadth.up13In34Days)}/${formatBreadthCount(breadth.down13In34Days)}`}>
        <span className="mr-1 text-zinc-500">13%</span>
        <span className={breadthCountClass("up", breadth.up13In34Days, breadth.down13In34Days)}>
          {formatBreadthCount(breadth.up13In34Days)}
        </span>
        <span className="text-zinc-600">/</span>
        <span className={breadthCountClass("down", breadth.up13In34Days, breadth.down13In34Days)}>
          {formatBreadthCount(breadth.down13In34Days)}
        </span>
      </div>
      <div aria-label={`5d ${formatBreadthRatio(breadth.ratio5Day)}`}>
        5d <span className={breadthRatioClass(breadth.ratio5Day)}>{formatBreadthRatio(breadth.ratio5Day)}</span>
      </div>
    </div>
  );
}

function SelectedDayBreadth({ breadth }: { breadth: PnlCalendarBreadth }) {
  return (
    <div className="grid gap-3 border-b border-white/10 px-4 py-3 sm:grid-cols-3">
      <div className="text-xs uppercase tracking-[0.12em] text-zinc-500">Breadth</div>
      <BreadthDetailMetric
        down={breadth.down4Percent}
        label="4% up/down"
        up={breadth.up4Percent}
      />
      <BreadthDetailMetric
        down={breadth.down13In34Days}
        label="13% in 34 days"
        up={breadth.up13In34Days}
      />
      <div className="sm:col-start-2">
        <div className="text-xs text-zinc-500">5 day ratio</div>
        <div className={`mt-1 font-mono text-sm font-semibold ${breadthRatioClass(breadth.ratio5Day)}`}>
          {formatBreadthRatio(breadth.ratio5Day)}:1
        </div>
      </div>
    </div>
  );
}

function BreadthDetailMetric({
  down,
  label,
  up,
}: {
  down: number;
  label: string;
  up: number;
}) {
  return (
    <div>
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="mt-1 flex items-baseline gap-2 font-mono text-sm">
        <span className={breadthCountClass("up", up, down)}>{formatBreadthCount(up)}</span>
        <span className="text-zinc-500">up</span>
        <span className={breadthCountClass("down", up, down)}>{formatBreadthCount(down)}</span>
        <span className="text-zinc-500">down</span>
      </div>
    </div>
  );
}

function SelectedDayTradeLink({ trade }: { trade: PnlCalendarTradeEntry }) {
  return (
    <Link
      className="grid gap-2 px-4 py-3 transition hover:bg-white/[0.045] sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center"
      href={trade.href}
    >
      <div>
        <div className="font-semibold text-zinc-100">{trade.symbol}</div>
        <div className="mt-1 text-xs uppercase tracking-[0.12em] text-zinc-500">
          {trade.targetKind === "group" ? "Campaign" : "Trade"} - {trade.status}
        </div>
      </div>
      <div className="text-sm text-zinc-500">{trade.status === "OPEN" ? "Stop P&L" : "P&L"}</div>
      <div className={`font-mono text-sm font-semibold ${pnlClass(trade.pnl)}`}>
        {formatMoney(trade.pnl)}
      </div>
    </Link>
  );
}

function WeekTotalCell({ total }: { total: PnlCalendarWeekTotal }) {
  return (
    <div className="min-h-32 bg-black/20 p-3">
      <div className="text-lg font-semibold text-zinc-100">{total.label}</div>
      <div className={`mt-6 font-mono text-base font-semibold ${pnlClass(total.pnl)}`}>
        {formatMoney(total.pnl)}
      </div>
      <div className="mt-1 text-sm text-zinc-400">
        {total.tradeCount} {total.tradeCount === 1 ? "trade" : "trades"}
      </div>
    </div>
  );
}

function yearPnl(calendar: PnlCalendar) {
  const valuedMonths = calendar.months.filter((month) => month.pnl != null);

  if (valuedMonths.length === 0) {
    return 0;
  }

  return valuedMonths.reduce((total, month) => total + (month.pnl ?? 0), 0);
}

function pnlClass(value: number | null) {
  if (value == null || value === 0) {
    return "text-zinc-300";
  }

  return value > 0 ? "text-emerald-300" : "text-rose-300";
}

function breadthCountClass(side: "down" | "up", up: number, down: number) {
  if (up === down) {
    return "text-zinc-300";
  }

  if (side === "up") {
    return up > down ? "font-semibold text-emerald-300" : "text-zinc-300";
  }

  return down > up ? "font-semibold text-rose-300" : "text-zinc-300";
}

function breadthRatioClass(value: number) {
  if (value > 1) {
    return "text-emerald-300";
  }
  if (value < 1) {
    return "text-rose-300";
  }

  return "text-zinc-300";
}

function formatBreadthCount(value: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
}

function formatBreadthRatio(value: number) {
  return value.toFixed(2);
}

function selectedMonthDay(
  selectedDay: string | null,
  weeks: Array<{ days: PnlCalendarDay[] }>,
) {
  if (!selectedDay) {
    return null;
  }

  return (
    weeks
      .flatMap((week) => week.days)
      .find((day) => day.inMonth && day.date === selectedDay) ?? null
  );
}

function formatDayLabel(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}
