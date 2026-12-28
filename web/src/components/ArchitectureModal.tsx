import React from "react";
import { X, ShieldCheck, ExternalLink, CheckCircle2, Cpu } from "lucide-react";
import { USDG_ADDRESS, USDG_USD_FEED_MAINNET } from "../config/chains";

interface Props {
  open: boolean;
  onClose: () => void;
}

export const ArchitectureModal: React.FC<Props> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="hud-panel hud-brackets w-full max-w-2xl rounded-2xl p-6 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#00F5A0]" />
            <h3 className="font-display text-xl font-bold text-white tracking-[-0.03em]">
              Architecture, Settlement &amp; Phase 1 Security
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-5 mt-5 text-sm text-slate-300">
          {/* Phase 1 Audit & Test Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { label: "SOLIDITY 0.8.26", val: "1,566 LOC" },
              { label: "FUZZ SUITE", val: "1,536 Runs" },
              { label: "INVARIANTS", val: "4,096 Calls" },
              { label: "SLITHER AUDIT", val: "0 High / 0 Med" },
            ].map((s) => (
              <div key={s.label} className="p-3 rounded-xl bg-[#030508] border border-white/[0.08]">
                <div className="text-[10px] font-mono-num text-slate-500">{s.label}</div>
                <div className="text-sm font-mono-num font-bold text-[#00F5A0] mt-0.5">{s.val}</div>
              </div>
            ))}
          </div>

          <div className="space-y-2.5 text-xs leading-relaxed">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#00F5A0] shrink-0 mt-0.5" />
              <span>
                <strong className="text-white">Strict Solvency Invariant:</strong>{" "}
                <code className="text-[#00D9F5]">usdg.balanceOf(vault) &gt;= vault.totalReserved()</code>{" "}
                proven across 64 stateful invariant runs (4,096 randomized calls, 0 reverts).
              </span>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#00F5A0] shrink-0 mt-0.5" />
              <span>
                <strong className="text-white">1-TX EIP-2612 USDG Permit Verified on RH Mainnet Fork:</strong>{" "}
                Tested end-to-end against live Paxos USDG on Robinhood Chain Mainnet (4663) with zero
                prior approval.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#00F5A0] shrink-0 mt-0.5" />
              <span>
                <strong className="text-white">Session-Aware Chainlink Settlement:</strong>{" "}
                Uses Chainlink 24/5 feeds with round completeness, <code className="text-[#00D9F5]">oraclePaused()</code>{" "}
                corporate-action checks, and USDG/USD <code className="text-[#00D9F5]">[$0.98, $1.02]</code> depeg guard.
              </span>
            </div>
          </div>

          {/* Verified On-Chain Links */}
          <div className="p-3.5 rounded-xl bg-[#030508] border border-white/[0.08] space-y-2 text-xs font-mono-num">
            <div className="text-[10px] text-slate-500 uppercase flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-[#00D9F5]" /> VERIFIED ROBINHOOD CHAIN CONTRACTS
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Paxos USDG (Mainnet 4663)</span>
              <a
                href={`https://robinhoodchain.blockscout.com/token/${USDG_ADDRESS.mainnet}`}
                target="_blank"
                rel="noreferrer"
                className="text-[#00F5A0] hover:underline inline-flex items-center gap-1"
              >
                0x5fc5...d168 <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">USDG / USD Chainlink Feed</span>
              <a
                href={`https://robinhoodchain.blockscout.com/address/${USDG_USD_FEED_MAINNET}`}
                target="_blank"
                rel="noreferrer"
                className="text-[#00D9F5] hover:underline inline-flex items-center gap-1"
              >
                0x61B7...9aD2 <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Robinhood Chain Explorer</span>
              <a
                href="https://robinhoodchain.blockscout.com"
                target="_blank"
                rel="noreferrer"
                className="text-slate-200 hover:underline inline-flex items-center gap-1"
              >
                robinhoodchain.blockscout.com <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Eligibility Notice: Robinhood Stock Tokens are tokenized debt securities issued by
            Robinhood Assets (Jersey) Ltd. and are not offered to US persons. StaRK GapCover settles
            exclusively in Paxos USDG against public Chainlink Data Feeds.
          </p>
        </div>
      </div>
    </div>
  );
};
