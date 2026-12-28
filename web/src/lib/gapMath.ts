import type { EpochMode } from "../config/chains";

export const WAD = 10n ** 18n;
export const BPS = 10_000n;
export const BPS_TO_WAD = 10n ** 14n;

export interface TierSpec {
  id: number;
  label: string;
  deductibleBps: number;
  capBps: number;
  tierLoadBps: number;
  description: string;
}

export interface EpochPricingProfile {
  mode: EpochMode;
  title: string;
  subtitle: string;
  baseRateBps: number;
  utilSlopeBps: number;
  maxRateBps: number;
  feeBps: number;
  capBps: number;
  tiers: TierSpec[];
}

export const EPOCH_PROFILES: Record<EpochMode, EpochPricingProfile> = {
  WEEKEND: {
    mode: "WEEKEND",
    title: "Weekend & Holiday Gap",
    subtitle: "Fri 16:00 ET Close -> Mon 09:30 ET Reopen (Chainlink 24/5)",
    baseRateBps: 120, // 1.20%
    utilSlopeBps: 240, // +2.40% at 100% util
    maxRateBps: 650, // 6.50% cap
    feeBps: 500, // 5% of premium to protocol treasury
    capBps: 800, // 8% max gap cap
    tiers: [
      { id: 0, label: "Tight Shield", deductibleBps: 200, capBps: 800, tierLoadBps: 80, description: "2% deductible -> 8% full payout" },
      { id: 1, label: "Core Hedge", deductibleBps: 300, capBps: 800, tierLoadBps: 35, description: "3% deductible -> 8% full payout" },
      { id: 2, label: "Tail Guard", deductibleBps: 500, capBps: 800, tierLoadBps: 0, description: "5% deductible -> 8% full payout" },
    ],
  },
  EARNINGS: {
    mode: "EARNINGS",
    title: "Earnings-Night Gap",
    subtitle: "Pre-Print Close -> Post-Earnings Reopen (Wide Volatility Band)",
    baseRateBps: 350, // 3.50%
    utilSlopeBps: 450, // +4.50% at 100% util
    maxRateBps: 1400, // 14.00% cap
    feeBps: 500, // 5% of premium to protocol treasury
    capBps: 1500, // 15% max gap cap
    tiers: [
      { id: 0, label: "Precision 3%", deductibleBps: 300, capBps: 1500, tierLoadBps: 140, description: "3% deductible -> 15% full payout" },
      { id: 1, label: "Earnings 5%", deductibleBps: 500, capBps: 1500, tierLoadBps: 60, description: "5% deductible -> 15% full payout" },
      { id: 2, label: "Shock 7%", deductibleBps: 700, capBps: 1500, tierLoadBps: 0, description: "7% deductible -> 15% full payout" },
    ],
  },
};

function mulDivFloor(a: bigint, b: bigint, denom: bigint): bigint {
  return (a * b) / denom;
}

function mulDivCeil(a: bigint, b: bigint, denom: bigint): bigint {
  return (a * b + denom - 1n) / denom;
}

/** Exact 1:1 port of GapMath.computeDownsideGapWad */
export function computeDownsideGapWad(refPrice: bigint, settlePrice: bigint): bigint {
  if (refPrice <= 0n || settlePrice <= 0n) return 0n;
  if (settlePrice >= refPrice) return 0n;
  return mulDivFloor(refPrice - settlePrice, WAD, refPrice);
}

/** Exact 1:1 port of GapMath.computePayoutRatioWad */
export function computePayoutRatioWad(
  gapWad: bigint,
  deductibleBps: number,
  capBps: number
): bigint {
  const deductibleWad = BigInt(deductibleBps) * BPS_TO_WAD;
  if (gapWad <= deductibleWad) return 0n;
  const capWad = BigInt(capBps) * BPS_TO_WAD;
  if (gapWad >= capWad) return WAD;
  return mulDivFloor(gapWad - deductibleWad, WAD, capWad - deductibleWad);
}

/** Exact 1:1 port of GapMath.computePayout (Floor, favors vault) */
export function computePayout(notionalUsdg6: bigint, ratioWad: bigint): bigint {
  if (ratioWad === 0n || notionalUsdg6 === 0n) return 0n;
  if (ratioWad >= WAD) return notionalUsdg6;
  return mulDivFloor(notionalUsdg6, ratioWad, WAD);
}

/** Exact 1:1 port of GapMath.computePremiumRateBps (Ceil, favors vault) */
export function computePremiumRateBps(params: {
  baseRateBps: number;
  utilSlopeBps: number;
  tierLoadBps: number;
  maxRateBps: number;
  reservedAfterSale: bigint;
  totalAssets: bigint;
}): {
  rateBps: number;
  utilComponentBps: number;
} {
  if (params.totalAssets <= 0n) {
    return { rateBps: params.baseRateBps + params.tierLoadBps, utilComponentBps: 0 };
  }
  const cappedReserved =
    params.reservedAfterSale > params.totalAssets
      ? params.totalAssets
      : params.reservedAfterSale;
  const utilComponent = Number(
    mulDivCeil(BigInt(params.utilSlopeBps), cappedReserved, params.totalAssets)
  );
  const raw = params.baseRateBps + utilComponent + params.tierLoadBps;
  return {
    rateBps: Math.min(params.maxRateBps, raw),
    utilComponentBps: utilComponent,
  };
}

/** Exact 1:1 port of GapMath.computePremium (Ceil, favors vault) */
export function computePremium(notionalUsdg6: bigint, rateBps: number): bigint {
  if (notionalUsdg6 === 0n || rateBps === 0) return 0n;
  return mulDivCeil(notionalUsdg6, BigInt(rateBps), BPS);
}

export function simulateCoverQuote(input: {
  mode: EpochMode;
  tierIndex: number;
  notionalUsd: number;
  refPriceUsd: number;
  reopenPriceUsd: number;
  utilizationRatio: number; // 0..0.95
}) {
  const profile = EPOCH_PROFILES[input.mode];
  const tier = profile.tiers[input.tierIndex] ?? profile.tiers[0];
  const refScaled = BigInt(Math.max(1, Math.round(input.refPriceUsd * 1e8)));
  const reopenScaled = BigInt(Math.max(1, Math.round(input.reopenPriceUsd * 1e8)));
  const notional6 = BigInt(Math.max(0, Math.round(input.notionalUsd * 1e6)));

  const totalAssets = 1_000_000n * 1_000_000n; // normalized 1M base for exact bps utilization calc
  const utilClamped = Math.max(0, Math.min(0.95, input.utilizationRatio));
  const reservedAfter = BigInt(Math.round(utilClamped * 1_000_000)) * 1_000_000n;

  const { rateBps, utilComponentBps } = computePremiumRateBps({
    baseRateBps: profile.baseRateBps,
    utilSlopeBps: profile.utilSlopeBps,
    tierLoadBps: tier.tierLoadBps,
    maxRateBps: profile.maxRateBps,
    reservedAfterSale: reservedAfter,
    totalAssets,
  });

  const premium6 = computePremium(notional6, rateBps);
  const gapWad = computeDownsideGapWad(refScaled, reopenScaled);
  const ratioWad = computePayoutRatioWad(gapWad, tier.deductibleBps, tier.capBps);
  const payout6 = computePayout(notional6, ratioWad);

  const premiumUsd = Number(premium6) / 1e6;
  const payoutUsd = Number(payout6) / 1e6;
  const gapPct = Number(gapWad) / 1e16; // e.g. 5.0 for 5%
  const payoutRatioPct = Number(ratioWad) / 1e16; // 0..100
  const roiMultiple = premiumUsd > 0 ? payoutUsd / premiumUsd : 0;
  const netProfitUsd = payoutUsd - premiumUsd;

  return {
    profile,
    tier,
    rateBps,
    utilComponentBps,
    premiumUsd,
    payoutUsd,
    netProfitUsd,
    gapPct,
    payoutRatioPct,
    roiMultiple,
  };
}
