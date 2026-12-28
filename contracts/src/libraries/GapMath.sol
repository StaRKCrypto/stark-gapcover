// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @title GapMath
/// @notice Pure math for downside gap calculation, payout ratios, and utilization-based premium pricing.
/// @dev All payout rounding favors the vault (Floor); all premium rounding favors the vault (Ceil).
library GapMath {
    uint256 internal constant BPS = 10_000;
    uint256 internal constant WAD = 1e18;
    uint256 internal constant BPS_TO_WAD = 1e14; // 1 bps = 1e-4 = 1e14 WAD

    error InvalidPrices();
    error InvalidTierBounds();
    error ZeroTotalAssets();
    error UtilizationExceeded();

    /// @notice Computes the downside gap in WAD (1e18 = 100%). Returns 0 if setPrice >= refPrice.
    /// @param refPrice Reference (close) price, must be > 0.
    /// @param setPrice Settlement (reopen) price, must be > 0.
    /// @return gapWad Downside gap in WAD, rounded down.
    function computeDownsideGapWad(uint256 refPrice, uint256 setPrice) internal pure returns (uint256 gapWad) {
        if (refPrice == 0 || setPrice == 0) revert InvalidPrices();
        if (setPrice >= refPrice) return 0;
        gapWad = Math.mulDiv(refPrice - setPrice, WAD, refPrice, Math.Rounding.Floor);
    }

    /// @notice Computes the payout ratio in WAD (0 to 1e18) for a given gap, deductible, and cap.
    /// @param gapWad Downside gap in WAD.
    /// @param deductibleBps Deductible threshold in bps (e.g. 200 = 2%).
    /// @param capBps Cap threshold in bps (e.g. 800 = 8%), must be > deductibleBps and <= 10_000.
    /// @return ratioWad Payout ratio in WAD [0, 1e18], rounded down.
    function computePayoutRatioWad(
        uint256 gapWad,
        uint16 deductibleBps,
        uint16 capBps
    ) internal pure returns (uint256 ratioWad) {
        if (capBps <= deductibleBps || capBps > BPS) revert InvalidTierBounds();
        uint256 deductibleWad = uint256(deductibleBps) * BPS_TO_WAD;
        if (gapWad <= deductibleWad) return 0;
        uint256 capWad = uint256(capBps) * BPS_TO_WAD;
        if (gapWad >= capWad) return WAD;
        ratioWad = Math.mulDiv(gapWad - deductibleWad, WAD, capWad - deductibleWad, Math.Rounding.Floor);
    }

    /// @notice Computes USDG payout for a policy given notional and payout ratio in WAD.
    /// @dev Rounds down (Floor) to favor the vault.
    function computePayout(uint256 notional, uint256 ratioWad) internal pure returns (uint256) {
        if (ratioWad == 0 || notional == 0) return 0;
        if (ratioWad >= WAD) return notional;
        return Math.mulDiv(notional, ratioWad, WAD, Math.Rounding.Floor);
    }

    /// @notice Computes premium rate in bps given utilization after sale.
    /// @dev rateBps = min(maxRateBps, baseRateBps + ceil(utilSlopeBps * utilAfter / totalAssets) + tierLoadBps).
    function computePremiumRateBps(
        uint16 baseRateBps,
        uint16 utilSlopeBps,
        uint16 tierLoadBps,
        uint16 maxRateBps,
        uint256 reservedAfterSale,
        uint256 totalAssets
    ) internal pure returns (uint256 rateBps) {
        if (totalAssets == 0) revert ZeroTotalAssets();
        if (reservedAfterSale > totalAssets) revert UtilizationExceeded();

        uint256 utilComponent = Math.mulDiv(utilSlopeBps, reservedAfterSale, totalAssets, Math.Rounding.Ceil);
        rateBps = uint256(baseRateBps) + utilComponent + uint256(tierLoadBps);
        if (rateBps > maxRateBps) {
            rateBps = maxRateBps;
        }
    }

    /// @notice Computes USDG premium for a notional and rate in bps.
    /// @dev Rounds up (Ceil) to favor the vault.
    function computePremium(uint256 notional, uint256 rateBps) internal pure returns (uint256) {
        if (notional == 0 || rateBps == 0) return 0;
        return Math.mulDiv(notional, rateBps, BPS, Math.Rounding.Ceil);
    }
}
