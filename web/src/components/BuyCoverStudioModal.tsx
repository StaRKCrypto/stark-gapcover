import React, { useMemo, useState } from "react";
import { X, Zap, ExternalLink, ShieldCheck, AlertCircle, CheckCircle2 } from "lucide-react";
import { parseUnits } from "viem";
import type { EpochMode } from "../config/chains";
import { DEPLOYMENTS, isDeployed } from "../config/contracts";
import type { LiveStockData } from "../hooks/useLiveRobinhoodData";
import type { WalletState } from "../hooks/useWallet";
import { EPOCH_PROFILES, simulateCoverQuote } from "../lib/gapMath";
import { PayoffCurveSvg } from "./PayoffCurveSvg";

interface Props {
  stock: LiveStockData | null;
  initialMode: EpochMode;
  initialGapPct?: number;
  wallet: WalletState;
  onClose: () => void;
}

export const BuyCoverStudioModal: React.FC<Props> = ({
  stock,
  initialMode,
  initialGapPct = 6.0,
  wallet,
  onClose,
}) => {
  const [mode, setMode] = useState<EpochMode>(
    stock && !stock.supportedModes.includes(initialMode) ? "WEEKEND" : initialMode
  );
  const [tierIndex, setTierIndex] = useState<number>(0);
  const [notionalUsd, setNotionalUsd] = useState<number>(5000);
  const [utilPct, setUtilPct] = useState<number>(35);
  const [inspectGapPct, setInspectGapPct] = useState<number>(initialGapPct);
  const [txMessage, setTxMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const refPrice = stock?.price ?? 100;
  const activeChainId: 4663 | 46630 = wallet.chainId === 4663 ? 4663 : 46630;
  const deployed = isDeployed(activeChainId);

  const quote = useMemo(
    () =>
      simulateCoverQuote({
        mode,
        tierIndex,
        notionalUsd,
        refPriceUsd: refPrice,
        reopenPriceUsd: refPrice * (1 - inspectGapPct / 100),
        utilizationRatio: utilPct / 100,
      }),
    [mode, tierIndex, notionalUsd, refPrice, inspectGapPct, utilPct]
  );

  if (!stock) return null;

  const profile = EPOCH_PROFILES[mode];

  const handleBuyWithPermit = async () => {
    setTxMessage(null);
    if (!wallet.address) {
      await wallet.connect();
      return;
    }
    if (!deployed) {
      setTxMessage(
        "Awaiting Testnet Deploy (46630): Contracts are built & audited (Phase 1), and buyCoverWithPermit() is wired to EIP-2612 USDG Permit. Deploy addresses into src/config/contracts.ts to execute live on-chain."
      );
      return;
    }
    const marketAddr = DEPLOYMENTS[activeChainId].markets[stock.symbol];
    if (!marketAddr) {
      setTxMessage(`Market contract for ${stock.symbol} not registered on chain ${activeChainId}.`);
      return;
    }
    setSubmitting(true);
    try {
      const deadline = BigInt(Math.floor(Date.now() / 1000) + 1200);
      const maxPremium6 = parseUnits((quote.premiumUsd * 1.02).toFixed(6), 6);
      await wallet.signUsdgPermit({
        spender: marketAddr,
        value: maxPremium6,
        deadline,
        targetChainId: activeChainId,
      });
      setTxMessage("EIP-2612 Permit signed. Ready to broadcast buyCoverWithPermit().");
    } catch (err) {
      setTxMessage(err instanceof Error ? err.message : "Permit signing cancelled");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="hud-panel hud-brackets w-full max-w-3xl rounded-2xl p-5 sm:p-6 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="font-display text-2xl font-bold text-white tracking-[-0.03em]">
                {stock.symbol} Gap Cover Studio
              </span>
              <span className="text-[10px] font-mono-num px-2 py-0.5 rounded-full bg-[#00F5A0]/15 text-[#00F5A0] border border-[#00F5A0]/35">
                {stock.price !== null ? `LIVE $${stock.price.toFixed(2)}` : "SYNCING"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num text-slate-400 mt-1">
              <span>{stock.name}</span>
              <a
                href={`https://robinhoodchain.blockscout.com/address/${stock.feed}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#00D9F5] hover:underline"
              >
                Chainlink Feed <ExternalLink className="w-3 h-3" />
              </a>
              <span className="text-amber-300/90">
                {deployed ? (activeChainId === 46630 ? "LIVE ON RH TESTNET 46630" : "LIVE ON RH MAINNET 4663") : "Awaiting Mainnet Deploy (4663)"}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-slate-300 cursor-pointer"
            aria-label="Close studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode + Tiers */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 mt-5">
          <div className="md:col-span-7 space-y-4">
            {/* Epoch Switcher */}
            <div className="grid grid-cols-2 gap-2">
              {(["WEEKEND", "EARNINGS"] as EpochMode[]).map((m) => {
                const supported = stock.supportedModes.includes(m);
                const active = mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={!supported}
                    onClick={() => {
                      setMode(m);
                      setTierIndex(0);
                    }}
                    className={`px-3 py-2 rounded-xl text-left border transition-all ${
                      !supported
                        ? "opacity-40 cursor-not-allowed border-white/[0.05] bg-white/[0.01]"
                        : active
                        ? "bg-[#00F5A0]/12 border-[#00F5A0]/45 text-white cursor-pointer"
                        : "bg-white/[0.025] border-white/[0.08] text-slate-400 hover:text-white cursor-pointer"
                    }`}
                  >
                    <div className="text-xs font-display font-bold">
                      {m === "WEEKEND" ? "Weekend & Holiday" : "Earnings-Night"}
                    </div>
                    <div className="text-[10px] font-mono-num text-slate-400">
                      {m === "WEEKEND" ? "2%/3%/5% -> 8% Cap" : "3%/5%/7% -> 15% Cap"}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Tier Cards */}
            <div className="grid grid-cols-3 gap-2">
              {profile.tiers.map((t, idx) => {
                const active = idx === tierIndex;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTierIndex(idx)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? "bg-[#00D9F5]/12 border-[#00D9F5]/50 text-white"
                        : "bg-white/[0.02] border-white/[0.07] text-slate-400 hover:border-white/20"
                    }`}
                  >
                    <div className="text-[11px] font-display font-bold">{t.label}</div>
                    <div className="text-xs font-mono-num text-[#00F5A0] mt-0.5">
                      -{t.deductibleBps / 100}% → -{t.capBps / 100}%
                    </div>
                    <div className="text-[10px] font-mono-num text-slate-400 mt-0.5">
                      +{t.tierLoadBps} bps load
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Interactive SVG Payoff Curve */}
            <PayoffCurveSvg
              mode={mode}
              tierIndex={tierIndex}
              notionalUsd={notionalUsd}
              refPriceUsd={refPrice}
              utilizationRatio={utilPct / 100}
              activeGapPct={inspectGapPct}
              onChangeGapPct={setInspectGapPct}
            />

            {/* Inspect readout */}
            <div className="flex items-center justify-between text-xs font-mono-num px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.07]">
              <span className="text-slate-400">
                At <span className="text-white">-{inspectGapPct.toFixed(1)}%</span> reopen (
                <span className="text-white">
                  ${(refPrice * (1 - inspectGapPct / 100)).toFixed(2)}
                </span>
                ):
              </span>
              <span className="text-[#00F5A0] font-bold">
                Payout ${quote.payoutUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })}{" "}
                USDG ({quote.roiMultiple.toFixed(1)}x)
              </span>
            </div>
          </div>

          {/* Right Checkout Column */}
          <div className="md:col-span-5 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              {/* Notional Input */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-400 mb-1.5">
                  <span>COVER NOTIONAL (USDG)</span>
                  <span>MAX PAYOUT</span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={100}
                    max={250000}
                    step={500}
                    value={notionalUsd}
                    onChange={(e) => setNotionalUsd(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#030508] border border-white/[0.12] text-white font-mono-num text-lg font-bold focus:outline-none focus:border-[#00F5A0]"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono-num text-[#00F5A0] font-bold">
                    USDG
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 mt-2">
                  {[1000, 5000, 10000, 25000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setNotionalUsd(amt)}
                      className={`py-1 rounded-lg text-[11px] font-mono-num border cursor-pointer ${
                        notionalUsd === amt
                          ? "bg-[#00F5A0]/15 border-[#00F5A0]/40 text-[#00F5A0]"
                          : "bg-white/[0.025] border-white/[0.07] text-slate-400 hover:text-white"
                      }`}
                    >
                      ${amt / 1000}K
                    </button>
                  ))}
                </div>
              </div>

              {/* Vault Utilization Simulator Slider */}
              <div>
                <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400 mb-1">
                  <span>SIMULATED VAULT UTILIZATION</span>
                  <span className="text-[#00D9F5]">{utilPct}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={90}
                  value={utilPct}
                  onChange={(e) => setUtilPct(Number(e.target.value))}
                  className="w-full accent-[#00D9F5] cursor-pointer"
                />
              </div>

              {/* Exact GapMath Breakdown */}
              <div className="p-3.5 rounded-xl bg-[#030508] border border-white/[0.08] space-y-2 text-xs font-mono-num">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 pb-1 border-b border-white/[0.06]">
                  GAPMATH.SOL PREMIUM BREAKDOWN (CEIL)
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Base Rate</span>
                  <span>{(profile.baseRateBps / 100).toFixed(2)}%</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Utilization Slope ({utilPct}%)</span>
                  <span>+{(quote.utilComponentBps / 100).toFixed(2)}%</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Tier Load ({quote.tier.label})</span>
                  <span>+{(quote.tier.tierLoadBps / 100).toFixed(2)}%</span>
                </div>
                <div className="flex justify-between text-white font-bold pt-2 border-t border-white/[0.08]">
                  <span>Total Premium ({(quote.rateBps / 100).toFixed(2)}%)</span>
                  <span className="text-[#00F5A0]">${quote.premiumUsd.toFixed(2)} USDG</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleBuyWithPermit()}
                className="w-full py-3 px-4 rounded-xl bg-[#00F5A0] hover:bg-[#22FFB2] text-[#040609] font-display font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-[0_0_28px_-6px_rgba(0,245,160,0.65)] cursor-pointer disabled:opacity-60"
              >
                <Zap className="w-4 h-4 fill-current" />
                {!wallet.address
                  ? "Connect Wallet · 1-Click USDG Permit"
                  : deployed
                  ? `Buy Cover · ${quote.premiumUsd.toFixed(2)} USDG (1-TX)`
                  : "1-Click Buy with USDG Permit (Pre-Deploy)"}
              </button>

              <div className="flex items-center justify-center gap-1.5 text-[10px] font-mono-num text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-[#00D9F5]" />
                Escrowed premium · 100% refund on corporate action / oracle void
              </div>

              {txMessage && (
                <div className="p-2.5 rounded-lg bg-[#00D9F5]/10 border border-[#00D9F5]/30 text-[11px] font-mono-num text-slate-200 flex items-start gap-2">
                  {deployed ? (
                    <CheckCircle2 className="w-4 h-4 text-[#00F5A0] shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-[#00D9F5] shrink-0 mt-0.5" />
                  )}
                  <span>{txMessage}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
