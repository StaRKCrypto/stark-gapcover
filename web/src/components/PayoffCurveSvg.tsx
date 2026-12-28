import React, { useMemo, useState } from "react";
import type { EpochMode } from "../config/chains";
import { simulateCoverQuote } from "../lib/gapMath";

interface Props {
  mode: EpochMode;
  tierIndex: number;
  notionalUsd: number;
  refPriceUsd: number;
  utilizationRatio: number;
  activeGapPct: number;
  onChangeGapPct: (pct: number) => void;
}

export const PayoffCurveSvg: React.FC<Props> = ({
  mode,
  tierIndex,
  notionalUsd,
  refPriceUsd,
  utilizationRatio,
  activeGapPct,
  onChangeGapPct,
}) => {
  const [hovering, setHovering] = useState(false);

  const width = 540;
  const height = 210;
  const pad = { top: 18, right: 20, bottom: 32, left: 52 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  // X axis: gap from 0% (left) to 20% (right) -> easier to read downside severity left-to-right
  const maxGap = 20;
  const xForGap = (g: number) => pad.left + (Math.min(maxGap, Math.max(0, g)) / maxGap) * innerW;
  const yForPayout = (p: number) =>
    pad.top + innerH - (notionalUsd > 0 ? Math.min(1, p / notionalUsd) : 0) * innerH;

  const { points, areaPath, linePath, activeQuote } = useMemo(() => {
    const pts: { gap: number; payout: number; x: number; y: number }[] = [];
    for (let g = 0; g <= maxGap; g += 0.5) {
      const q = simulateCoverQuote({
        mode,
        tierIndex,
        notionalUsd,
        refPriceUsd,
        reopenPriceUsd: refPriceUsd * (1 - g / 100),
        utilizationRatio,
      });
      pts.push({ gap: g, payout: q.payoutUsd, x: xForGap(g), y: yForPayout(q.payoutUsd) });
    }
    const line = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
    const area = `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${(pad.top + innerH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(pad.top + innerH).toFixed(1)} Z`;
    const active = simulateCoverQuote({
      mode,
      tierIndex,
      notionalUsd,
      refPriceUsd,
      reopenPriceUsd: refPriceUsd * (1 - activeGapPct / 100),
      utilizationRatio,
    });
    return { points: pts, areaPath: area, linePath: line, activeQuote: active };
  }, [mode, tierIndex, notionalUsd, refPriceUsd, utilizationRatio, activeGapPct]);

  const dedPct = activeQuote.tier.deductibleBps / 100;
  const capPct = activeQuote.tier.capBps / 100;
  const activeX = xForGap(activeGapPct);
  const activeY = yForPayout(activeQuote.payoutUsd);

  const handlePointer = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const g = ((relX - pad.left) / innerW) * maxGap;
    const clamped = Math.round(Math.max(0, Math.min(maxGap, g)) * 10) / 10;
    onChangeGapPct(clamped);
  };

  return (
    <div className="rounded-xl bg-[#030508] border border-white/[0.08] p-3">
      <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400 mb-1.5">
        <span>INTERACTIVE PAYOFF CURVE (USDG PAYOUT VS DOWNSIDE GAP)</span>
        <span className="text-[#00F5A0]">
          {hovering ? "SCRUBBING" : "HOVER OR CLICK TO INSPECT"}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto cursor-crosshair select-none"
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => setHovering(false)}
        onMouseMove={(e) => hovering && handlePointer(e)}
        onClick={handlePointer}
      >
        <defs>
          <linearGradient id="payoffFill" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#00D9F5" stopOpacity="0.1" />
            <stop offset="55%" stopColor="#00F5A0" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#00F5A0" stopOpacity="0.42" />
          </linearGradient>
          <linearGradient id="payoffStroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#64748B" />
            <stop offset="30%" stopColor="#00D9F5" />
            <stop offset="100%" stopColor="#00F5A0" />
          </linearGradient>
        </defs>

        {/* Horizontal grid */}
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const y = pad.top + innerH * (1 - frac);
          return (
            <g key={frac}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 3}
                textAnchor="end"
                fill="#64748B"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                ${Math.round(notionalUsd * frac).toLocaleString()}
              </text>
            </g>
          );
        })}

        {/* Deductible & Cap vertical guides */}
        <line
          x1={xForGap(dedPct)}
          x2={xForGap(dedPct)}
          y1={pad.top}
          y2={pad.top + innerH}
          stroke="#FFB020"
          strokeDasharray="4 4"
          strokeOpacity="0.7"
        />
        <text
          x={xForGap(dedPct) + 4}
          y={pad.top + 11}
          fill="#FFB020"
          fontSize="9"
          fontFamily="JetBrains Mono, monospace"
        >
          DED -{dedPct}%
        </text>

        <line
          x1={xForGap(capPct)}
          x2={xForGap(capPct)}
          y1={pad.top}
          y2={pad.top + innerH}
          stroke="#00F5A0"
          strokeDasharray="4 4"
          strokeOpacity="0.7"
        />
        <text
          x={xForGap(capPct) + 4}
          y={pad.top + 11}
          fill="#00F5A0"
          fontSize="9"
          fontFamily="JetBrains Mono, monospace"
        >
          CAP -{capPct}%
        </text>

        {/* Area & Line */}
        <path d={areaPath} fill="url(#payoffFill)" />
        <path d={linePath} fill="none" stroke="url(#payoffStroke)" strokeWidth="2.5" />

        {/* Active crosshair */}
        <line
          x1={activeX}
          x2={activeX}
          y1={pad.top}
          y2={pad.top + innerH}
          stroke="rgba(255,255,255,0.28)"
          strokeDasharray="2 2"
        />
        <circle cx={activeX} cy={activeY} r="5.5" fill="#040609" stroke="#00F5A0" strokeWidth="2.5" />

        {/* X Axis labels */}
        {[0, 5, 10, 15, 20].map((g) => (
          <text
            key={g}
            x={xForGap(g)}
            y={height - 10}
            textAnchor="middle"
            fill="#64748B"
            fontSize="9.5"
            fontFamily="JetBrains Mono, monospace"
          >
            {g === 0 ? "0%" : `-${g}%`}
          </text>
        ))}

        {/* Hidden points reference to keep lint clean */}
        {points.length === 0 ? null : null}
      </svg>
    </div>
  );
};
