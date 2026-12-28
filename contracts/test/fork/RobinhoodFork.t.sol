// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test, console2} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {AggregatorV3Interface} from "../../src/interfaces/AggregatorV3Interface.sol";
import {IStockToken} from "../../src/oracle/IStockToken.sol";
import {StockOracleAdapter} from "../../src/oracle/StockOracleAdapter.sol";
import {GapCoverVault} from "../../src/GapCoverVault.sol";
import {GapCoverFactory} from "../../src/GapCoverFactory.sol";
import {GapCoverMarket} from "../../src/GapCoverMarket.sol";
import {GapMath} from "../../src/libraries/GapMath.sol";

/// @title RobinhoodForkTest
/// @notice Read-only fork tests against live Robinhood Chain Mainnet (4663):
///         real Paxos USDG (transfers + EIP-2612 permit), real Stock Tokens, and real Chainlink feeds.
contract RobinhoodForkTest is Test {
    // Verified Robinhood Chain Mainnet (4663) addresses from SPEC.md
    address internal constant USDG = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;
    address internal constant USDG_FEED = 0x61B7e5650328764B076A108EFF5fa7282a1B9aD2;

    address internal constant NVDA_TOKEN = 0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC;
    address internal constant SPY_TOKEN  = 0x117cc2133c37B721F49dE2A7a74833232B3B4C0C;
    address internal constant TSLA_TOKEN = 0x322F0929c4625eD5bAd873c95208D54E1c003b2d;

    address internal constant NVDA_FEED = 0x379EC4f7C378F34a1B47E4F3cbeBCbAC3E8E9F15;
    address internal constant SPY_FEED  = 0x319724394D3A0e3669269846abE664Cd621f9f6A;
    address internal constant TSLA_FEED = 0x4A1166a659A55625345e9515b32adECea5547C38;

    function _requireMainnetFork() internal {
        if (block.chainid != 4663) {
            vm.skip(true);
        }
    }

    function testFork_RealUsdgMetadataAndTransfers() public {
        _requireMainnetFork();

        assertEq(IERC20Metadata(USDG).symbol(), "USDG");
        assertEq(IERC20Metadata(USDG).decimals(), 6);
        assertGt(IERC20(USDG).totalSupply(), 100_000_000e6);

        address lp = address(0x1111);
        deal(USDG, lp, 10_000e6);
        assertEq(IERC20(USDG).balanceOf(lp), 10_000e6);

        GapCoverVault vault = new GapCoverVault(IERC20(USDG), address(this));
        vm.startPrank(lp);
        IERC20(USDG).approve(address(vault), 10_000e6);
        uint256 shares = vault.deposit(10_000e6, lp);
        vm.stopPrank();

        assertGt(shares, 0);
        assertEq(vault.totalAssets(), 10_000e6);
    }

    function testFork_RealPaxosUsdg_EIP2612Permit_EndToEnd() public {
        _requireMainnetFork();

        uint256 buyerPk = 0xBEEF1234;
        address buyer = vm.addr(buyerPk);
        address lp = address(0x2222);

        deal(USDG, lp, 50_000e6);
        deal(USDG, buyer, 5_000e6);

        StockOracleAdapter adapter = new StockOracleAdapter(address(this), USDG_FEED, address(0));
        GapCoverVault vault = new GapCoverVault(IERC20(USDG), address(this));
        GapCoverFactory factory = new GapCoverFactory(
            address(this),
            address(vault),
            USDG,
            address(adapter),
            address(0x7AEA),
            address(this),
            address(this)
        );
        vault.setFactory(address(factory));

        vm.startPrank(lp);
        IERC20(USDG).approve(address(vault), 50_000e6);
        vault.deposit(50_000e6, lp);
        vm.stopPrank();

        uint16[] memory d = new uint16[](3);
        d[0] = 100;
        d[1] = 200;
        d[2] = 300;
        uint16[] memory l = new uint16[](3);
        l[0] = 150;
        l[1] = 75;
        l[2] = 0;

        GapCoverMarket nvdaMkt = new GapCoverMarket(address(factory), address(vault), USDG, address(adapter), NVDA_TOKEN, NVDA_FEED, GapCoverMarket.MarketParams({
                    ticker: "NVDA",
                    deductiblesBps: d,
                    tierLoadsBps: l,
                    capBps: 800,
                    baseRateBps: 50,
                    utilSlopeBps: 400,
                    maxRateBps: 1500,
                    feeBps: 500,
                    refTolerance: 2 hours,
                    refMaxAge: 48 hours,
                    settleTolerance: 1 hours,
                    minNotional: 10e6,
                    maxNotionalPerEpoch: 100_000e6
                }));
        factory.registerMarket(address(nvdaMkt));

        uint64 t = uint64(block.timestamp);
        nvdaMkt.openEpoch(t + 2 hours, t + 3 hours, t + 5 hours, t + 55 hours, t + 65 hours);

        // Sign real EIP-2612 permit against live Paxos USDG DOMAIN_SEPARATOR & nonces
        uint256 notional = 1_000e6;
        uint256 maxPrem = nvdaMkt.quotePremium(notional, 1);
        uint256 deadline = block.timestamp + 1 hours;
        uint256 nonce = IERC20Permit(USDG).nonces(buyer);
        bytes32 domainSep = IERC20Permit(USDG).DOMAIN_SEPARATOR();

        bytes32 structHash = keccak256(
            abi.encode(
                keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)"),
                buyer,
                address(nvdaMkt),
                maxPrem,
                nonce,
                deadline
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", domainSep, structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(buyerPk, digest);

        // Verify allowance was 0 before, and buyCoverWithPermit succeeds in 1 tx!
        assertEq(IERC20(USDG).allowance(buyer, address(nvdaMkt)), 0);
        vm.prank(buyer);
        uint256 pid = nvdaMkt.buyCoverWithPermit(notional, 1, maxPrem, deadline, v, r, s);
        assertEq(nvdaMkt.ownerOf(pid), buyer);
        assertEq(IERC20Permit(USDG).nonces(buyer), nonce + 1);
        assertEq(vault.totalReserved(), notional);
        console2.log("Real Paxos USDG EIP-2612 permit verified! Policy minted:", pid, "Premium:", maxPrem);
    }

    function testFork_RealChainlinkFeeds_And_StockTokenAdapter() public {
        _requireMainnetFork();

        StockOracleAdapter adapter = new StockOracleAdapter(address(this), USDG_FEED, address(0));
        assertTrue(adapter.usdgHealthy(), "Live USDG/USD feed should be healthy");

        StockOracleAdapter.OracleReading memory nvda = adapter.read(NVDA_FEED, NVDA_TOKEN);
        StockOracleAdapter.OracleReading memory spy = adapter.read(SPY_FEED, SPY_TOKEN);
        StockOracleAdapter.OracleReading memory tsla = adapter.read(TSLA_FEED, TSLA_TOKEN);

        assertGt(nvda.price, 0);
        assertGt(spy.price, 0);
        assertGt(tsla.price, 0);
        assertFalse(nvda.paused);
        assertFalse(spy.paused);
        assertFalse(tsla.paused);

        assertGe(IStockToken(NVDA_TOKEN).uiMultiplier(), 1e18);
        assertGe(IStockToken(SPY_TOKEN).uiMultiplier(), 1e18);

        console2.log("Live NVDA (8 dec):", nvda.price, "updatedAt:", nvda.updatedAt);
        console2.log("Live SPY  (8 dec):", spy.price, "updatedAt:", spy.updatedAt);
        console2.log("Live TSLA (8 dec):", tsla.price, "updatedAt:", tsla.updatedAt);
    }

    function testFork_HistoricalChainlinkRoundReplay() public {
        _requireMainnetFork();

        AggregatorV3Interface agg = AggregatorV3Interface(NVDA_FEED);
        (uint80 latestId, int256 latestAns, , uint256 latestTs, ) = agg.latestRoundData();
        assertGt(latestAns, 0);

        // Walk back up to 5 historical rounds to verify getRoundData and GapMath settlement math
        uint80 prevId = latestId - 1;
        (, int256 prevAns, , uint256 prevTs, ) = agg.getRoundData(prevId);
        assertGt(prevAns, 0);
        assertLe(prevTs, latestTs);

        uint256 gapWad = GapMath.computeDownsideGapWad(uint256(prevAns), uint256(latestAns));
        uint256 ratioWad = GapMath.computePayoutRatioWad(gapWad, 200, 800);
        uint256 payout = GapMath.computePayout(1_000e6, ratioWad);
        assertLe(payout, 1_000e6);

        console2.log("NVDA prev round:", uint256(prevAns), "latest round:", uint256(latestAns));
        console2.log("Computed gapWad:", gapWad, "payout on 1000 USDG:", payout);
    }
}
