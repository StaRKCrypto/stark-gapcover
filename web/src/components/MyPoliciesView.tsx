import React from "react";
import { FileCheck2, Wallet, ShieldAlert, CheckCircle2, RefreshCw, Clock } from "lucide-react";
import { isDeployed } from "../config/contracts";
import type { WalletState } from "../hooks/useWallet";

interface Props {
  wallet: WalletState;
  onExploreMarkets: () => void;
}

const LIFECYCLE_STEPS = [
  {
    state: "OPEN",
    color: "#00D9F5",
    icon: Clock,
    title: "Sale Window Open",
    desc: "Buyers mint transferable ERC-721 GapCover policies in 1 transaction via EIP-2612 USDG permit. Premiums remain escrowed in GapCoverMarket.",
  },
  {
    state: "LOCKED",
    color: "#FFB020",
    icon: ShieldAlert,
    title: "Close Reference Fixed",
    desc: "At Fri 16:00 ET close (or pre-earnings bell), fixReference() records the exact Chainlink closing round while vault reserves lock 100% of max payout.",
  },
  {
    state: "SETTLED",
    color: "#00F5A0",
    icon: CheckCircle2,
    title: "Chainlink Reopen -> claim()",
    desc: "At reopen, settle() reads the first fresh Chainlink round. If downside gap exceeds your deductible, call claim(policyId) for instant USDG payout. 0-gap epochs release vault reserves immediately.",
  },
  {
    state: "VOIDED",
    color: "#FF3366",
    icon: RefreshCw,
    title: "Corporate Action / Stale -> refund()",
    desc: "If oraclePaused() stays true or Chainlink misses settleDeadline, voidEpoch() unlocks 100% trustless premium refunds (including protocol fee share) via refund(policyId).",
  },
];

export const MyPoliciesView: React.FC<Props> = ({ wallet, onExploreMarkets }) => {
  const activeChainId: 4663 | 46630 = wallet.chainId === 4663 ? 4663 : 46630;
  const deployed = isDeployed(activeChainId);

  return (
    <section id="policies" className="py-8 lg:py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <div className="inline-flex items-center gap-2 text-[11px] font-mono-num uppercase tracking-[0.16em] text-[#00D9F5] mb-1.5">
              <FileCheck2 className="w-3.5 h-3.5" />
              TRANSFERABLE ERC-721 POLICIES · CLAIM &amp; REFUND
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-[-0.03em]">
              My GapCover Policies
            </h2>
          </div>
          <span className="text-[11px] font-mono-num px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-slate-300 self-start sm:self-auto">
            {deployed ? (activeChainId === 46630 ? "LIVE ON RH TESTNET 46630" : "LIVE ON RH MAINNET 4663") : "Awaiting Mainnet Deploy (4663)"}
          </span>
        </div>

        {/* Wallet / Policy Status Panel */}
        <div className="hud-panel hud-brackets rounded-2xl p-6 mb-6">
          {!wallet.address ? (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Connect your wallet to inspect ERC-721 policies
                </h3>
                <p className="text-sm text-slate-400 mt-1 max-w-xl">
                  Supports Zerion, MetaMask, and Rabby on Robinhood Chain Testnet (46630) and
                  Mainnet (4663). Claim settled USDG payouts via <code className="text-[#00F5A0]">claim(policyId)</code> or
                  voided refunds via <code className="text-[#00D9F5]">refund(policyId)</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void wallet.connect()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00F5A0] text-[#040609] font-display font-bold text-sm hover:bg-[#22FFB2] transition-all cursor-pointer shrink-0"
              >
                <Wallet className="w-4 h-4" />
                Connect Wallet
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-mono-num text-[#00F5A0] mb-1">
                  CONNECTED: {wallet.address}
                </div>
                <h3 className="font-display text-lg font-bold text-white">
                  {deployed
                    ? "0 Active GapCover Policy NFTs"
                    : "Pre-Deploy Mode — 0 On-Chain Policies Yet"}
                </h3>
                <p className="text-sm text-slate-400 mt-1">
                  Connected to verified contracts on Robinhood Chain Testnet (46630). Your minted Policy NFTs, live epoch status, and 1-click{" "}
                  <code className="text-[#00F5A0]">claim()</code> /{" "}
                  <code className="text-[#00D9F5]">refund()</code> actions appear here automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={onExploreMarkets}
                className="px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.12] text-white font-display font-semibold text-sm hover:border-[#00F5A0]/45 transition-all cursor-pointer shrink-0"
              >
                Explore Live Markets
              </button>
            </div>
          )}
        </div>

        {/* Deterministic Epoch State Machine */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {LIFECYCLE_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.state} className="hud-panel rounded-2xl p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span
                      className="text-[10px] font-mono-num font-bold px-2 py-0.5 rounded border"
                      style={{
                        color: step.color,
                        borderColor: `${step.color}44`,
                        backgroundColor: `${step.color}12`,
                      }}
                    >
                      {step.state}
                    </span>
                    <Icon className="w-4 h-4" style={{ color: step.color }} />
                  </div>
                  <h4 className="font-display font-bold text-sm text-white mb-1.5">{step.title}</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">{step.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
