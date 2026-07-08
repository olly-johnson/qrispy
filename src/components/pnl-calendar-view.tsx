import Link from "next/link";

import { formatMoney } from "@/components/format";
import {
  selectedCalendarMonth,
  type PnlCalendar,
  type PnlCalendarDay,
  type PnlCalendarMonthSummary,
  type PnlCalendarWeekTotal,
} from "@/lib/trades/calendar";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function PnlCalendarView({ calendar }: { calendar: PnlCalendar }) {
  const month = selectedCalendarMonth(calendar);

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
                  <DayCell day={day} key={day.date} />
                ))}
                <WeekTotalCell total={week.total} />
              </div>
            ))}
          </div>
        </div>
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

function DayCell({ day }: { day: PnlCalendarDay }) {
  const ariaLabel = `${day.date} P&L ${formatMoney(day.pnl)}, ${day.tradeCount} ${
    day.tradeCount === 1 ? "trade" : "trades"
  }`;

  return (
    <div
      aria-label={ariaLabel}
      className={`min-h-32 border-r border-white/10 p-3 ${
        day.inMonth ? "bg-white/[0.025]" : "bg-black/20 text-zinc-700"
      }`}
    >
      <div className="font-mono text-lg font-semibold">{day.dayOfMonth}</div>
      {day.inMonth ? (
        <div className="mt-6">
          <div className={`font-mono text-base font-semibold ${pnlClass(day.pnl)}`}>
            {formatMoney(day.pnl)}
          </div>
          <div className="mt-1 text-sm text-zinc-400">
            {day.tradeCount} {day.tradeCount === 1 ? "trade" : "trades"}
          </div>
        </div>
      ) : null}
    </div>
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
