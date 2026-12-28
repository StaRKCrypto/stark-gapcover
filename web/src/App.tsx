import React, { useMemo, useState } from "react";
import { Shield, Wallet, RefreshCw, ExternalLink, Layers, Vault, FileCheck2, BookOpen } from "lucide-react";
import type { EpochMode } from "./config/chains";
import { USDG_ADDRESS } from "./config/chains";
import { DEPLOYMENTS, testnetAddressUrl } from "./config/contracts";
import { useLiveRobinhoodData } from "./hooks/useLiveRobinhoodData";
import { useWallet } from "./hooks/useWallet";
import { LiveTickerStrip } from "./components/LiveTickerStrip";
import { GapShockwaveHero } from "./components/GapShockwaveHero";
import { MarketsGrid } from "./components/MarketsGrid";
import { UsdgVaultView } from "./components/UsdgVaultView";
import { MyPoliciesView } from "./components/MyPoliciesView";
import { BuyCoverStudioModal } from "./components/BuyCoverStudioModal";
import { ArchitectureModal } from "./components/ArchitectureModal";

type ActiveTab = "markets" | "vault" | "policies";

export function App() {
  const telemetry = useLiveRobinhoodData();
  const wallet = useWallet();

  const [activeTab, setActiveTab] = useState<ActiveTab>("markets");
  const [heroSymbol, setHeroSymbol] = useState<string>("NVDA");
  const [heroMode, setHeroMode] = useState<EpochMode>("EARNINGS");
  const [studioState, setStudioState] = useState<{
    symbol: string;
    mode: EpochMode;
    gapPct?: number;
  } | null>(null);
  const [archOpen, setArchOpen] = useState<boolean>(false);

  const studioStock = useMemo(
    () =>
      studioState
        ? telemetry.stocks.find((s) => s.symbol === studioState.symbol) ?? null
        : null,
    [studioState, telemetry.stocks]
  );

  const openStudio = (symbol: string, mode: EpochMode, gapPct?: number) => {
    setStudioState({ symbol, mode, gapPct });
  };

  return (
    <div className="min-h-screen bg-[#040609] text-[#F1F5F9] hud-grid-bg relative">
      <div className="noise-overlay" aria-hidden="true" />

      {/* Live Kinetic Chainlink & USDG Ticker */}
      <LiveTickerStrip
        telemetry={telemetry}
        onSelectSymbol={(sym) => {
          setHeroSymbol(sym);
          openStudio(sym, heroMode);
        }}
      />

      {/* Top Glass Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#040609]/82 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#00F5A0]/25 to-[#00D9F5]/15 border border-[#00F5A0]/45 flex items-center justify-center shadow-[0_0_20px_-4px_rgba(0,245,160,0.6)]">
              <Shield className="w-5 h-5 text-[#00F5A0]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-base sm:text-lg tracking-[-0.03em] text-white">
                  StaRK GapCover
                </span>
              </div>
              <div className="text-[10px] font-mono-num text-[#00F5A0] tracking-wider uppercase">
                LIVE ON RH TESTNET 46630 · USDG
              </div>
            </div>
          </div>

          {/* Center Tabs */}
          <nav className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-white/[0.03] border border-white/[0.06]">
            {(
              [
                { id: "markets", label: "Markets", icon: Layers },
                { id: "vault", label: "USDG Vault", icon: Vault },
                { id: "policies", label: "My Policies", icon: FileCheck2 },
              ] as { id: ActiveTab; label: string; icon: React.FC<{ className?: string }> }[]
            ).map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-display font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    active
                      ? "bg-[#00F5A0]/15 text-[#00F5A0] border border-[#00F5A0]/35"
                      : "text-slate-400 hover:text-white border border-transparent"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setArchOpen(true)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-display font-semibold flex items-center gap-1.5 text-slate-400 hover:text-white transition-all cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Security
            </button>
          </nav>

          {/* Right: Network Switch + Wallet */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={telemetry.refresh}
              title="Refresh live Robinhood Chainlink RPC"
              className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.08] text-slate-400 hover:text-[#00F5A0] transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${telemetry.loading ? "animate-spin text-[#00F5A0]" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => void wallet.switchChain(wallet.chainId === 46630 ? 4663 : 46630)}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.08] text-[11px] font-mono-num text-slate-300 hover:border-[#00D9F5]/40 transition-colors cursor-pointer"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#00F5A0]" />
              {wallet.chainId === 4663
                ? "RH Mainnet 4663"
                : wallet.chainId === 46630
                ? "RH Testnet 46630"
                : "RH 4663 / 46630"}
            </button>

            {wallet.address ? (
              <button
                type="button"
                onClick={wallet.disconnect}
                className="px-3.5 py-2 rounded-xl bg-[#00F5A0]/15 border border-[#00F5A0]/40 text-xs font-mono-num font-bold text-[#00F5A0] cursor-pointer"
              >
                {wallet.address.slice(0, 6)}...{wallet.address.slice(-4)}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void wallet.connect()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#00F5A0] hover:bg-[#22FFB2] text-[#040609] font-display font-bold text-xs transition-all cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" />
                Connect Wallet
              </button>
            )}
          </div>
        </div>

        {/* Mobile Tab Strip */}
        <div className="md:hidden flex items-center gap-1 px-4 pb-2.5 overflow-x-auto">
          {(["markets", "vault", "policies"] as ActiveTab[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-3 py-1 rounded-lg text-xs font-display font-semibold capitalize ${
                activeTab === id
                  ? "bg-[#00F5A0]/15 text-[#00F5A0] border border-[#00F5A0]/35"
                  : "text-slate-400"
              }`}
            >
              {id === "vault" ? "USDG Vault" : id === "policies" ? "My Policies" : "Markets"}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setArchOpen(true)}
            className="px-3 py-1 rounded-lg text-xs font-display font-semibold text-slate-400"
          >
            Security
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main>
        {/* Hero with Live Animated Gap-Shockwave + Crash the Open Simulator */}
        <GapShockwaveHero
          stocks={telemetry.stocks}
          selectedSymbol={heroSymbol}
          onSelectSymbol={setHeroSymbol}
          mode={heroMode}
          onChangeMode={setHeroMode}
          usdgSupply={telemetry.usdgSupply}
          blockNumber={telemetry.blockNumber}
          onOpenStudio={(sym, m, g) => openStudio(sym, m, g)}
          onGoToVault={() => {
            setActiveTab("vault");
            window.setTimeout(() => {
              document.getElementById("vault")?.scrollIntoView({ behavior: "smooth" });
            }, 40);
          }}
        />

        {/* Active Tab View (Markets + Vault both accessible; default Markets shows MarketsGrid + compact Vault section below on scroll, or dedicated tab focus) */}
        {activeTab === "markets" && (
          <>
            <MarketsGrid
              stocks={telemetry.stocks}
              onOpenStudio={(sym, m) => openStudio(sym, m)}
            />
            <UsdgVaultView telemetry={telemetry} wallet={wallet} />
          </>
        )}

        {activeTab === "vault" && <UsdgVaultView telemetry={telemetry} wallet={wallet} />}

        {activeTab === "policies" && (
          <MyPoliciesView
            wallet={wallet}
            onExploreMarkets={() => setActiveTab("markets")}
          />
        )}
      </main>

      {/* Architecture & Security Footer */}
      <footer className="border-t border-white/[0.08] bg-[#030508]/90 mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 font-display font-bold tracking-[-0.03em] text-white text-base">
                <Shield className="w-4 h-4 text-[#00F5A0]" />
                StaRK GapCover · gapcover.stark-bot.com
              </div>
              <p className="text-xs font-mono-num text-slate-400 mt-1.5">
                Phase 1 Audited Core: 1,566 LOC · 11/11 Unit · 1,536 Fuzz · 4,096 Invariant Calls · 4/4 RH Mainnet Fork · Slither 0H/0M
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Robinhood Stock Tokens are not offered to US persons. Live Chainlink prices read directly from Robinhood Chain Mainnet (4663).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-mono-num">
              <button
                type="button"
                onClick={() => setArchOpen(true)}
                className="text-[#00F5A0] hover:underline cursor-pointer"
              >
                Architecture &amp; Audit
              </button>
              <a
                href={`https://robinhoodchain.blockscout.com/token/${USDG_ADDRESS.mainnet}`}
                target="_blank"
                rel="noreferrer"
                className="text-slate-300 hover:text-white inline-flex items-center gap-1"
              >
                Paxos USDG <ExternalLink className="w-3 h-3" />
              </a>
              {DEPLOYMENTS[46630].factory && (
                <a
                  href={testnetAddressUrl(DEPLOYMENTS[46630].factory)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#00F5A0] hover:underline inline-flex items-center gap-1"
                >
                  Factory (46630) <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {DEPLOYMENTS[46630].vault && (
                <a
                  href={testnetAddressUrl(DEPLOYMENTS[46630].vault)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#00D9F5] hover:underline inline-flex items-center gap-1"
                >
                  Vault (46630) <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <a
                href="https://explorer.testnet.chain.robinhood.com"
                target="_blank"
                rel="noreferrer"
                className="text-slate-300 hover:text-white inline-flex items-center gap-1"
              >
                RH Testnet Explorer <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="https://docs.robinhood.com/chain/"
                target="_blank"
                rel="noreferrer"
                className="text-slate-300 hover:text-white inline-flex items-center gap-1"
              >
                RH Chain Docs <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      </footer>

      {/* Modals */}
      {studioStock && (
        <BuyCoverStudioModal
          key={`${studioStock.symbol}-${studioState?.mode ?? "WEEKEND"}`}
          stock={studioStock}
          initialMode={studioState?.mode ?? "WEEKEND"}
          initialGapPct={studioState?.gapPct}
          wallet={wallet}
          onClose={() => setStudioState(null)}
        />
      )}
      <ArchitectureModal open={archOpen} onClose={() => setArchOpen(false)} />
    </div>
  );
}

export default App;
