// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {GapCoverVault} from "../src/GapCoverVault.sol";
import {GapCoverMarket} from "../src/GapCoverMarket.sol";
import {GapCoverFactory} from "../src/GapCoverFactory.sol";
import {StockOracleAdapter} from "../src/oracle/StockOracleAdapter.sol";
import {DemoPriceFeed} from "../src/testnet/DemoPriceFeed.sol";
import {GapMath} from "../src/libraries/GapMath.sol";
import {MockUSDG} from "./mocks/MockUSDG.sol";
import {MockStockToken} from "./mocks/MockStockToken.sol";

contract GapCoverUnitTest is Test {
    MockUSDG internal usdg;
    DemoPriceFeed internal usdgFeed;
    DemoPriceFeed internal nvdaFeed;
    DemoPriceFeed internal spyFeed;
    MockStockToken internal nvdaToken;
    MockStockToken internal spyToken;

    StockOracleAdapter internal adapter;
    GapCoverVault internal vault;
    GapCoverFactory internal factory;
    GapCoverMarket internal nvdaMarket;
    GapCoverMarket internal spyMarket;

    address internal owner = address(0xA11CE);
    address internal treasury = address(0x7AEA);
    address internal guardian = address(0x60A4);
    address internal keeper = address(0x4EE9);
    address internal lp1 = address(0x1111);
    address internal lp2 = address(0x2222);

    uint256 internal buyerPk = 0xB0B1;
    address internal buyer;
    address internal buyer2 = address(0xB0B2);

    uint64 internal constant T0 = 1_767_000_000;

    function setUp() public {
        vm.warp(T0);
        buyer = vm.addr(buyerPk);

        usdg = new MockUSDG();
        usdgFeed = new DemoPriceFeed(owner, 8, "USDG / USD", 100_000_000);
        nvdaFeed = new DemoPriceFeed(owner, 8, "NVDA / USD", 13_843_000_000); // $138.43
        spyFeed = new DemoPriceFeed(owner, 8, "SPY / USD", 74_169_500_000);   // $741.695
        nvdaToken = new MockStockToken();
        spyToken = new MockStockToken();

        vm.startPrank(owner);
        adapter = new StockOracleAdapter(owner, address(usdgFeed), address(0));
        vault = new GapCoverVault(IERC20(address(usdg)), owner);
        factory = new GapCoverFactory(
            owner,
            address(vault),
            address(usdg),
            address(adapter),
            treasury,
            guardian,
            keeper
        );
        vault.setFactory(address(factory));

        nvdaMarket = new GapCoverMarket(address(factory), address(vault), address(usdg), address(adapter), address(nvdaToken), address(nvdaFeed), _defaultParams("NVDA"));
        factory.registerMarket(address(nvdaMarket));
        spyMarket = new GapCoverMarket(address(factory), address(vault), address(usdg), address(adapter), address(spyToken), address(spyFeed), _defaultParams("SPY"));
        factory.registerMarket(address(spyMarket));
        vm.stopPrank();

        // Fund LPs and buyers
        usdg.mint(lp1, 100_000e6);
        usdg.mint(lp2, 50_000e6);
        usdg.mint(buyer, 20_000e6);
        usdg.mint(buyer2, 20_000e6);

        // LP1 deposits 50,000 USDG into the vault
        vm.startPrank(lp1);
        usdg.approve(address(vault), type(uint256).max);
        vault.deposit(50_000e6, lp1);
        vm.stopPrank();

        vm.prank(buyer);
        usdg.approve(address(nvdaMarket), type(uint256).max);
        vm.prank(buyer);
        usdg.approve(address(spyMarket), type(uint256).max);
        vm.prank(buyer2);
        usdg.approve(address(nvdaMarket), type(uint256).max);
    }

    function _defaultParams(string memory ticker) internal pure returns (GapCoverMarket.MarketParams memory) {
        uint16[] memory deductibles = new uint16[](3);
        deductibles[0] = 100; // 1%
        deductibles[1] = 200; // 2%
        deductibles[2] = 300; // 3%

        uint16[] memory loads = new uint16[](3);
        loads[0] = 150; // +1.50%
        loads[1] = 75;  // +0.75%
        loads[2] = 0;   // +0.00%

        return GapCoverMarket.MarketParams({
            ticker: ticker,
            deductiblesBps: deductibles,
            tierLoadsBps: loads,
            capBps: 800,           // 8%
            baseRateBps: 50,       // 0.50%
            utilSlopeBps: 400,     // +4.00% at 100% util
            maxRateBps: 1500,      // 15%
            feeBps: 500,           // 5% protocol fee on premium
            refTolerance: 2 hours,
            refMaxAge: 25 hours,
            settleTolerance: 1 hours,
            minNotional: 10e6,
            maxNotionalPerEpoch: 100_000e6
        });
    }

    function _openWeekendEpoch(GapCoverMarket mkt) internal returns (uint256 epochId) {
        uint64 t = uint64(block.timestamp);
        vm.prank(keeper);
        epochId = mkt.openEpoch(
            t + 4 hours,  // saleEnd
            t + 5 hours,  // refStart
            t + 7 hours,  // refEnd
            t + 55 hours, // settleAfter (Monday reopen)
            t + 65 hours  // settleDeadline
        );
    }

    function _openEarningsEpoch(GapCoverMarket mkt) internal returns (uint256 epochId) {
        uint64 t = uint64(block.timestamp);
        uint16[] memory deductibles = new uint16[](3);
        deductibles[0] = 300; // 3%
        deductibles[1] = 500; // 5%
        deductibles[2] = 700; // 7%

        uint16[] memory loads = new uint16[](3);
        loads[0] = 200; // +2.00%
        loads[1] = 100; // +1.00%
        loads[2] = 0;   // +0.00%

        vm.prank(keeper);
        epochId = mkt.openCustomEpoch(
            GapCoverMarket.EpochType.EARNINGS,
            t + 2 hours,  // saleEnd (30m before close on earnings day)
            t + 3 hours,  // refStart (market close)
            t + 4 hours,  // refEnd
            t + 18 hours, // settleAfter (next morning reopen)
            t + 24 hours, // settleDeadline
            deductibles,
            loads,
            1500,         // 15% cap
            350,          // 3.50% base rate
            500,          // +5.00% util slope
            2500          // 25% max rate
        );
    }

    // =========================================================================
    // 1. WEEKEND GAP COVER HAPPY PATH (SPEC.md 4.3 example: NVDA -5% gap)
    // =========================================================================

    function test_WeekendEpoch_HappyPath_SpecExample() public {
        uint256 epochId = _openWeekendEpoch(nvdaMarket);
        assertEq(epochId, 1);
        assertEq(uint8(nvdaMarket.currentEpoch().epochType), uint8(GapCoverMarket.EpochType.WEEKEND));

        // Buyer buys 1,000 USDG notional, tier 1 (2% deductible, 8% cap)
        uint256 notional = 1_000e6;
        uint256 quoted = nvdaMarket.quotePremium(notional, 1);
        assertGt(quoted, 0);

        vm.prank(buyer);
        uint256 policyId = nvdaMarket.buyCover(notional, 1, quoted);
        assertEq(nvdaMarket.ownerOf(policyId), buyer);
        assertEq(vault.totalReserved(), notional);
        assertEq(usdg.balanceOf(address(nvdaMarket)), quoted);

        // Close sale
        GapCoverMarket.Epoch memory ep = nvdaMarket.currentEpoch();
        vm.warp(ep.saleEnd);
        nvdaMarket.closeSale();
        assertEq(uint8(nvdaMarket.currentEpoch().status), uint8(GapCoverMarket.Status.SaleClosed));

        // Fix reference at $138.43
        vm.warp(ep.refStart + 10 minutes);
        vm.prank(owner);
        nvdaFeed.setPrice(13_843_000_000);
        nvdaMarket.fixReference();
        assertEq(nvdaMarket.currentEpoch().refPrice, 13_843_000_000);

        // Monday reopen: NVDA drops 5.0% to $131.5085 -> 13_150_850_000
        vm.warp(ep.settleAfter + 5 minutes);
        vm.prank(owner);
        nvdaFeed.setPrice(13_150_850_000);
        nvdaMarket.settle();

        // Expected payout: (5% - 2%) / (8% - 2%) = 3/6 = 50% -> 500 USDG
        uint256 expectedPayout = nvdaMarket.payoutOf(policyId);
        assertEq(expectedPayout, 500e6);

        // Treasury received 5% fee, vault absorbed 95% net premium
        uint256 expectedFee = (quoted * 500) / 10_000;
        assertEq(usdg.balanceOf(treasury), expectedFee);
        assertEq(vault.cumulativePremiums(), quoted - expectedFee);

        // Claim payout
        uint256 balBefore = usdg.balanceOf(buyer);
        vm.prank(buyer);
        uint256 paid = nvdaMarket.claim(policyId);
        assertEq(paid, 500e6);
        assertEq(usdg.balanceOf(buyer) - balBefore, 500e6);
        assertEq(vault.totalReserved(), 0);

        // Double claim reverts
        vm.prank(buyer);
        vm.expectRevert(GapCoverMarket.AlreadyClaimed.selector);
        nvdaMarket.claim(policyId);
    }

    // =========================================================================
    // 2. EARNINGS-NIGHT GAP COVER (NVDA -12% gap, void/refund, mixed vault)
    // =========================================================================

    function test_EarningsEpoch_NVDA_Minus12PctGap_AllTiers() public {
        uint256 epochId = _openEarningsEpoch(nvdaMarket);
        assertEq(uint8(nvdaMarket.epochInfo(epochId).epochType), uint8(GapCoverMarket.EpochType.EARNINGS));
        assertEq(nvdaMarket.epochInfo(epochId).capBps, 1500);
        assertEq(nvdaMarket.epochInfo(epochId).baseRateBps, 350);

        // Buy 1,000 USDG on each tier: 0 (3% ded), 1 (5% ded), 2 (7% ded)
        uint256 q0 = nvdaMarket.quotePremium(1_000e6, 0);
        vm.prank(buyer);
        uint256 p0 = nvdaMarket.buyCover(1_000e6, 0, q0);

        uint256 q1 = nvdaMarket.quotePremium(1_000e6, 1);
        vm.prank(buyer);
        uint256 p1 = nvdaMarket.buyCover(1_000e6, 1, q1);

        uint256 q2 = nvdaMarket.quotePremium(1_000e6, 2);
        vm.prank(buyer2);
        uint256 p2 = nvdaMarket.buyCover(1_000e6, 2, q2);

        // Tighter deductible (tier 0) must cost more than wider deductible (tier 2) at similar util
        assertGt(q0, q2);
        assertEq(vault.totalReserved(), 3_000e6);

        GapCoverMarket.Epoch memory ep = nvdaMarket.currentEpoch();

        // Fix reference at $100.00 for clean -12% math
        vm.warp(ep.refStart + 5 minutes);
        vm.prank(owner);
        nvdaFeed.setPrice(10_000_000_000);
        nvdaMarket.fixReference();

        // Earnings shock: NVDA opens at $88.00 (-12.00% gap)
        vm.warp(ep.settleAfter + 5 minutes);
        vm.prank(owner);
        nvdaFeed.setPrice(8_800_000_000);
        nvdaMarket.settle();

        // Tier 0 (3% ded / 15% cap): (12 - 3) / (15 - 3) = 9/12 = 75% -> 750 USDG
        assertEq(nvdaMarket.payoutOf(p0), 750e6);
        // Tier 1 (5% ded / 15% cap): (12 - 5) / (15 - 5) = 7/10 = 70% -> 700 USDG
        assertEq(nvdaMarket.payoutOf(p1), 700e6);
        // Tier 2 (7% ded / 15% cap): (12 - 7) / (15 - 7) = 5/8 = 62.5% -> 625 USDG
        assertEq(nvdaMarket.payoutOf(p2), 625e6);

        vm.prank(buyer);
        assertEq(nvdaMarket.claim(p0), 750e6);
        vm.prank(buyer);
        assertEq(nvdaMarket.claim(p1), 700e6);
        vm.prank(buyer2);
        assertEq(nvdaMarket.claim(p2), 625e6);

        assertEq(vault.totalReserved(), 0);
    }

    function test_EarningsEpoch_VoidAndFullRefund_OnCorporateActionPause() public {
        _openEarningsEpoch(nvdaMarket);
        uint256 q = nvdaMarket.quotePremium(2_000e6, 1);

        uint256 buyerBefore = usdg.balanceOf(buyer);
        vm.prank(buyer);
        uint256 pid = nvdaMarket.buyCover(2_000e6, 1, q);
        assertEq(vault.totalReserved(), 2_000e6);

        GapCoverMarket.Epoch memory ep = nvdaMarket.currentEpoch();

        // Fix reference normally
        vm.warp(ep.refStart + 5 minutes);
        vm.prank(owner);
        nvdaFeed.setPrice(13_843_000_000);
        nvdaMarket.fixReference();

        // Oracle paused during settlement window -> settle reverts
        nvdaToken.setPaused(true);
        vm.warp(ep.settleAfter + 5 minutes);
        vm.prank(owner);
        nvdaFeed.setPrice(12_000_000_000);
        vm.expectRevert(StockOracleAdapter.OraclePaused.selector);
        nvdaMarket.settle();

        // Past settleDeadline -> anyone can voidEpoch
        vm.warp(ep.settleDeadline + 1);
        nvdaMarket.voidEpoch();
        assertEq(uint8(nvdaMarket.currentEpoch().status), uint8(GapCoverMarket.Status.Voided));
        assertEq(vault.totalReserved(), 0);

        // Buyer gets 100% of premium refunded (including fee share); vault share price untouched
        vm.prank(buyer);
        uint256 refunded = nvdaMarket.refund(pid);
        assertEq(refunded, q);
        assertEq(usdg.balanceOf(buyer), buyerBefore);
        assertEq(usdg.balanceOf(treasury), 0);
    }

    function test_MixedWeekendAndEarningsEpochs_SharedVaultUtilizationPricing() public {
        // Open SPY as WEEKEND and NVDA as EARNINGS simultaneously on the same vault (50,000 USDG TVL)
        _openWeekendEpoch(spyMarket);
        _openEarningsEpoch(nvdaMarket);

        // Quote NVDA earnings cover at 0% utilization
        uint256 nvdaQuoteLowUtil = nvdaMarket.quotePremium(5_000e6, 1);

        // Buyer locks 25,000 USDG (50% of vault) in SPY WEEKEND epoch
        uint256 spyQuote = spyMarket.quotePremium(25_000e6, 2);
        vm.prank(buyer);
        spyMarket.buyCover(25_000e6, 2, spyQuote);
        assertEq(vault.totalReserved(), 25_000e6);
        assertEq(nvdaMarket.utilization(), 5_000); // 50%

        // Now NVDA EARNINGS quote must be strictly higher due to shared vault utilization
        uint256 nvdaQuoteHighUtil = nvdaMarket.quotePremium(5_000e6, 1);
        assertGt(nvdaQuoteHighUtil, nvdaQuoteLowUtil);

        // Buy NVDA EARNINGS cover too -> totalReserved = 30,000 USDG
        vm.prank(buyer);
        nvdaMarket.buyCover(5_000e6, 1, nvdaQuoteHighUtil);
        assertEq(vault.totalReserved(), 30_000e6);
        assertEq(vault.freeLiquidity(), 20_000e6);

        // LP1 maxWithdraw is strictly capped at freeLiquidity (20,000 USDG)
        assertEq(vault.maxWithdraw(lp1), 20_000e6);
        vm.prank(lp1);
        vm.expectRevert();
        vault.withdraw(20_001e6, lp1, lp1);

        vm.prank(lp1);
        vault.withdraw(20_000e6, lp1, lp1);
        assertEq(vault.freeLiquidity(), 0);
        assertEq(vault.totalAssets(), 30_000e6);
    }

    // =========================================================================
    // 3. EIP-2612 PERMIT, NFT TRANSFER, BOUNDARIES, GUARDIAN & DEPEG
    // =========================================================================

    function test_BuyCoverWithPermit_And_NFTTransferClaim() public {
        _openWeekendEpoch(nvdaMarket);

        // Revoke existing approval to prove permit actually works
        vm.prank(buyer);
        usdg.approve(address(nvdaMarket), 0);

        uint256 notional = 1_000e6;
        uint256 maxPrem = nvdaMarket.quotePremium(notional, 0);
        uint256 deadline = block.timestamp + 1 hours;
        uint256 nonce = usdg.nonces(buyer);

        bytes32 structHash = keccak256(
            abi.encode(
                keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)"),
                buyer,
                address(nvdaMarket),
                maxPrem,
                nonce,
                deadline
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", usdg.DOMAIN_SEPARATOR(), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(buyerPk, digest);

        vm.prank(buyer);
        uint256 pid = nvdaMarket.buyCoverWithPermit(notional, 0, maxPrem, deadline, v, r, s);
        assertEq(nvdaMarket.ownerOf(pid), buyer);

        // Transfer policy NFT to buyer2
        vm.prank(buyer);
        nvdaMarket.transferFrom(buyer, buyer2, pid);
        assertEq(nvdaMarket.ownerOf(pid), buyer2);

        // Settle with -10% gap (>= 8% cap -> 100% payout)
        GapCoverMarket.Epoch memory ep = nvdaMarket.currentEpoch();
        vm.warp(ep.refStart + 1 minutes);
        vm.prank(owner);
        nvdaFeed.setPrice(10_000_000_000);
        nvdaMarket.fixReference();

        vm.warp(ep.settleAfter + 1 minutes);
        vm.prank(owner);
        nvdaFeed.setPrice(9_000_000_000);
        nvdaMarket.settle();

        // Original buyer cannot claim
        vm.prank(buyer);
        vm.expectRevert(GapCoverMarket.NotPolicyOwner.selector);
        nvdaMarket.claim(pid);

        // New NFT holder claims full 1,000 USDG
        uint256 b2Before = usdg.balanceOf(buyer2);
        vm.prank(buyer2);
        uint256 paid = nvdaMarket.claim(pid);
        assertEq(paid, 1_000e6);
        assertEq(usdg.balanceOf(buyer2) - b2Before, 1_000e6);
    }

    function test_ZeroGap_ReleasesReservesImmediatelyAtSettle() public {
        _openWeekendEpoch(nvdaMarket);
        uint256 q = nvdaMarket.quotePremium(5_000e6, 1);
        vm.prank(buyer);
        uint256 pid = nvdaMarket.buyCover(5_000e6, 1, q);
        assertEq(vault.totalReserved(), 5_000e6);

        GapCoverMarket.Epoch memory ep = nvdaMarket.currentEpoch();
        vm.warp(ep.refStart + 1 minutes);
        vm.prank(owner);
        nvdaFeed.setPrice(10_000_000_000);
        nvdaMarket.fixReference();

        // Stock opens higher ($105) -> 0 gap
        vm.warp(ep.settleAfter + 1 minutes);
        vm.prank(owner);
        nvdaFeed.setPrice(10_500_000_000);
        nvdaMarket.settle();

        // All reserves released immediately on settle!
        assertEq(vault.totalReserved(), 0);
        assertEq(nvdaMarket.payoutOf(pid), 0);

        // Claiming a 0-payout policy succeeds cleanly with 0 transfer
        vm.prank(buyer);
        assertEq(nvdaMarket.claim(pid), 0);
    }

    function test_GuardianSalesPause_And_UsdgDepegGuard() public {
        _openWeekendEpoch(nvdaMarket);
        uint256 q = nvdaMarket.quotePremium(1_000e6, 1);
        vm.prank(buyer);
        uint256 pid = nvdaMarket.buyCover(1_000e6, 1, q);

        // Guardian pauses sales
        vm.prank(guardian);
        factory.setSalesPaused(true);

        vm.prank(buyer);
        vm.expectRevert(GapCoverMarket.SalesPaused.selector);
        nvdaMarket.buyCover(1_000e6, 1, q * 2);

        vm.prank(guardian);
        factory.setSalesPaused(false);

        // USDG depeg to $0.97 blocks buyCover
        vm.prank(owner);
        usdgFeed.setPrice(97_000_000);
        assertFalse(adapter.usdgHealthy());

        vm.prank(buyer);
        vm.expectRevert(GapCoverMarket.UsdgUnhealthy.selector);
        nvdaMarket.buyCover(1_000e6, 1, q * 2);

        // Settlement and claims still work even while USDG is depegged AND sales are paused!
        vm.prank(guardian);
        factory.setSalesPaused(true);

        GapCoverMarket.Epoch memory ep = nvdaMarket.currentEpoch();
        vm.warp(ep.refStart + 1 minutes);
        vm.prank(owner);
        nvdaFeed.setPrice(10_000_000_000);
        nvdaMarket.fixReference();

        vm.warp(ep.settleAfter + 1 minutes);
        vm.prank(owner);
        nvdaFeed.setPrice(9_000_000_000);
        nvdaMarket.settle();

        vm.prank(buyer);
        assertEq(nvdaMarket.claim(pid), 1_000e6);
    }

    function test_OracleAdapter_RevertingOraclePaused_And_Sequencer_And_Decimals() public {
        // Testnet faucet token reverts on oraclePaused() -> treated as false (not paused)
        nvdaToken.setRevertOnPaused(true);
        StockOracleAdapter.OracleReading memory r = adapter.read(address(nvdaFeed), address(nvdaToken));
        assertFalse(r.paused);
        assertEq(r.price, 13_843_000_000);

        // 18-decimal feed normalized to 8 decimals
        DemoPriceFeed feed18 = new DemoPriceFeed(owner, 18, "TEST18", 150e18);
        StockOracleAdapter.OracleReading memory r18 = adapter.read(address(feed18), address(0));
        assertEq(r18.price, 15_000_000_000);

        // 6-decimal feed normalized to 8 decimals
        DemoPriceFeed feed6 = new DemoPriceFeed(owner, 6, "TEST6", 150e6);
        StockOracleAdapter.OracleReading memory r6 = adapter.read(address(feed6), address(0));
        assertEq(r6.price, 15_000_000_000);

        // Incomplete round reverts
        vm.prank(owner);
        nvdaFeed.setRawRound(10_000_000_000, block.timestamp, block.timestamp, 1);
        vm.expectRevert(StockOracleAdapter.IncompleteRound.selector);
        adapter.read(address(nvdaFeed), address(0));

        // Sequencer down reverts
        DemoPriceFeed seqFeed = new DemoPriceFeed(owner, 0, "SEQ", 1);
        vm.prank(owner);
        adapter.setSequencerUptimeFeed(address(seqFeed));
        vm.expectRevert(StockOracleAdapter.SequencerDown.selector);
        adapter.read(address(feed18), address(0));

        // Sequencer up but inside grace period reverts
        vm.prank(owner);
        seqFeed.setRawRound(0, block.timestamp, block.timestamp, 2);
        vm.expectRevert(StockOracleAdapter.SequencerGracePeriodNotOver.selector);
        adapter.read(address(feed18), address(0));

        // After grace period succeeds
        vm.warp(block.timestamp + 1 hours + 1);
        vm.prank(owner);
        feed18.setPrice(150e18);
        assertEq(adapter.read(address(feed18), address(0)).price, 15_000_000_000);
    }

    function test_Vault_InflationAttackMitigation() public {
        // Fresh vault with 0 balance
        GapCoverVault freshVault = new GapCoverVault(IERC20(address(usdg)), owner);
        address attacker = address(0xBAD);
        address victim = address(0x600D);
        usdg.mint(attacker, 10_001e6);
        usdg.mint(victim, 1_000e6);

        // Attacker deposits 1 wei and donates 10,000 USDG directly
        vm.startPrank(attacker);
        usdg.approve(address(freshVault), type(uint256).max);
        freshVault.deposit(1, attacker);
        usdg.transfer(address(freshVault), 10_000e6);
        vm.stopPrank();

        // Victim deposits 1,000 USDG -> due to 6-decimal virtual offset, victim gets fair shares & loses < 1 USDG
        vm.startPrank(victim);
        usdg.approve(address(freshVault), type(uint256).max);
        uint256 shares = freshVault.deposit(1_000e6, victim);
        assertGt(shares, 0);
        uint256 redeemable = freshVault.previewRedeem(shares);
        assertGt(redeemable, 999e6); // > 99.9% preserved!
        vm.stopPrank();
    }

    function test_VoidOnMissedReferenceWindow() public {
        _openWeekendEpoch(nvdaMarket);
        uint256 q = nvdaMarket.quotePremium(1_000e6, 0);
        vm.prank(buyer);
        uint256 pid = nvdaMarket.buyCover(1_000e6, 0, q);

        GapCoverMarket.Epoch memory ep = nvdaMarket.currentEpoch();
        // Cannot void before refEnd
        vm.warp(ep.refEnd);
        vm.expectRevert(GapCoverMarket.CannotVoidYet.selector);
        nvdaMarket.voidEpoch();

        // After refEnd -> void succeeds
        vm.warp(ep.refEnd + 1);
        nvdaMarket.voidEpoch();
        assertEq(vault.totalReserved(), 0);

        uint256 balBefore = usdg.balanceOf(buyer);
        vm.prank(buyer);
        nvdaMarket.refund(pid);
        assertEq(usdg.balanceOf(buyer) - balBefore, q);
    }

    function test_RevertPaths_AccessControlAndBounds() public {
        // Unauthorized vault reserve
        vm.prank(buyer);
        vm.expectRevert(GapCoverVault.OnlyMarket.selector);
        vault.reserve(100e6);

        // Unauthorized openEpoch
        vm.prank(buyer);
        vm.expectRevert(GapCoverMarket.OnlyKeeperOrGovernance.selector);
        nvdaMarket.openEpoch(T0 + 100, T0 + 200, T0 + 300, T0 + 400, T0 + 500);

        // Invalid schedule
        vm.prank(keeper);
        vm.expectRevert(GapCoverMarket.InvalidSchedule.selector);
        nvdaMarket.openEpoch(T0 + 200, T0 + 100, T0 + 300, T0 + 400, T0 + 500);

        _openWeekendEpoch(nvdaMarket);

        // Cannot open second epoch while active
        vm.prank(keeper);
        vm.expectRevert(GapCoverMarket.PreviousEpochActive.selector);
        nvdaMarket.openEpoch(T0 + 1000, T0 + 2000, T0 + 3000, T0 + 4000, T0 + 5000);

        // Notional below minNotional
        vm.prank(buyer);
        vm.expectRevert(GapCoverMarket.NotionalOutOfBounds.selector);
        nvdaMarket.buyCover(1e6, 0, 100e6);

        // Invalid tier
        vm.prank(buyer);
        vm.expectRevert(GapCoverMarket.InvalidTier.selector);
        nvdaMarket.buyCover(100e6, 9, 100e6);

        // Slippage exceeded
        vm.prank(buyer);
        vm.expectRevert();
        nvdaMarket.buyCover(100e6, 0, 0);
    }
}
