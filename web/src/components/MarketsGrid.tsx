import React, { useState } from "react";
import { ArrowUpRight, AlertTriangle, Clock, Layers, Shield } from "lucide-react";
import type { EpochMode } from "../config/chains";
import type { LiveStockData } from "../hooks/useLiveRobinhoodData";
import { EPOCH_PROFILES } from "../lib/gapMath";


interface MarketsGridProps {
  stocks: LiveStockData[];
  onOpenStudio: (symbol: string, mode: EpochMode) => void;
}

type FilterMode = "ALL" | "WEEKEND" | "EARNINGS";

function formatAge(ts: number | null): string {
  if (!ts) return "Live";
  const sec = Math.max(0, Math.floor(Date.now() / 1000) - ts);
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  return `${Math.floor(sec / 3600)}h ago`;
}

export const MarketsGrid: React.FC<MarketsGridProps> = ({ stocks, onOpenStudio }) => {
  const [filter, setFilter] = useState<FilterMode>("ALL");

  const filtered = stocks.filter((s) => {
    if (filter === "ALL") return true;
    return s.supportedModes.includes(filter);
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mouse-x", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--mouse-y", `${e.clientY - rect.top}px`);
  };

  return (
    <section id="markets" className="relative py-14 lg:py-20 border-t border-white/[0.06]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header + Filter Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-2 text-[11px] font-mono-num uppercase tracking-[0.16em] text-[#00D9F5]/90 mb-2">
              <Layers className="w-3.5 h-3.5" />
              ROBINHOOD STOCK TOKEN MARKETS · ROBINHOOD CHAIN TESTNET 46630
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-[-0.03em]">
              Live Gap Cover Markets
            </h2>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.025] border border-white/[0.07] self-start sm:self-auto">
            {(
              [
                { id: "ALL", label: "All Markets", count: stocks.length },
                {
                  id: "WEEKEND",
                  label: "Weekend & Holiday",
                  count: stocks.filter((s) => s.supportedModes.includes("WEEKEND")).length,
                },
                {
                  id: "EARNINGS",
                  label: "Earnings-Night",
                  count: stocks.filter((s) => s.supportedModes.includes("EARNINGS")).length,
                },
              ] as { id: FilterMode; label: string; count: number }[]
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-display font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? "bg-[#00F5A0]/12 text-[#00F5A0] border border-[#00F5A0]/30"
                      : "text-slate-400 hover:text-white border border-transparent"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="text-[10px] font-mono-num opacity-70">{tab.count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {filtered.map((stock) => {
            const preferredMode: EpochMode =
              filter === "EARNINGS" && stock.supportedModes.includes("EARNINGS")
                ? "EARNINGS"
                : filter === "WEEKEND"
                ? "WEEKEND"
                : stock.defaultMode;
            const weekendRate = EPOCH_PROFILES.WEEKEND.baseRateBps / 100;
            const earningsRate = EPOCH_PROFILES.EARNINGS.baseRateBps / 100;

            return (
              <div
                key={stock.symbol}
                onMouseMove={handleMouseMove}
                onClick={() => onOpenStudio(stock.symbol, preferredMode)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpenStudio(stock.symbol, preferredMode);
                  }
                }}
                className="spotlight-card rounded-2xl p-5 cursor-pointer flex flex-col justify-between group focus:outline-none focus:ring-2 focus:ring-[#00F5A0]/50"
              >
                <div>
                  {/* Top Row: Symbol + Minimal Status */}
                  <div className="flex items-start justify-between gap-2 mb-4">
                    <div>
                      <span className="font-display text-xl font-bold text-white tracking-[-0.03em] block leading-tight">
                        {stock.symbol}
                      </span>
                      <div className="text-xs text-slate-400 truncate mt-0.5">{stock.name}</div>
                    </div>

                    {stock.oraclePaused === true ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono-num text-[#FF3366]">
                        <AlertTriangle className="w-3 h-3" /> Paused
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-num text-slate-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#00F5A0]" />
                        Live
                      </span>
                    )}
                  </div>

                  {/* Live Chainlink Price */}
                  <div className="mb-5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-[26px] font-mono-num font-bold text-white tracking-tight leading-none">
                        {stock.price !== null ? `$${stock.price.toFixed(2)}` : "Syncing..."}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono-num text-slate-500">
                        <Clock className="w-3 h-3" />
                        {formatAge(stock.updatedAt)}
                      </span>
                    </div>
                  </div>

                  {/* Clean Hairline Gap Tiers (No nested boxes) */}
                  <div className="border-t border-white/[0.06] divide-y divide-white/[0.06] mb-5">
                    <div className="flex items-center justify-between text-[11px] font-mono-num py-2">
                      <span className="text-slate-400">Weekend</span>
                      <span className="text-[#00D9F5] font-medium">
                        2%–8% · from {weekendRate.toFixed(2)}%
                      </span>
                    </div>
                    {stock.supportedModes.includes("EARNINGS") ? (
                      <div className="flex items-center justify-between text-[11px] font-mono-num py-2">
                        <span className="text-slate-300">Earnings</span>
                        <span className="text-[#00F5A0] font-medium">
                          3%–15% · from {earningsRate.toFixed(2)}%
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-[11px] font-mono-num py-2 text-slate-500">
                        <span>ETF Index</span>
                        <span>Weekend Only</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer Row */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] font-mono-num text-slate-500">
                    {stock.uiMultiplier !== null ? `${stock.uiMultiplier.toFixed(4)}x` : "1.0000x"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-display font-semibold text-[#00F5A0] group-hover:translate-x-0.5 transition-transform">
                    <Shield className="w-3.5 h-3.5" />
                    Simulate & Buy
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
