// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {GapCoverVault} from "../../src/GapCoverVault.sol";
import {GapCoverMarket} from "../../src/GapCoverMarket.sol";
import {GapCoverFactory} from "../../src/GapCoverFactory.sol";
import {StockOracleAdapter} from "../../src/oracle/StockOracleAdapter.sol";
import {DemoPriceFeed} from "../../src/testnet/DemoPriceFeed.sol";
import {MockUSDG} from "../mocks/MockUSDG.sol";
import {MockStockToken} from "../mocks/MockStockToken.sol";

contract GapCoverHandler is Test {
    MockUSDG public usdg;
    GapCoverVault public vault;
    GapCoverFactory public factory;
    GapCoverMarket public nvdaMarket;
    GapCoverMarket public spyMarket;
    DemoPriceFeed public nvdaFeed;
    DemoPriceFeed public spyFeed;

    address public owner;
    address public treasury;
    address[] public lps;
    address[] public buyers;

    uint256 public totalMinted;
    uint256[] public nvdaPolicies;
    uint256[] public spyPolicies;

    constructor(
        MockUSDG _usdg,
        GapCoverVault _vault,
        GapCoverFactory _factory,
        GapCoverMarket _nvdaMarket,
        GapCoverMarket _spyMarket,
        DemoPriceFeed _nvdaFeed,
        DemoPriceFeed _spyFeed,
        address _owner,
        address _treasury,
        address[] memory _lps,
        address[] memory _buyers,
        uint256 _totalMinted
    ) {
        usdg = _usdg;
        vault = _vault;
        factory = _factory;
        nvdaMarket = _nvdaMarket;
        spyMarket = _spyMarket;
        nvdaFeed = _nvdaFeed;
        spyFeed = _spyFeed;
        owner = _owner;
        treasury = _treasury;
        lps = _lps;
        buyers = _buyers;
        totalMinted = _totalMinted;
    }

    function lpDeposit(uint256 lpIdx, uint256 amount) external {
        address lp = lps[lpIdx % lps.length];
        uint256 bal = usdg.balanceOf(lp);
        if (bal < 10e6) return;
        amount = bound(amount, 10e6, bal);

        vm.startPrank(lp);
        usdg.approve(address(vault), amount);
        vault.deposit(amount, lp);
        vm.stopPrank();
    }

    function lpWithdraw(uint256 lpIdx, uint256 amount) external {
        address lp = lps[lpIdx % lps.length];
        uint256 maxW = vault.maxWithdraw(lp);
        if (maxW == 0) return;
        amount = bound(amount, 1, maxW);

        vm.prank(lp);
        vault.withdraw(amount, lp, lp);
    }

    function openEpoch(uint256 mktSel, bool isEarnings) external {
        GapCoverMarket mkt = mktSel % 2 == 0 ? nvdaMarket : spyMarket;
        GapCoverMarket.Epoch memory ep = mkt.currentEpoch();
        if (
            ep.status != GapCoverMarket.Status.None &&
            ep.status != GapCoverMarket.Status.Settled &&
            ep.status != GapCoverMarket.Status.Voided
        ) return;

        uint64 t = uint64(block.timestamp);
        vm.prank(owner);
        if (isEarnings) {
            uint16[] memory d = new uint16[](2);
            d[0] = 400;
            d[1] = 600;
            uint16[] memory l = new uint16[](2);
            l[0] = 150;
            l[1] = 50;
            mkt.openCustomEpoch(
                GapCoverMarket.EpochType.EARNINGS,
                t + 2 hours,
                t + 3 hours,
                t + 4 hours,
                t + 18 hours,
                t + 24 hours,
                d,
                l,
                1600,
                300,
                400,
                2500
            );
        } else {
            mkt.openEpoch(t + 4 hours, t + 5 hours, t + 7 hours, t + 55 hours, t + 65 hours);
        }
    }

    function buyCover(uint256 mktSel, uint256 buyerIdx, uint256 notional, uint8 tierSeed) external {
        GapCoverMarket mkt = mktSel % 2 == 0 ? nvdaMarket : spyMarket;
        GapCoverMarket.Epoch memory ep = mkt.currentEpoch();
        if (ep.status != GapCoverMarket.Status.Open || block.timestamp >= ep.saleEnd) return;

        uint256 free = vault.freeLiquidity();
        if (free < mkt.minNotional()) return;

        uint256 remainingCap = mkt.maxNotionalPerEpoch() - ep.soldNotional;
        uint256 maxAllowed = free < remainingCap ? free : remainingCap;
        if (maxAllowed < mkt.minNotional()) return;

        notional = bound(notional, mkt.minNotional(), maxAllowed);
        uint16[] memory deds = mkt.epochDeductibles(mkt.currentEpochId());
        uint8 tier = uint8(tierSeed % deds.length);

        uint256 prem = mkt.quotePremium(notional, tier);
        address b = buyers[buyerIdx % buyers.length];
        if (usdg.balanceOf(b) < prem) return;

        vm.startPrank(b);
        usdg.approve(address(mkt), prem);
        uint256 pid = mkt.buyCover(notional, tier, prem);
        vm.stopPrank();

        if (mktSel % 2 == 0) nvdaPolicies.push(pid);
        else spyPolicies.push(pid);
    }

    function advanceAndSettleOrVoid(uint256 mktSel, uint256 priceBps, bool doVoid) external {
        GapCoverMarket mkt = mktSel % 2 == 0 ? nvdaMarket : spyMarket;
        DemoPriceFeed feed = mktSel % 2 == 0 ? nvdaFeed : spyFeed;
        GapCoverMarket.Epoch memory ep = mkt.currentEpoch();

        if (ep.status == GapCoverMarket.Status.Open || ep.status == GapCoverMarket.Status.SaleClosed) {
            if (doVoid) {
                vm.warp(ep.refEnd + 1);
                mkt.voidEpoch();
                return;
            }
            if (block.timestamp < ep.refStart) vm.warp(ep.refStart + 10);
            if (block.timestamp > ep.refEnd) {
                mkt.voidEpoch();
                return;
            }
            vm.prank(owner);
            feed.setPrice(10_000_000_000);
            mkt.fixReference();
        } else if (ep.status == GapCoverMarket.Status.Referenced) {
            if (doVoid || block.timestamp > ep.settleDeadline) {
                if (block.timestamp <= ep.settleDeadline) vm.warp(ep.settleDeadline + 1);
                mkt.voidEpoch();
                return;
            }
            if (block.timestamp < ep.settleAfter) vm.warp(ep.settleAfter + 10);
            priceBps = bound(priceBps, 7_500, 11_000); // -25% to +10%
            int256 newPrice = int256((10_000_000_000 * priceBps) / 10_000);
            vm.prank(owner);
            feed.setPrice(newPrice);
            mkt.settle();
        }
    }

    function claimOrRefund(uint256 mktSel, uint256 polIdx) external {
        GapCoverMarket mkt = mktSel % 2 == 0 ? nvdaMarket : spyMarket;
        uint256[] storage list = mktSel % 2 == 0 ? nvdaPolicies : spyPolicies;
        if (list.length == 0) return;

        uint256 pid = list[polIdx % list.length];
        GapCoverMarket.Policy memory pol = mkt.policyInfo(pid);
        if (pol.claimed) return;

        GapCoverMarket.Epoch memory ep = mkt.epochInfo(pol.epochId);
        address holder = mkt.ownerOf(pid);

        if (ep.status == GapCoverMarket.Status.Settled) {
            vm.prank(holder);
            mkt.claim(pid);
        } else if (ep.status == GapCoverMarket.Status.Voided) {
            vm.prank(holder);
            mkt.refund(pid);
        }
    }

    function expectedTotalReserved() external view returns (uint256 total) {
        total += _marketReserved(nvdaMarket);
        total += _marketReserved(spyMarket);
    }

    function _marketReserved(GapCoverMarket mkt) internal view returns (uint256 sum) {
        uint256 maxEp = mkt.currentEpochId();
        for (uint256 i = 1; i <= maxEp; ++i) {
            sum += mkt.epochInfo(i).reserved;
        }
    }

    function sumAllBalances() external view returns (uint256 sum) {
        sum += usdg.balanceOf(address(vault));
        sum += usdg.balanceOf(address(nvdaMarket));
        sum += usdg.balanceOf(address(spyMarket));
        sum += usdg.balanceOf(treasury);
        for (uint256 i = 0; i < lps.length; ++i) sum += usdg.balanceOf(lps[i]);
        for (uint256 i = 0; i < buyers.length; ++i) sum += usdg.balanceOf(buyers[i]);
    }
}

contract GapCoverInvariantTest is Test {
    MockUSDG internal usdg;
    DemoPriceFeed internal nvdaFeed;
    DemoPriceFeed internal spyFeed;
    MockStockToken internal nvdaToken;
    MockStockToken internal spyToken;
    StockOracleAdapter internal adapter;
    GapCoverVault internal vault;
    GapCoverFactory internal factory;
    GapCoverMarket internal nvdaMarket;
    GapCoverMarket internal spyMarket;
    GapCoverHandler internal handler;

    address internal owner = address(0xA11CE);
    address internal treasury = address(0x7AEA);

    function setUp() public {
        vm.warp(1_767_000_000);
        usdg = new MockUSDG();
        nvdaFeed = new DemoPriceFeed(owner, 8, "NVDA", 10_000_000_000);
        spyFeed = new DemoPriceFeed(owner, 8, "SPY", 10_000_000_000);
        nvdaToken = new MockStockToken();
        spyToken = new MockStockToken();

        vm.startPrank(owner);
        adapter = new StockOracleAdapter(owner, address(0), address(0));
        vault = new GapCoverVault(IERC20(address(usdg)), owner);
        factory = new GapCoverFactory(owner, address(vault), address(usdg), address(adapter), treasury, owner, owner);
        vault.setFactory(address(factory));

        uint16[] memory d = new uint16[](3);
        d[0] = 100;
        d[1] = 200;
        d[2] = 300;
        uint16[] memory l = new uint16[](3);
        l[0] = 150;
        l[1] = 75;
        l[2] = 0;

        GapCoverMarket.MarketParams memory p = GapCoverMarket.MarketParams({
            ticker: "NVDA",
            deductiblesBps: d,
            tierLoadsBps: l,
            capBps: 800,
            baseRateBps: 50,
            utilSlopeBps: 400,
            maxRateBps: 1500,
            feeBps: 500,
            refTolerance: 1 hours,
            refMaxAge: 25 hours,
            settleTolerance: 1 hours,
            minNotional: 10e6,
            maxNotionalPerEpoch: 500_000e6
        });

        nvdaMarket = new GapCoverMarket(address(factory), address(vault), address(usdg), address(adapter), address(nvdaToken), address(nvdaFeed), p);
        factory.registerMarket(address(nvdaMarket));
        p.ticker = "SPY";
        spyMarket = new GapCoverMarket(address(factory), address(vault), address(usdg), address(adapter), address(spyToken), address(spyFeed), p);
        factory.registerMarket(address(spyMarket));
        vm.stopPrank();

        address[] memory lps = new address[](2);
        lps[0] = address(0x1001);
        lps[1] = address(0x1002);
        address[] memory buyers = new address[](2);
        buyers[0] = address(0x2001);
        buyers[1] = address(0x2002);

        uint256 totalMinted = 0;
        for (uint256 i = 0; i < lps.length; ++i) {
            usdg.mint(lps[i], 200_000e6);
            totalMinted += 200_000e6;
        }
        for (uint256 i = 0; i < buyers.length; ++i) {
            usdg.mint(buyers[i], 100_000e6);
            totalMinted += 100_000e6;
        }

        // Seed initial LP liquidity
        vm.startPrank(lps[0]);
        usdg.approve(address(vault), 100_000e6);
        vault.deposit(100_000e6, lps[0]);
        vm.stopPrank();

        handler = new GapCoverHandler(
            usdg,
            vault,
            factory,
            nvdaMarket,
            spyMarket,
            nvdaFeed,
            spyFeed,
            owner,
            treasury,
            lps,
            buyers,
            totalMinted
        );

        targetContract(address(handler));
    }

    function invariant_VaultSolvency() public view {
        assertGe(usdg.balanceOf(address(vault)), vault.totalReserved());
        assertEq(vault.totalAssets(), usdg.balanceOf(address(vault)));
    }

    function invariant_ExactReserveAccounting() public view {
        assertEq(vault.totalReserved(), handler.expectedTotalReserved());
    }

    function invariant_UsdgConservation() public view {
        assertEq(handler.sumAllBalances(), handler.totalMinted());
    }
}
