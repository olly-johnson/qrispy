import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { formatMoney } from "@/components/format";
import { requireUser } from "@/lib/auth/session";
import { getDashboardData } from "@/lib/app-data";
import { dashboardPositionTradeHref } from "@/lib/positions/display";

export const dynamic = "force-dynamic";

export default async function PositionsPage() {
  const user = await requireUser();
  const data = await getDashboardData(user.id);

  return (
    <AppShell user={user}>
      <h1 className="text-2xl font-semibold">Positions</h1>
      <div className="mt-4 overflow-x-auto rounded-md border border-white/10">
        <div className="min-w-[760px] text-left text-sm">
          <div className="grid grid-cols-[44px_minmax(100px,1fr)_minmax(110px,0.8fr)_minmax(120px,0.9fr)_minmax(140px,1fr)_minmax(130px,0.9fr)] bg-white/[0.04] text-xs uppercase tracking-[0.14em] text-zinc-500">
            <div className="px-4 py-3" />
            <div className="px-4 py-3">Symbol</div>
            <div className="px-4 py-3 text-right">Quantity</div>
            <div className="px-4 py-3 text-right">Average</div>
            <div className="px-4 py-3 text-right">Market Value</div>
            <div className="px-4 py-3 text-right">Unrealized</div>
          </div>
          <div className="divide-y divide-white/10">
            {data.positions.map((position) => {
              const href = dashboardPositionTradeHref(position);

              return (
                <div
                  className={`grid grid-cols-[44px_minmax(100px,1fr)_minmax(110px,0.8fr)_minmax(120px,0.9fr)_minmax(140px,1fr)_minmax(130px,0.9fr)] items-center ${
                    href ? "hover:bg-white/[0.03]" : ""
                  }`}
                  key={position.id}
                >
                  <PositionCell href={href}>
                    {href ? (
                      <ArrowRight className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                    ) : null}
                  </PositionCell>
                  <PositionCell className="font-mono text-cyan-200" href={href}>
                    {position.symbol}
                  </PositionCell>
                  <PositionCell className="text-right font-mono" href={href}>
                    {position.quantity}
                  </PositionCell>
                  <PositionCell className="text-right font-mono" href={href}>
                    {formatMoney(position.averagePrice)}
                  </PositionCell>
                  <PositionCell className="text-right font-mono" href={href}>
                    {formatMoney(position.marketValue)}
                  </PositionCell>
                  <PositionCell
                    className={`text-right font-mono ${pnlClass(position.stopUnrealizedPnl)}`}
                    href={href}
                  >
                    {formatMoney(position.stopUnrealizedPnl)}
                  </PositionCell>
                </div>
              );
            })}
            {data.positions.length === 0 ? (
              <div className="px-4 py-8 text-zinc-500">
                No current positions have been synced.
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function PositionCell({
  children,
  className = "",
  href,
}: {
  children: ReactNode;
  className?: string;
  href: string | null;
}) {
  const cellClassName = `block px-4 py-3 ${className}`;

  if (!href) {
    return <span className={cellClassName}>{children}</span>;
  }

  return (
    <Link className={cellClassName} href={href}>
      {children}
    </Link>
  );
}

function pnlClass(value: number | null) {
  if (value == null) {
    return "text-zinc-300";
  }

  return value >= 0 ? "text-emerald-300" : "text-rose-300";
}
