import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ShieldCheck, Sparkles, Zap, Radio, TrendingDown } from "lucide-react";
import type { EpochMode } from "../config/chains";
import type { LiveStockData } from "../hooks/useLiveRobinhoodData";
import { EPOCH_PROFILES, simulateCoverQuote } from "../lib/gapMath";

interface Props {
  stocks: LiveStockData[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  mode: EpochMode;
  onChangeMode: (mode: EpochMode) => void;
  usdgSupply: number | null;
  blockNumber: bigint | null;
  onOpenStudio: (symbol: string, mode: EpochMode, gapPct: number) => void;
  onGoToVault: () => void;
}

const PRESETS = [
  { label: "-1.5%", tag: "SAFE", value: 1.5 },
  { label: "-5.0%", tag: "GAP", value: 5.0 },
  { label: "-10.0%", tag: "SHOCK", value: 10.0 },
  { label: "-15.0%", tag: "CRASH", value: 15.0 },
];

export const GapShockwaveHero: React.FC<Props> = ({
  stocks,
  selectedSymbol,
  onSelectSymbol,
  mode,
  onChangeMode,
  usdgSupply,
  blockNumber,
  onOpenStudio,
  onGoToVault,
}) => {
  const [simulatedGapPct, setSimulatedGapPct] = useState<number>(6.2);
  const [notionalUsd, setNotionalUsd] = useState<number>(10000);
  const [dragging, setDragging] = useState<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const selectedStock = useMemo(
    () => stocks.find((s) => s.symbol === selectedSymbol) ?? stocks[0],
    [stocks, selectedSymbol]
  );

  // Use live Chainlink price if loaded; never fabricate a price when loading (use 100 normalized for canvas geometry only while marking price as syncing)
  const hasLivePrice = selectedStock?.price !== null && selectedStock?.price !== undefined;
  const refPrice = selectedStock?.price ?? 100;
  const reopenPrice = refPrice * (1 - simulatedGapPct / 100);

  const quote = useMemo(
    () =>
      simulateCoverQuote({
        mode,
        tierIndex: 0,
        notionalUsd,
        refPriceUsd: refPrice,
        reopenPriceUsd: reopenPrice,
        utilizationRatio: 0.35,
      }),
    [mode, notionalUsd, refPrice, reopenPrice]
  );

  const deductiblePct = quote.tier.deductibleBps / 100;
  const capPct = quote.tier.capBps / 100;

  // Dynamic color telemetry: Emerald -> Amber -> Crimson
  const severityColor =
    simulatedGapPct <= deductiblePct
      ? "#00F5A0"
      : simulatedGapPct < capPct
      ? "#FFB020"
      : "#FF3366";

  const severityLabel =
    simulatedGapPct <= deductiblePct
      ? "WITHIN DEDUCTIBLE"
      : simulatedGapPct < capPct
      ? "GAP TRIGGERED · PAYING"
      : "MAX SHIELD · 100% CAP";

  // Interactive pointer drag directly on the canvas HUD
  const updateGapFromPointer = (clientY: number) => {
    const el = overlayRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const topY = rect.height * 0.24; // 0% gap line
    const bottomY = rect.height * 0.86; // -20% crash line
    const relY = Math.max(topY, Math.min(bottomY, clientY - rect.top));
    const ratio = (relY - topY) / (bottomY - topY);
    const nextGap = Math.round(ratio * 200) / 10; // 0.0 to 20.0
    setSimulatedGapPct(Math.max(0, Math.min(20, nextGap)));
  };

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: PointerEvent) => updateGapFromPointer(e.clientY);
    const onUp = () => setDragging(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragging]);

  // High-FPS Retina HTML5 Canvas: Animated Gap-Shockwave + Hatched Void + USDG Shield Beam
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let t = 0;

    const render = () => {
      t += 0.022;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // Geometry constants
      const closeX = w * 0.48;
      const reopenX = w * 0.76;
      const topY = h * 0.24; // 0% (Reference Price)
      const bottomY = h * 0.86; // -20% crash
      const pctToY = (pct: number) => topY + (Math.min(20, Math.max(0, pct)) / 20) * (bottomY - topY);

      const dedY = pctToY(deductiblePct);
      const capY = pctToY(capPct);
      const reopenY = pctToY(simulatedGapPct);

      // 1. Subtle parallax tactical grid
      ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 44) {
        const px = gx + Math.sin(t * 0.3) * 1.5;
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
        ctx.stroke();
      }
      for (let pct = 0; pct <= 20; pct += 5) {
        const gy = pctToY(pct);
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();

        ctx.fillStyle = "rgba(148, 163, 184, 0.45)";
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.fillText(pct === 0 ? "0.0% REF" : `-${pct}%`, 12, gy - 5);
      }

      // 2. Hatched "MARKET CLOSED / GAP VOID" zone between closeX and reopenX
      ctx.save();
      ctx.beginPath();
      ctx.rect(closeX, 14, reopenX - closeX, h - 28);
      ctx.clip();

      const voidGrad = ctx.createLinearGradient(closeX, 0, reopenX, 0);
      voidGrad.addColorStop(0, "rgba(255, 51, 102, 0.06)");
      voidGrad.addColorStop(0.5, "rgba(255, 51, 102, 0.11)");
      voidGrad.addColorStop(1, "rgba(0, 217, 245, 0.06)");
      ctx.fillStyle = voidGrad;
      ctx.fillRect(closeX, 14, reopenX - closeX, h - 28);

      // Animated diagonal hazard stripes
      ctx.strokeStyle = "rgba(255, 51, 102, 0.16)";
      ctx.lineWidth = 1;
      const shift = (t * 14) % 16;
      for (let i = -h; i < w + h; i += 16) {
        ctx.beginPath();
        ctx.moveTo(closeX + i + shift, 14);
        ctx.lineTo(closeX + i - h + shift, h - 14);
        ctx.stroke();
      }
      ctx.restore();

      // Void label
      ctx.fillStyle = "rgba(255, 110, 145, 0.78)";
      ctx.font = '700 9.5px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText(
        mode === "WEEKEND" ? "MARKET CLOSED · GAP VOID" : "EARNINGS BLACKOUT · GAP VOID",
        (closeX + reopenX) / 2,
        28
      );
      ctx.textAlign = "left";

      // 3. Deductible & Cap horizontal laser thresholds (right of closeX)
      const drawBandLine = (y: number, color: string, label: string, active: boolean) => {
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = active ? color : "rgba(148,163,184,0.28)";
        ctx.lineWidth = active ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(closeX, y);
        ctx.lineTo(w - 14, y);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = active ? color : "rgba(148,163,184,0.55)";
        ctx.font = '600 9.5px "JetBrains Mono", monospace';
        ctx.textAlign = "right";
        ctx.fillText(label, w - 16, y - 5);
        ctx.textAlign = "left";
      };

      drawBandLine(dedY, "#FFB020", `DEDUCTIBLE -${deductiblePct}%`, simulatedGapPct > deductiblePct);
      drawBandLine(capY, "#00F5A0", `MAX CAP -${capPct}%`, simulatedGapPct >= capPct);

      // 4. Electric-Emerald USDG Payout Shield Zone (lights up when gap > deductible)
      if (simulatedGapPct > deductiblePct) {
        const shieldBottom = Math.min(reopenY, capY);
        const shieldGrad = ctx.createLinearGradient(reopenX, dedY, w - 16, shieldBottom);
        shieldGrad.addColorStop(0, "rgba(0, 245, 160, 0.34)");
        shieldGrad.addColorStop(0.6, "rgba(0, 217, 245, 0.16)");
        shieldGrad.addColorStop(1, "rgba(0, 245, 160, 0.04)");
        ctx.fillStyle = shieldGrad;
        ctx.fillRect(reopenX, dedY, w - reopenX - 14, Math.max(4, shieldBottom - dedY));

        // Left glowing shield bar
        ctx.fillStyle = "#00F5A0";
        ctx.shadowColor = "#00F5A0";
        ctx.shadowBlur = 16;
        ctx.fillRect(reopenX - 2, dedY, 4, Math.max(4, shieldBottom - dedY));
        ctx.shadowBlur = 0;

        // Shield label
        ctx.fillStyle = "#00F5A0";
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillText(
          `USDG SHIELD +${quote.payoutRatioPct.toFixed(0)}%`,
          reopenX + 10,
          Math.min(shieldBottom - 6, dedY + 16)
        );
      }

      // 5. Animated pre-close Stock Token price line (left of closeX)
      ctx.save();
      ctx.beginPath();
      const startX = 24;
      const steps = 42;
      for (let i = 0; i <= steps; i++) {
        const ratio = i / steps;
        const x = startX + ratio * (closeX - startX);
        const wave =
          Math.sin(ratio * 9 - t * 1.4) * 7 +
          Math.cos(ratio * 19 + t * 0.9) * 3.5;
        const envelope = Math.sin(ratio * Math.PI); // converges cleanly to refPrice at closeX
        const y = topY + wave * envelope * (1 - ratio * 0.35);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = "#00D9F5";
      ctx.lineWidth = 2.4;
      ctx.shadowColor = "#00D9F5";
      ctx.shadowBlur = 12;
      ctx.stroke();

      // Area under live curve
      ctx.lineTo(closeX, h);
      ctx.lineTo(startX, h);
      ctx.closePath();
      const areaGrad = ctx.createLinearGradient(0, topY, 0, h);
      areaGrad.addColorStop(0, "rgba(0, 217, 245, 0.16)");
      areaGrad.addColorStop(1, "rgba(0, 217, 245, 0.0)");
      ctx.shadowBlur = 0;
      ctx.fillStyle = areaGrad;
      ctx.fill();
      ctx.restore();

      // 6. Friday Close / Earnings Bell vertical laser
      ctx.strokeStyle = "rgba(0, 217, 245, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(closeX, 18);
      ctx.lineTo(closeX, h - 14);
      ctx.stroke();

      // Reference node glow
      ctx.beginPath();
      ctx.arc(closeX, topY, 5, 0, Math.PI * 2);
      ctx.fillStyle = "#00D9F5";
      ctx.shadowColor = "#00D9F5";
      ctx.shadowBlur = 14;
      ctx.fill();
      ctx.shadowBlur = 0;

      // 7. Dashed Gap Drop vector across the void (closeX, topY -> reopenX, reopenY)
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = severityColor;
      ctx.lineWidth = 2.2;
      ctx.shadowColor = severityColor;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(closeX, topY);
      ctx.lineTo(reopenX, reopenY);
      ctx.stroke();
      ctx.restore();

      // 8. Post-reopen continuation line
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(reopenX, reopenY);
      for (let i = 1; i <= 18; i++) {
        const r = i / 18;
        const x = reopenX + r * (w - 20 - reopenX);
        const y = reopenY + Math.sin(r * 7 - t * 2) * 3.5 * r;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = severityColor;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // 9. Animated Shockwave Rings at Reopen Impact Node
      for (let ring = 0; ring < 2; ring++) {
        const phase = (t * 0.7 + ring * 0.5) % 1;
        const radius = 8 + phase * 36;
        const alpha = (1 - phase) * 0.55;
        ctx.beginPath();
        ctx.arc(reopenX, reopenY, radius, 0, Math.PI * 2);
        ctx.strokeStyle =
          severityColor === "#00F5A0"
            ? `rgba(0, 245, 160, ${alpha})`
            : severityColor === "#FFB020"
            ? `rgba(255, 176, 32, ${alpha})`
            : `rgba(255, 51, 102, ${alpha})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // Draggable Reopen Node Core
      ctx.beginPath();
      ctx.arc(reopenX, reopenY, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = "#040609";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = severityColor;
      ctx.shadowColor = severityColor;
      ctx.shadowBlur = 18;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Floating price tag next to draggable handle
      const tagText = hasLivePrice
        ? `REOPEN $${reopenPrice.toFixed(2)} (-${simulatedGapPct.toFixed(1)}%)`
        : `REOPEN -${simulatedGapPct.toFixed(1)}%`;
      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      const tw = ctx.measureText(tagText).width + 16;
      const tagX = Math.min(w - tw - 10, Math.max(10, reopenX - tw / 2));
      const tagY = Math.min(h - 26, Math.max(36, reopenY + (reopenY > h * 0.72 ? -30 : 14)));
      ctx.fillStyle = "rgba(4, 6, 9, 0.92)";
      ctx.strokeStyle = severityColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(tagX, tagY, tw, 22, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#F8FAFC";
      ctx.fillText(tagText, tagX + 8, tagY + 14.5);

      ctx.restore();
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [deductiblePct, capPct, simulatedGapPct, severityColor, mode, hasLivePrice, reopenPrice, quote.payoutRatioPct]);

  const featuredStocks = stocks.slice(0, 5);

  return (
    <section className="relative pt-10 pb-14 lg:pt-14 lg:pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* LEFT: Editorial + Protocol Controls */}
          <div className="lg:col-span-5 flex flex-col justify-between">
            <div>
              {/* Live Telemetry Eyebrow */}
              <div className="inline-flex items-center gap-2 mb-5">
                <Radio className="w-3.5 h-3.5 text-[#00F5A0] animate-pulse" />
                <span className="text-[11px] font-mono-num font-medium tracking-[0.14em] text-[#00F5A0]/90 uppercase">
                  LIVE · ROBINHOOD CHAIN TESTNET 46630 · PAXOS USDG
                </span>
              </div>

              <h1 className="font-display text-5xl sm:text-6xl xl:text-[64px] font-bold leading-[0.98] tracking-[-0.035em] text-white mb-5">
                INSURE
                <br />
                <span className="bg-gradient-to-r from-[#00F5A0] via-[#00D9F5] to-[#00F5A0] bg-clip-text text-transparent">
                  THE GAP.
                </span>
              </h1>

              <p className="text-sm sm:text-[15px] text-slate-400 leading-relaxed max-w-md mb-8">
                Parametric weekend, holiday, and earnings-night gap insurance for{" "}
                <span className="text-slate-100 font-medium">Robinhood Stock Tokens</span>.
                Pay a small <span className="text-[#00F5A0] font-medium">Paxos USDG</span>{" "}
                premium before close; if Chainlink reopens past your deductible, get paid
                automatically in USDG.
              </p>

              {/* Mode Switcher: Weekend vs Earnings-Night */}
              <div className="mb-5">
                <div className="text-[10px] font-mono-num uppercase tracking-[0.16em] text-slate-500 mb-2">
                  EPOCH ENGINE
                </div>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/[0.025] border border-white/[0.07]">
                  {(["WEEKEND", "EARNINGS"] as EpochMode[]).map((m) => {
                    const active = mode === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onChangeMode(m)}
                        className={`px-3 py-2.5 rounded-lg text-left transition-all cursor-pointer ${
                          active
                            ? "bg-[#00F5A0]/12 border border-[#00F5A0]/35 text-white"
                            : "border border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-display font-semibold tracking-[-0.01em]">
                            {m === "WEEKEND" ? "Weekend & Holiday" : "Earnings-Night"}
                          </span>
                          <span
                            className={`text-[10px] font-mono-num ${
                              active ? "text-[#00F5A0]" : "text-slate-500"
                            }`}
                          >
                            {m === "WEEKEND" ? "2%–8%" : "3%–15%"}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Live Stock Selector */}
              <div className="mb-8">
                <div className="text-[10px] font-mono-num uppercase tracking-[0.16em] text-slate-500 mb-2">
                  LIVE CHAINLINK FEED
                </div>
                <div className="flex flex-wrap gap-2">
                  {featuredStocks.map((s) => {
                    const active = s.symbol === selectedStock?.symbol;
                    return (
                      <button
                        key={s.symbol}
                        type="button"
                        onClick={() => onSelectSymbol(s.symbol)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono-num transition-all cursor-pointer border ${
                          active
                            ? "bg-[#00D9F5]/12 border-[#00D9F5]/40 text-white"
                            : "bg-white/[0.02] border-white/[0.07] text-slate-400 hover:text-white hover:border-white/15"
                        }`}
                      >
                        <span className="font-semibold mr-1.5">{s.symbol}</span>
                        <span className={active ? "text-[#00F5A0]" : "text-slate-300"}>
                          {s.price !== null ? `$${s.price.toFixed(2)}` : "..."}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Primary CTAs */}
              <div className="flex flex-wrap items-center gap-3 mb-8">
                <button
                  type="button"
                  onClick={() => onOpenStudio(selectedStock?.symbol ?? "NVDA", mode, simulatedGapPct)}
                  className="group inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#00F5A0] text-[#040609] font-display font-semibold text-sm tracking-[-0.01em] hover:bg-[#22FFB2] transition-all shadow-[0_0_28px_-8px_rgba(0,245,160,0.6)] cursor-pointer"
                >
                  <Zap className="w-4 h-4 fill-current" />
                  Buy {selectedStock?.symbol ?? "NVDA"} Cover (1-TX Permit)
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </button>
                <button
                  type="button"
                  onClick={onGoToVault}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.09] text-slate-200 font-display font-medium text-sm hover:bg-white/[0.06] hover:border-white/20 transition-all cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-[#00D9F5]" />
                  Underwrite USDG
                </button>
              </div>
            </div>

            {/* Verified On-Chain Micro-Stats (Clean borderless strip) */}
            <div className="grid grid-cols-3 gap-6 pt-5 border-t border-white/[0.07]">
              <div>
                <div className="text-[10px] font-mono-num text-slate-500 uppercase tracking-wider">
                  PAXOS USDG
                </div>
                <div className="text-base font-mono-num font-semibold text-[#00F5A0] mt-1">
                  {usdgSupply !== null ? `$${(usdgSupply / 1e6).toFixed(1)}M` : "LIVE"}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-mono-num text-slate-500 uppercase tracking-wider">
                  STOCK TOKENS
                </div>
                <div className="text-base font-mono-num font-semibold text-white mt-1">
                  216 LIVE
                </div>
              </div>
              <div>
                <div className="text-[10px] font-mono-num text-slate-500 uppercase tracking-wider">
                  SECURITY
                </div>
                <div className="text-base font-mono-num font-semibold text-[#00D9F5] mt-1">
                  0H / 0M
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Interactive "CRASH THE OPEN" Gap-Shockwave HUD */}
          <div className="lg:col-span-7">
            <div className="hud-panel rounded-2xl p-5 sm:p-6 h-full flex flex-col justify-between">
              {/* Top HUD Telemetry Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.06]">
                <div className="flex items-center gap-3">
                  <div className="flex items-center justify-center px-2.5 h-8 rounded-lg bg-[#00F5A0]/10 border border-[#00F5A0]/25 text-[#00F5A0] font-display font-bold text-xs tracking-tight">
                    {selectedStock?.symbol ?? "NVDA"}
                  </div>
                  <div>
                    <div className="text-sm font-display font-semibold text-white tracking-[-0.02em]">
                      Crash the Open · Gap Simulator
                    </div>
                    <div className="text-[11px] font-mono-num text-slate-400">
                      Chainlink Ref{" "}
                      <span className="text-slate-100 font-semibold">
                        {hasLivePrice ? `$${refPrice.toFixed(2)}` : "Fetching..."}
                      </span>{" "}
                      · {EPOCH_PROFILES[mode].title} ({deductiblePct}%–{capPct}%)
                    </div>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-num text-slate-500">
                  <Sparkles className="w-3 h-3 text-[#00F5A0]/80" />
                  <span>Drag chart or slider</span>
                </div>
              </div>

              {/* Interactive Canvas Container */}
              <div
                ref={overlayRef}
                onPointerDown={(e) => {
                  setDragging(true);
                  updateGapFromPointer(e.clientY);
                }}
                className="relative my-4 h-[255px] sm:h-[275px] w-full rounded-xl overflow-hidden bg-[#030508] border border-white/[0.06] select-none cursor-ns-resize touch-none"
                title="Drag vertically to crash the reopen price"
              >
                <canvas ref={canvasRef} className="w-full h-full block" />
                <div className="pointer-events-none absolute top-3 left-3">
                  <span className="text-[10px] font-mono-num px-2 py-0.5 rounded bg-black/70 text-slate-400">
                    BLK {blockNumber ? blockNumber.toLocaleString() : "SYNC"}
                  </span>
                </div>
                <div className="pointer-events-none absolute top-3 right-3">
                  <span
                    className="text-[10px] font-mono-num font-semibold px-2 py-0.5 rounded border"
                    style={{
                      color: severityColor,
                      borderColor: `${severityColor}44`,
                      backgroundColor: `${severityColor}12`,
                    }}
                  >
                    {severityLabel}
                  </span>
                </div>
              </div>

              {/* Precision Slider + Shock Presets */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <TrendingDown className="w-4 h-4" style={{ color: severityColor }} />
                    <span className="text-[11px] font-mono-num uppercase tracking-wider text-slate-400">
                      Simulated Reopen Gap
                    </span>
                    <span
                      className="text-lg font-mono-num font-bold"
                      style={{ color: severityColor }}
                    >
                      -{simulatedGapPct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setSimulatedGapPct(p.value)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-mono-num font-medium transition-all cursor-pointer ${
                          Math.abs(simulatedGapPct - p.value) < 0.15
                            ? "bg-white/10 text-white"
                            : "bg-transparent text-slate-500 hover:text-slate-200 hover:bg-white/[0.04]"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <input
                  type="range"
                  min={0}
                  max={20}
                  step={0.1}
                  value={simulatedGapPct}
                  onChange={(e) => setSimulatedGapPct(parseFloat(e.target.value))}
                  className="gap-slider"
                  style={
                    {
                      "--thumb-color": severityColor,
                      background: `linear-gradient(90deg, #00F5A0 0%, #FFB020 ${(deductiblePct / 20) * 100}%, #FF3366 ${(capPct / 20) * 100}%, #FF3366 100%)`,
                    } as React.CSSProperties
                  }
                  aria-label="Simulated Reopen Gap Percentage"
                />

                {/* USDG Payout Shield Unified Readout Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 rounded-xl bg-white/[0.02] border border-white/[0.06] divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06] overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setNotionalUsd((v) => (v === 10000 ? 25000 : v === 25000 ? 1000 : 10000))
                    }
                    title="Click to switch notional ($1K / $10K / $25K)"
                    className="p-3 text-left hover:bg-white/[0.025] transition-colors cursor-pointer"
                  >
                    <div className="text-[10px] font-mono-num text-slate-500 uppercase tracking-wider">
                      Notional
                    </div>
                    <div className="text-sm sm:text-base font-mono-num font-semibold text-white mt-1">
                      ${notionalUsd.toLocaleString()}
                    </div>
                  </button>

                  <div className="p-3">
                    <div className="text-[10px] font-mono-num text-slate-500 uppercase tracking-wider">
                      Est. Premium
                    </div>
                    <div className="text-sm sm:text-base font-mono-num font-semibold text-slate-200 mt-1">
                      ${quote.premiumUsd.toFixed(2)}
                      <span className="text-[10px] text-slate-500 ml-1">
                        ({(quote.rateBps / 100).toFixed(2)}%)
                      </span>
                    </div>
                  </div>

                  <div className="p-3 bg-[#00F5A0]/[0.06]">
                    <div className="text-[10px] font-mono-num text-[#00F5A0]/90 uppercase tracking-wider">
                      USDG Payout
                    </div>
                    <div className="text-base sm:text-lg font-mono-num font-bold text-[#00F5A0] mt-0.5">
                      ${quote.payoutUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </div>
                  </div>

                  <div className="p-3">
                    <div className="text-[10px] font-mono-num text-slate-500 uppercase tracking-wider">
                      Shield Multiple
                    </div>
                    <div
                      className="text-sm sm:text-base font-mono-num font-semibold mt-1"
                      style={{ color: quote.roiMultiple > 0 ? "#00D9F5" : "#64748B" }}
                    >
                      {quote.roiMultiple > 0 ? `${quote.roiMultiple.toFixed(1)}x` : "0.0x"}
                    </div>
                  </div>
                </div>

                {/* Animated USDG Shield Fill Bar */}
                <div>
                  <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-500 mb-1.5">
                    <span>USDG PAYOUT SHIELD ACTIVATION</span>
                    <span className="text-[#00F5A0] font-semibold">
                      {quote.payoutRatioPct.toFixed(1)}% OF NOTIONAL
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/[0.05] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-150"
                      style={{
                        width: `${Math.max(2, quote.payoutRatioPct)}%`,
                        background:
                          quote.payoutRatioPct > 0
                            ? "linear-gradient(90deg, #00D9F5 0%, #00F5A0 100%)"
                            : "rgba(148,163,184,0.25)",
                        boxShadow:
                          quote.payoutRatioPct > 0
                            ? "0 0 14px rgba(0, 245, 160, 0.55)"
                            : "none",
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
