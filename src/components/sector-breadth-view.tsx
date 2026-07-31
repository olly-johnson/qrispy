"use client";

import { Radio, RefreshCw, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { formatDateTime } from "@/components/format";
import {
  buildHighLowBoard,
  sectorFilterOptions,
  type HighLowIndustryGroup,
  type HighLowSide,
  type SectorFilter,
} from "@/lib/market-data/sector-high-low";
import type {
  SectorBreadthSnapshot,
  SectorBreadthStock,
} from "@/lib/market-data/sector-breadth";

export function SectorBreadthView({
  error,
  snapshot,
}: {
  error: string | null;
  snapshot: SectorBreadthSnapshot | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selectedSector, setSelectedSector] =
    useState<SectorFilter>("All sectors");
  const board = useMemo(
    () => (snapshot ? buildHighLowBoard(snapshot, selectedSector) : null),
    [selectedSector, snapshot],
  );

  const refresh = () => startTransition(() => router.refresh());

  return (
    <section className="overflow-hidden rounded-md border border-[#242b34] bg-[#11161c] shadow-2xl shadow-black/20">
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-3 border-b border-[#252c35] bg-[#171c22] px-3 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Zap className="h-4 w-4 shrink-0 fill-amber-400 text-amber-400" />
          <h1 className="whitespace-nowrap text-sm font-semibold text-zinc-100">
            {boardLabels()[0]}
          </h1>
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.65)]"
          />
          <label className="sr-only" htmlFor="sector-filter">
            Filter by sector
          </label>
          <select
            className="min-w-0 max-w-52 rounded border border-white/10 bg-[#11161c] px-2 py-1 text-xs text-zinc-300 outline-none transition focus:border-cyan-400/60"
            id="sector-filter"
            onChange={(event) =>
              setSelectedSector(event.target.value as SectorFilter)
            }
            value={selectedSector}
          >
            {sectorFilterOptions().map((sector) => (
              <option key={sector} value={sector}>
                {sector}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3">
          {snapshot ? (
            <span className="hidden text-[11px] text-zinc-500 sm:inline">
              Updated {formatDateTime(snapshot.loadedAt)}
            </span>
          ) : null}
          <button
            className="inline-flex h-8 items-center gap-1.5 rounded bg-amber-400 px-3 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:cursor-wait disabled:opacity-60"
            disabled={isPending}
            onClick={refresh}
            type="button"
          >
            {isPending ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Radio className="h-3.5 w-3.5" />
            )}
            {isPending ? "Refreshing" : "Live"}
          </button>
        </div>
      </header>

      {error ? (
        <div className="m-3 rounded border border-amber-300/20 bg-amber-300/[0.08] p-4 text-sm text-amber-100">
          {error}
        </div>
      ) : null}

      {board && snapshot ? (
        <>
          <BalanceBar highs={board.highs} lows={board.lows} />
          <div className="grid border-t border-[#252c35] lg:grid-cols-2">
            <MarketColumn direction="highs" side={board.highs} />
            <MarketColumn direction="lows" side={board.lows} />
          </div>
          <footer className="border-t border-[#252c35] px-3 py-2 text-[11px] text-zinc-500">
            Showing stocks moving at least 4% today ·{" "}
            {snapshot.coverage.withLiveSnapshot.toLocaleString("en-US")} live
            common-stock snapshots ·{" "}
            {snapshot.ungroupedStocks.length.toLocaleString("en-US")} ungrouped
          </footer>
        </>
      ) : !error ? (
        <div className="m-3 rounded border border-white/10 bg-white/[0.03] p-6 text-sm text-zinc-500">
          No sector data is available.
        </div>
      ) : null}
    </section>
  );
}

function BalanceBar({ highs, lows }: { highs: HighLowSide; lows: HighLowSide }) {
  return (
    <div className="space-y-2.5 px-3 py-3">
      <div className="flex items-center justify-between gap-4 font-mono text-[11px] font-semibold">
        <span className="text-emerald-400">
          {boardLabels()[1]} {highs.percent}% ({highs.count})
        </span>
        <span className="text-rose-400">
          {boardLabels()[2]} {lows.percent}% ({lows.count})
        </span>
      </div>
      <div
        aria-label={`${highs.percent}% new highs and ${lows.percent}% new lows`}
        className="flex h-2 overflow-hidden rounded-full bg-[#252c35]"
        role="img"
      >
        <span
          className="h-full bg-[#22c55e] transition-[width] duration-300"
          style={{ width: `${highs.percent}%` }}
        />
        <span
          className="h-full bg-[#f04455] transition-[width] duration-300"
          style={{ width: `${lows.percent}%` }}
        />
      </div>
    </div>
  );
}

function MarketColumn({
  direction,
  side,
}: {
  direction: "highs" | "lows";
  side: HighLowSide;
}) {
  const isHigh = direction === "highs";

  return (
    <section
      aria-label={isHigh ? "New highs by industry" : "New lows by industry"}
      className={`min-w-0 ${isHigh ? "lg:border-r lg:border-[#303844]" : ""}`}
    >
      <div className="flex h-10 items-center justify-between border-b border-[#252c35] px-3 text-[11px]">
        <span className={isHigh ? "text-sky-400" : "text-rose-400"}>
          {isHigh ? "↗" : "↘"} {isHigh ? "Highs" : "Lows"} ({side.count})
        </span>
        <span className="text-zinc-600">Grouped by industry</span>
      </div>
      <div className="max-h-[68vh] min-h-72 space-y-1 overflow-y-auto bg-[#0d1217] p-1.5 [scrollbar-color:#7b838c_#1b222a] [scrollbar-width:thin] lg:min-h-[32rem]">
        {side.groups.length > 0 ? (
          side.groups.map((group) => (
            <IndustryGroup
              direction={direction}
              group={group}
              key={`${group.sector}:${group.name}`}
            />
          ))
        ) : (
          <div className="flex min-h-44 items-center justify-center rounded border border-[#222a32] bg-[#151a20] px-6 text-center text-xs text-zinc-600">
            {emptyColumnMessage(direction)}
          </div>
        )}
      </div>
    </section>
  );
}

function IndustryGroup({
  direction,
  group,
}: {
  direction: "highs" | "lows";
  group: HighLowIndustryGroup;
}) {
  const isHigh = direction === "highs";

  return (
    <article className="rounded border border-[#252c35] bg-[#171c22] px-2 py-2 shadow-sm shadow-black/20">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-[11px] font-semibold text-zinc-200">
            {group.name}
          </h2>
          {group.name !== "Ungrouped" ? (
            <p className="mt-0.5 truncate text-[9px] uppercase tracking-[0.08em] text-zinc-600">
              {group.sector}
            </p>
          ) : null}
        </div>
        <span
          className={`shrink-0 font-mono text-[10px] ${
            isHigh ? "text-sky-400" : "text-rose-400"
          }`}
        >
          {formatHitCount(group.stocks.length)}
        </span>
      </div>
      <div className="flex flex-wrap gap-1">
        {group.stocks.map((stock) => (
          <TickerChip
            direction={direction}
            key={stock.symbol}
            stock={stock}
          />
        ))}
      </div>
    </article>
  );
}

function TickerChip({
  direction,
  stock,
}: {
  direction: "highs" | "lows";
  stock: SectorBreadthStock;
}) {
  const isHigh = direction === "highs";

  return (
    <span
      aria-label={`${stock.symbol}, ${stock.name}, ${formatMoverValue(stock.todayPercent)}`}
      className={`inline-flex h-6 items-center gap-1 rounded border px-1.5 font-mono text-[10px] font-semibold text-white shadow-sm ${
        isHigh
          ? "border-[#235cab] bg-[#17458c]"
          : "border-[#b43a41] bg-[#90272d]"
      }`}
      title={`${stock.name} · ${formatMoverValue(stock.todayPercent)} · ${formatCompact(stock.volume)} volume`}
    >
      <span>{stock.symbol}</span>
      <span className={isHigh ? "text-sky-200" : "text-rose-200"}>
        {formatMoverValue(stock.todayPercent)}
      </span>
    </span>
  );
}

export function boardLabels() {
  return ["Highs / Lows", "New Highs", "New Lows"];
}

export function emptyColumnMessage(direction: "highs" | "lows") {
  return direction === "highs"
    ? "No stocks are up 4% or more in this sector."
    : "No stocks are down 4% or more in this sector.";
}

export function formatMoverValue(value: number) {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export function formatHitCount(value: number) {
  return `${value.toLocaleString("en-US")} ${value === 1 ? "hit" : "hits"}`;
}

function formatCompact(value: number) {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 1,
    notation: "compact",
  }).format(value);
}
