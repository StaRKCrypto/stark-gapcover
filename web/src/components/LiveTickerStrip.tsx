import React from "react";
import type { LiveProtocolTelemetry } from "../hooks/useLiveRobinhoodData";

interface LiveTickerStripProps {
  telemetry: LiveProtocolTelemetry;
  onSelectSymbol: (symbol: string) => void;
}

export const LiveTickerStrip: React.FC<LiveTickerStripProps> = ({
  telemetry,
  onSelectSymbol,
}) => {
  const { stocks, usdgSupply, usdgPrice, blockNumber } = telemetry;

  const items = [
    ...stocks.map((s) => ({
      key: s.symbol,
      label: s.symbol,
      value: s.price !== null ? `$${s.price.toFixed(2)}` : "—",
      paused: s.oraclePaused === true,
      clickable: true,
    })),
    {
      key: "USDG_SUPPLY",
      label: "USDG SUPPLY",
      value: usdgSupply !== null ? `$${(usdgSupply / 1e6).toFixed(2)}M` : "—",
      paused: false,
      clickable: false,
    },
    {
      key: "USDG_PEG",
      label: "USDG/USD",
      value: usdgPrice !== null ? `$${usdgPrice.toFixed(6)}` : "$1.000000",
      paused: usdgPrice !== null ? usdgPrice < 0.98 || usdgPrice > 1.02 : false,
      clickable: false,
    },
    {
      key: "RH_BLOCK",
      label: "RH 4663",
      value: blockNumber ? `#${blockNumber.toLocaleString()}` : "SYNC",
      paused: false,
      clickable: false,
    },
  ];

  const renderGroup = (suffix: string) => (
    <div className="flex items-center">
      {items.map((item) => (
        <React.Fragment key={`${item.key}-${suffix}`}>
          <button
            type="button"
            onClick={() => item.clickable && onSelectSymbol(item.label)}
            className={`inline-flex items-center gap-2 px-4 text-[11px] font-mono-num tracking-tight whitespace-nowrap transition-colors ${
              item.clickable
                ? "cursor-pointer hover:text-[#00F5A0]"
                : "cursor-default"
            }`}
          >
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                item.paused ? "bg-[#FF3366]" : "bg-[#00F5A0]/80"
              }`}
            />
            <span className="text-slate-400 font-medium">{item.label}</span>
            <span className="text-slate-200 font-semibold">{item.value}</span>
          </button>
          <span className="text-slate-700 text-xs select-none" aria-hidden="true">
            ·
          </span>
        </React.Fragment>
      ))}
    </div>
  );

  return (
    <div className="relative w-full overflow-hidden border-b border-white/[0.06] bg-[#030508]/95 backdrop-blur-md">
      <div className="flex items-center h-9">
        <div className="z-10 flex items-center gap-2 pl-4 pr-4 h-full bg-[#030508] border-r border-white/[0.06] shrink-0">
          <span className="relative flex h-1.5 w-1.5 text-[#00F5A0] pulse-dot">
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#00F5A0]" />
          </span>
          <span className="text-[10px] font-mono-num font-semibold tracking-[0.16em] text-slate-300 uppercase">
            Chainlink Live
          </span>
        </div>
        <div
          className="overflow-hidden flex-1"
          style={{
            maskImage: "linear-gradient(to right, transparent, black 28px, black calc(100% - 28px), transparent)",
            WebkitMaskImage: "linear-gradient(to right, transparent, black 28px, black calc(100% - 28px), transparent)",
          }}
        >
          <div className="animate-ticker">
            {renderGroup("a")}
            {renderGroup("b")}
          </div>
        </div>
      </div>
    </div>
  );
};
