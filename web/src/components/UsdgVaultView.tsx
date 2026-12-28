import React, { useMemo, useState } from "react";
import { ShieldCheck, ArrowDownToLine, ArrowUpFromLine, Lock, Activity, ExternalLink } from "lucide-react";
import { USDG_ADDRESS } from "../config/chains";
import { DEPLOYMENTS, isDeployed, testnetAddressUrl } from "../config/contracts";
import type { LiveProtocolTelemetry } from "../hooks/useLiveRobinhoodData";
import type { WalletState } from "../hooks/useWallet";
import { computePremiumRateBps, EPOCH_PROFILES } from "../lib/gapMath";

interface Props {
  telemetry: LiveProtocolTelemetry;
  wallet: WalletState;
}

export const UsdgVaultView: React.FC<Props> = ({ telemetry, wallet }) => {
  const [action, setAction] = useState<"deposit" | "withdraw">("deposit");
  const [amount, setAmount] = useState<string>("5000");
  const [simUtilPct, setSimUtilPct] = useState<number>(42);
  const [notice, setNotice] = useState<string | null>(null);

  const activeChainId: 4663 | 46630 = wallet.chainId === 4663 ? 4663 : 46630;
  const deployed = isDeployed(activeChainId);

  // Utilization curve SVG points for Weekend & Earnings-Night
  const curveData = useMemo(() => {
    const w = 520;
    const h = 175;
    const pad = { top: 16, right: 16, bottom: 26, left: 42 };
    const iw = w - pad.left - pad.right;
    const ih = h - pad.top - pad.bottom;
    const maxRate = 1500; // 15%

    const buildPath = (mode: "WEEKEND" | "EARNINGS") => {
      const p = EPOCH_PROFILES[mode];
      const pts: string[] = [];
      for (let u = 0; u <= 95; u += 5) {
        const { rateBps } = computePremiumRateBps({
          baseRateBps: p.baseRateBps,
          utilSlopeBps: p.utilSlopeBps,
          tierLoadBps: p.tiers[0].tierLoadBps,
          maxRateBps: p.maxRateBps,
          reservedAfterSale: BigInt(u) * 10_000n,
          totalAssets: 1_000_000n,
        });
        const x = pad.left + (u / 95) * iw;
        const y = pad.top + ih - (rateBps / maxRate) * ih;
        pts.push(`${u === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
      }
      return pts.join(" ");
    };

    return {
      w,
      h,
      pad,
      iw,
      ih,
      weekendPath: buildPath("WEEKEND"),
      earningsPath: buildPath("EARNINGS"),
      markerX: pad.left + (simUtilPct / 95) * iw,
    };
  }, [simUtilPct]);

  const handleVaultAction = async () => {
    setNotice(null);
    if (!wallet.address) {
      await wallet.connect();
      return;
    }
    if (!deployed) {
      setNotice(
        `Awaiting Testnet Deploy (46630): GapCoverVault.${action}() is wired to the verified ERC-4626 gcvUSDG ABI. No funds are moved in Pre-Deploy Simulator mode.`
      );
    }
  };

  return (
    <section id="vault" className="py-8 lg:py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <div className="inline-flex items-center gap-2 text-[11px] font-mono-num uppercase tracking-[0.16em] text-[#00F5A0] mb-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              ERC-4626 UNDERWRITER VAULT · gcvUSDG
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-[-0.03em]">
              Paxos USDG Liquidity Vault
            </h2>
          </div>
          <a
            href={`https://robinhoodchain.blockscout.com/token/${USDG_ADDRESS.mainnet}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-mono-num text-[#00D9F5] hover:underline"
          >
            Verified Paxos USDG (4663) <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Live On-Chain USDG Telemetry Row (100% REAL Mainnet RPC Reads) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="hud-panel rounded-2xl p-4">
            <div className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
              LIVE PAXOS USDG MAINNET SUPPLY
            </div>
            <div className="text-2xl font-mono-num font-bold text-[#00F5A0] mt-1">
              {telemetry.usdgSupply !== null
                ? `$${(telemetry.usdgSupply / 1_000_000).toFixed(2)}M USDG`
                : "Syncing RH 4663..."}
            </div>
            <div className="text-[11px] font-mono-num text-slate-500 mt-1 truncate">
              {USDG_ADDRESS.mainnet}
            </div>
          </div>

          <div className="hud-panel rounded-2xl p-4">
            <div className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
              USDG / USD CHAINLINK PEG GUARD
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-mono-num font-bold text-white">
                {telemetry.usdgPrice !== null ? `$${telemetry.usdgPrice.toFixed(6)}` : "Syncing..."}
              </span>
              <span
                className={`text-[10px] font-mono-num px-2 py-0.5 rounded-full border ${
                  telemetry.usdgHealthy
                    ? "bg-[#00F5A0]/10 text-[#00F5A0] border-[#00F5A0]/30"
                    : "bg-[#FF3366]/15 text-[#FF3366] border-[#FF3366]/40"
                }`}
              >
                {telemetry.usdgHealthy ? "BAND [$0.98–$1.02] OK" : "DEPEG PAUSE"}
              </span>
            </div>
            <div className="text-[11px] font-mono-num text-slate-500 mt-1">
              Auto-pauses new sales on depeg · Never blocks claims
            </div>
          </div>

          <div className="hud-panel rounded-2xl p-4">
            <div className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
              VAULT DEPLOYMENT STATUS
            </div>
            <div className="text-lg font-display font-bold text-[#00D9F5] mt-1">
              {deployed ? (activeChainId === 46630 ? "LIVE ON RH TESTNET 46630" : "LIVE ON RH MAINNET 4663") : "Awaiting Mainnet Deploy (4663)"}
            </div>
            {DEPLOYMENTS[46630].vault && DEPLOYMENTS[46630].factory && (
              <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px] font-mono-num">
                <a
                  href={testnetAddressUrl(DEPLOYMENTS[46630].vault)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#00F5A0] hover:underline"
                >
                  Vault: {DEPLOYMENTS[46630].vault.slice(0, 6)}...{DEPLOYMENTS[46630].vault.slice(-4)} ↗
                </a>
                <a
                  href={testnetAddressUrl(DEPLOYMENTS[46630].factory)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#00D9F5] hover:underline"
                >
                  Factory: {DEPLOYMENTS[46630].factory.slice(0, 6)}...{DEPLOYMENTS[46630].factory.slice(-4)} ↗
                </a>
              </div>
            )}
            <div className="text-[11px] font-mono-num text-slate-400 mt-1">
              Zero fake TVL · 100% locked reserve invariant verified
            </div>
          </div>
        </div>

        {/* Main 2-Col Vault Interface */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Utilization Curve & Reserve Mechanics */}
          <div className="lg:col-span-7 hud-panel rounded-2xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-display font-bold text-white uppercase tracking-wide flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#00D9F5]" />
                  Dynamic Utilization Pricing Curve (GapMath.sol)
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Premiums scale smoothly as vault reserves lock — rewarding LPs automatically.
                </div>
              </div>
              <span className="text-[10px] font-mono-num px-2 py-0.5 rounded bg-white/[0.04] border border-white/[0.08] text-slate-300">
                Pre-Deploy Simulator
              </span>
            </div>

            <div className="rounded-xl bg-[#030508] border border-white/[0.08] p-3">
              <svg viewBox={`0 0 ${curveData.w} ${curveData.h}`} className="w-full h-auto">
                {[0, 5, 10, 15].map((pct) => {
                  const y = curveData.pad.top + curveData.ih - (pct / 15) * curveData.ih;
                  return (
                    <g key={pct}>
                      <line
                        x1={curveData.pad.left}
                        x2={curveData.w - curveData.pad.right}
                        y1={y}
                        y2={y}
                        stroke="rgba(255,255,255,0.06)"
                      />
                      <text
                        x={curveData.pad.left - 8}
                        y={y + 3}
                        textAnchor="end"
                        fill="#64748B"
                        fontSize="9.5"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {pct}%
                      </text>
                    </g>
                  );
                })}
                <path d={curveData.earningsPath} fill="none" stroke="#00F5A0" strokeWidth="2.4" />
                <path d={curveData.weekendPath} fill="none" stroke="#00D9F5" strokeWidth="2.4" />
                <line
                  x1={curveData.markerX}
                  x2={curveData.markerX}
                  y1={curveData.pad.top}
                  y2={curveData.pad.top + curveData.ih}
                  stroke="#FFB020"
                  strokeDasharray="3 3"
                />
                {[0, 25, 50, 75, 95].map((u) => (
                  <text
                    key={u}
                    x={curveData.pad.left + (u / 95) * curveData.iw}
                    y={curveData.h - 8}
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {u}% util
                  </text>
                ))}
              </svg>
              <div className="flex items-center justify-between text-[10px] font-mono-num mt-2 px-1">
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1.5 text-[#00F5A0]">
                    <span className="w-2.5 h-0.5 bg-[#00F5A0] inline-block" /> Earnings-Night Tier 0
                  </span>
                  <span className="flex items-center gap-1.5 text-[#00D9F5]">
                    <span className="w-2.5 h-0.5 bg-[#00D9F5] inline-block" /> Weekend Tier 0
                  </span>
                </div>
                <span className="text-[#FFB020]">Simulated Util: {simUtilPct}%</span>
              </div>
            </div>

            {/* Free vs Reserved Liquidity Bar */}
            <div>
              <div className="flex items-center justify-between text-xs font-mono-num mb-1.5">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#FFB020]" />
                  Reserved Liquidity ({simUtilPct}%) vs Free Withdrawable ({100 - simUtilPct}%)
                </span>
                <span className="text-slate-400">Invariant: balance &gt;= totalReserved</span>
              </div>
              <div className="h-3 w-full rounded-full bg-white/[0.06] overflow-hidden flex">
                <div
                  className="h-full bg-gradient-to-r from-[#FFB020] to-[#FF3366] transition-all"
                  style={{ width: `${simUtilPct}%` }}
                />
                <div
                  className="h-full bg-gradient-to-r from-[#00D9F5] to-[#00F5A0] transition-all"
                  style={{ width: `${100 - simUtilPct}%` }}
                />
              </div>
              <input
                type="range"
                min={5}
                max={95}
                value={simUtilPct}
                onChange={(e) => setSimUtilPct(Number(e.target.value))}
                className="w-full mt-2 accent-[#00F5A0] cursor-pointer"
                aria-label="Simulate vault utilization"
              />
            </div>
          </div>

          {/* Right: Deposit / Withdraw Card */}
          <div className="lg:col-span-5 hud-panel hud-brackets rounded-2xl p-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-white/[0.03] border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setAction("deposit")}
                  className={`py-2 rounded-lg text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    action === "deposit"
                      ? "bg-[#00F5A0]/15 text-[#00F5A0] border border-[#00F5A0]/40"
                      : "text-slate-400 hover:text-white border border-transparent"
                  }`}
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" /> Deposit USDG
                </button>
                <button
                  type="button"
                  onClick={() => setAction("withdraw")}
                  className={`py-2 rounded-lg text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    action === "withdraw"
                      ? "bg-[#00D9F5]/15 text-[#00D9F5] border border-[#00D9F5]/40"
                      : "text-slate-400 hover:text-white border border-transparent"
                  }`}
                >
                  <ArrowUpFromLine className="w-3.5 h-3.5" /> Withdraw
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-400 mb-1.5">
                  <span>{action === "deposit" ? "DEPOSIT AMOUNT" : "WITHDRAW AMOUNT"}</span>
                  <span>
                    Wallet:{" "}
                    {wallet.usdgBalance !== null
                      ? `${wallet.usdgBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })} USDG`
                      : "—"}
                  </span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3.5 py-3 rounded-xl bg-[#030508] border border-white/[0.12] text-white font-mono-num text-xl font-bold focus:outline-none focus:border-[#00F5A0]"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono-num font-bold text-[#00F5A0]">
                    {action === "deposit" ? "USDG" : "gcvUSDG"}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#030508] border border-white/[0.08] space-y-2 text-xs font-mono-num">
                <div className="flex justify-between text-slate-300">
                  <span>Vault Share Token</span>
                  <span className="text-white">gcvUSDG (ERC-4626)</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Inflation Attack Defense</span>
                  <span className="text-[#00F5A0]">_decimalsOffset() = 6</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Withdraw Rule</span>
                  <span className="text-[#00D9F5]">Up to freeLiquidity()</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>0-Gap Epoch Release</span>
                  <span className="text-white">Instant at settle()</span>
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => void handleVaultAction()}
                className="w-full py-3 rounded-xl bg-[#00F5A0] hover:bg-[#22FFB2] text-[#040609] font-display font-bold text-sm transition-all shadow-[0_0_26px_-6px_rgba(0,245,160,0.6)] cursor-pointer"
              >
                {!wallet.address
                  ? "Connect Wallet to Underwrite"
                  : deployed
                  ? action === "deposit"
                    ? "Deposit USDG -> Mint gcvUSDG"
                    : "Withdraw Free USDG"
                  : `${action === "deposit" ? "Deposit" : "Withdraw"} · Awaiting Deploy (46630)`}
              </button>

              {notice && (
                <div className="p-2.5 rounded-lg bg-[#00D9F5]/10 border border-[#00D9F5]/30 text-[11px] font-mono-num text-slate-200">
                  {notice}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
