// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {GapMath} from "../src/libraries/GapMath.sol";
import {GapCoverVault} from "../src/GapCoverVault.sol";
import {GapCoverMarket} from "../src/GapCoverMarket.sol";
import {GapCoverFactory} from "../src/GapCoverFactory.sol";
import {StockOracleAdapter} from "../src/oracle/StockOracleAdapter.sol";
import {DemoPriceFeed} from "../src/testnet/DemoPriceFeed.sol";
import {MockUSDG} from "./mocks/MockUSDG.sol";
import {MockStockToken} from "./mocks/MockStockToken.sol";

contract GapCoverFuzzTest is Test {
    function testFuzz_PayoutMonotonicAndBounded(
        uint256 refPrice,
        uint256 setPriceA,
        uint256 setPriceB,
        uint16 deductibleBps,
        uint16 capBps,
        uint128 notional
    ) public pure {
        refPrice = bound(refPrice, 1e6, 1e15);
        setPriceA = bound(setPriceA, 1, refPrice * 2);
        setPriceB = bound(setPriceB, 1, refPrice * 2);
        deductibleBps = uint16(bound(deductibleBps, 0, 5_000));
        capBps = uint16(bound(capBps, uint256(deductibleBps) + 1, 10_000));
        notional = uint128(bound(notional, 1e6, 10_000_000e6));

        uint256 gapA = GapMath.computeDownsideGapWad(refPrice, setPriceA);
        uint256 gapB = GapMath.computeDownsideGapWad(refPrice, setPriceB);

        uint256 ratioA = GapMath.computePayoutRatioWad(gapA, deductibleBps, capBps);
        uint256 ratioB = GapMath.computePayoutRatioWad(gapB, deductibleBps, capBps);

        uint256 payoutA = GapMath.computePayout(notional, ratioA);
        uint256 payoutB = GapMath.computePayout(notional, ratioB);

        // Bounded by [0, notional]
        assertLe(payoutA, notional);
        assertLe(payoutB, notional);

        // Monotonic in gap size
        if (gapA >= gapB) {
            assertGe(ratioA, ratioB);
            assertGe(payoutA, payoutB);
        } else {
            assertLe(ratioA, ratioB);
            assertLe(payoutA, payoutB);
        }

        // Exact boundary checks
        uint256 dedWad = uint256(deductibleBps) * 1e14;
        uint256 capWad = uint256(capBps) * 1e14;
        if (gapA <= dedWad) assertEq(payoutA, 0);
        if (gapA >= capWad) assertEq(payoutA, notional);
    }

    function testFuzz_PremiumRateCappedAndMonotonic(
        uint16 baseRateBps,
        uint16 utilSlopeBps,
        uint16 tierLoadBps,
        uint16 maxRateBps,
        uint256 totalAssets,
        uint256 reservedA,
        uint256 reservedB,
        uint128 notional
    ) public pure {
        maxRateBps = uint16(bound(maxRateBps, 1, 10_000));
        baseRateBps = uint16(bound(baseRateBps, 0, maxRateBps));
        utilSlopeBps = uint16(bound(utilSlopeBps, 0, 10_000));
        tierLoadBps = uint16(bound(tierLoadBps, 0, 5_000));
        totalAssets = bound(totalAssets, 1e6, 1_000_000_000e6);
        reservedA = bound(reservedA, 0, totalAssets);
        reservedB = bound(reservedB, 0, totalAssets);
        notional = uint128(bound(notional, 1e6, 10_000_000e6));

        uint256 rateA = GapMath.computePremiumRateBps(baseRateBps, utilSlopeBps, tierLoadBps, maxRateBps, reservedA, totalAssets);
        uint256 rateB = GapMath.computePremiumRateBps(baseRateBps, utilSlopeBps, tierLoadBps, maxRateBps, reservedB, totalAssets);

        assertLe(rateA, maxRateBps);
        assertLe(rateB, maxRateBps);

        if (reservedA >= reservedB) {
            assertGe(rateA, rateB);
        } else {
            assertLe(rateA, rateB);
        }

        uint256 premA = GapMath.computePremium(notional, rateA);
        uint256 maxPossiblePrem = Math.mulDiv(notional, maxRateBps, 10_000, Math.Rounding.Ceil);
        assertLe(premA, maxPossiblePrem);
    }

    function testFuzz_EarningsEpoch_EndToEndSolvency(
        uint256 lpDeposit,
        uint256 notional,
        uint16 dedBps,
        uint16 capBps,
        uint256 reopenPrice
    ) public {
        uint64 t0 = 1_767_000_000;
        vm.warp(t0);

        lpDeposit = bound(lpDeposit, 1_000e6, 5_000_000e6);
        notional = bound(notional, 10e6, lpDeposit);
        dedBps = uint16(bound(dedBps, 300, 800));
        capBps = uint16(bound(capBps, uint256(dedBps) + 200, 3_000));
        uint256 refPrice = 10_000_000_000; // $100.00
        reopenPrice = bound(reopenPrice, 5_000_000_000, 15_000_000_000); // -50% to +50%

        address admin = address(0xA1);
        address lp = address(0xB1);
        address buyer = address(0xC1);
        address treasury = address(0xD1);

        MockUSDG usdg = new MockUSDG();
        DemoPriceFeed feed = new DemoPriceFeed(admin, 8, "NVDA / USD", int256(refPrice));
        MockStockToken token = new MockStockToken();

        vm.startPrank(admin);
        StockOracleAdapter adapter = new StockOracleAdapter(admin, address(0), address(0));
        GapCoverVault vault = new GapCoverVault(IERC20(address(usdg)), admin);
        GapCoverFactory factory = new GapCoverFactory(admin, address(vault), address(usdg), address(adapter), treasury, admin, admin);
        vault.setFactory(address(factory));

        uint16[] memory d = new uint16[](1);
        d[0] = dedBps;
        uint16[] memory l = new uint16[](1);
        l[0] = 50;

        GapCoverMarket mkt = new GapCoverMarket(address(factory), address(vault), address(usdg), address(adapter), address(token), address(feed), GapCoverMarket.MarketParams({
                    ticker: "NVDA",
                    deductiblesBps: d,
                    tierLoadsBps: l,
                    capBps: capBps,
                    baseRateBps: 300,
                    utilSlopeBps: 400,
                    maxRateBps: 2500,
                    feeBps: 500,
                    refTolerance: 1 hours,
                    refMaxAge: 25 hours,
                    settleTolerance: 1 hours,
                    minNotional: 10e6,
                    maxNotionalPerEpoch: 10_000_000e6
                }));
        factory.registerMarket(address(mkt));
        vm.stopPrank();

        usdg.mint(lp, lpDeposit);
        vm.startPrank(lp);
        usdg.approve(address(vault), lpDeposit);
        vault.deposit(lpDeposit, lp);
        vm.stopPrank();

        vm.prank(admin);
        mkt.openCustomEpoch(
            GapCoverMarket.EpochType.EARNINGS,
            t0 + 2 hours,
            t0 + 3 hours,
            t0 + 4 hours,
            t0 + 18 hours,
            t0 + 24 hours,
            d,
            l,
            capBps,
            300,
            400,
            2500
        );

        uint256 prem = mkt.quotePremium(notional, 0);
        usdg.mint(buyer, prem);
        vm.startPrank(buyer);
        usdg.approve(address(mkt), prem);
        uint256 pid = mkt.buyCover(notional, 0, prem);
        vm.stopPrank();

        // Vault solvency while active
        assertGe(usdg.balanceOf(address(vault)), vault.totalReserved());

        // Fix reference & settle
        vm.warp(t0 + 3 hours + 10);
        vm.prank(admin);
        feed.setPrice(int256(refPrice));
        mkt.fixReference();

        vm.warp(t0 + 18 hours + 10);
        vm.prank(admin);
        feed.setPrice(int256(reopenPrice));
        mkt.settle();

        assertGe(usdg.balanceOf(address(vault)), vault.totalReserved());

        vm.prank(buyer);
        uint256 payout = mkt.claim(pid);
        assertLe(payout, notional);
        assertEq(vault.totalReserved(), 0);
        assertGe(usdg.balanceOf(address(vault)), 0);

        // LP can withdraw 100% of remaining vault assets
        uint256 maxW = vault.maxWithdraw(lp);
        assertLe(maxW, vault.totalAssets());
        assertApproxEqAbs(maxW, vault.totalAssets(), 1);
    }
}
