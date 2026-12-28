// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {GapCoverVault} from "../src/GapCoverVault.sol";
import {GapCoverFactory} from "../src/GapCoverFactory.sol";
import {GapCoverMarket} from "../src/GapCoverMarket.sol";
import {StockOracleAdapter} from "../src/oracle/StockOracleAdapter.sol";
import {DemoPriceFeed} from "../src/testnet/DemoPriceFeed.sol";

/// @title DeployTestnet
/// @notice Deployment script for Robinhood Chain Testnet (46630).
/// @dev Uses official Paxos testnet USDG and verified Robinhood testnet Stock Tokens,
///      deploys TSLA, AMZN, NFLX, and NVDA markets, and opens initial WEEKEND & EARNINGS epochs.
contract DeployTestnet is Script {
    // Verified Robinhood Chain Testnet (46630) addresses
    address public constant TESTNET_USDG = 0x7E955252E15c84f5768B83c41a71F9eba181802F;
    address public constant TESTNET_TSLA = 0xC9f9c86933092BbbfFF3CCb4b105A4A94bf3Bd4E;
    address public constant TESTNET_AMZN = 0x5884aD2f920c162CFBbACc88C9C51AA75eC09E02;
    address public constant TESTNET_NFLX = 0x3b8262A63d25f0477c4DDE23F83cfe22Cb768C93;

    function run() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);

        vm.startBroadcast(deployerKey);

        // 1. Demo feeds (Chainlink feeds exist on RH mainnet 4663 only; initialized near live prices)
        DemoPriceFeed usdgFeed = new DemoPriceFeed(deployer, 8, "DEMO USDG / USD", 100_000_000);
        DemoPriceFeed tslaFeed = new DemoPriceFeed(deployer, 8, "DEMO TSLA / USD", 384_38_000_000);
        DemoPriceFeed amznFeed = new DemoPriceFeed(deployer, 8, "DEMO AMZN / USD", 271_69_000_000);
        DemoPriceFeed nflxFeed = new DemoPriceFeed(deployer, 8, "DEMO NFLX / USD", 920_00_000_000);
        DemoPriceFeed nvdaFeed = new DemoPriceFeed(deployer, 8, "DEMO NVDA / USD", 138_43_000_000);

        // 2. Oracle adapter, vault, factory
        StockOracleAdapter adapter = new StockOracleAdapter(deployer, address(usdgFeed), address(0));
        GapCoverVault vault = new GapCoverVault(IERC20(TESTNET_USDG), deployer);
        GapCoverFactory factory = new GapCoverFactory(
            deployer,
            address(vault),
            TESTNET_USDG,
            address(adapter),
            deployer,
            deployer,
            deployer
        );
        vault.setFactory(address(factory));

        // 3. Default WEEKEND market params
        uint16[] memory deductibles = new uint16[](3);
        deductibles[0] = 100; // 1%
        deductibles[1] = 200; // 2%
        deductibles[2] = 300; // 3%

        uint16[] memory loads = new uint16[](3);
        loads[0] = 150; // +1.50%
        loads[1] = 75;  // +0.75%
        loads[2] = 0;   // +0.00%

        GapCoverMarket.MarketParams memory baseParams = GapCoverMarket.MarketParams({
            ticker: "TSLA",
            deductiblesBps: deductibles,
            tierLoadsBps: loads,
            capBps: 800,
            baseRateBps: 75,
            utilSlopeBps: 400,
            maxRateBps: 1500,
            feeBps: 500,
            refTolerance: 2 hours,
            refMaxAge: 25 hours,
            settleTolerance: 1 hours,
            minNotional: 10e6,
            maxNotionalPerEpoch: 100_000e6
        });

        GapCoverMarket tslaMarket = new GapCoverMarket(
            address(factory), address(vault), TESTNET_USDG, address(adapter), TESTNET_TSLA, address(tslaFeed), baseParams
        );
        factory.registerMarket(address(tslaMarket));

        baseParams.ticker = "AMZN";
        baseParams.baseRateBps = 50;
        GapCoverMarket amznMarket = new GapCoverMarket(
            address(factory), address(vault), TESTNET_USDG, address(adapter), TESTNET_AMZN, address(amznFeed), baseParams
        );
        factory.registerMarket(address(amznMarket));

        baseParams.ticker = "NFLX";
        baseParams.baseRateBps = 65;
        GapCoverMarket nflxMarket = new GapCoverMarket(
            address(factory), address(vault), TESTNET_USDG, address(adapter), TESTNET_NFLX, address(nflxFeed), baseParams
        );
        factory.registerMarket(address(nflxMarket));

        baseParams.ticker = "NVDA";
        baseParams.baseRateBps = 80;
        GapCoverMarket nvdaMarket = new GapCoverMarket(
            address(factory), address(vault), TESTNET_USDG, address(adapter), address(0), address(nvdaFeed), baseParams
        );
        factory.registerMarket(address(nvdaMarket));

        // 4. Open live initial epochs: WEEKEND on TSLA & AMZN, EARNINGS on NFLX & NVDA
        uint64 saleEnd = uint64(block.timestamp + 4 days);
        uint64 refStart = saleEnd + 1 hours;
        uint64 refEnd = refStart + 4 hours;
        uint64 settleAfter = refEnd + 2 days;
        uint64 settleDeadline = settleAfter + 1 days;

        tslaMarket.openEpoch(saleEnd, refStart, refEnd, settleAfter, settleDeadline);
        amznMarket.openEpoch(saleEnd, refStart, refEnd, settleAfter, settleDeadline);

        uint16[] memory earningsDeductibles = new uint16[](3);
        earningsDeductibles[0] = 300; // 3%
        earningsDeductibles[1] = 500; // 5%
        earningsDeductibles[2] = 700; // 7%

        uint16[] memory earningsLoads = new uint16[](3);
        earningsLoads[0] = 250; // +2.50%
        earningsLoads[1] = 125; // +1.25%
        earningsLoads[2] = 0;   // +0.00%

        nflxMarket.openCustomEpoch(
            GapCoverMarket.EpochType.EARNINGS,
            saleEnd,
            refStart,
            refEnd,
            settleAfter,
            settleDeadline,
            earningsDeductibles,
            earningsLoads,
            1500, // 15% cap
            180,  // 1.80% base rate
            500,  // 5.00% util slope
            2500  // 25.00% max rate
        );
        nvdaMarket.openCustomEpoch(
            GapCoverMarket.EpochType.EARNINGS,
            saleEnd,
            refStart,
            refEnd,
            settleAfter,
            settleDeadline,
            earningsDeductibles,
            earningsLoads,
            1500, // 15% cap
            200,  // 2.00% base rate
            500,  // 5.00% util slope
            2500  // 25.00% max rate
        );

        vm.stopBroadcast();

        console2.log("USDG Feed:", address(usdgFeed));
        console2.log("TSLA Feed:", address(tslaFeed));
        console2.log("AMZN Feed:", address(amznFeed));
        console2.log("NFLX Feed:", address(nflxFeed));
        console2.log("NVDA Feed:", address(nvdaFeed));
        console2.log("OracleAdapter:", address(adapter));
        console2.log("Vault:", address(vault));
        console2.log("Factory:", address(factory));
        console2.log("TSLA Market:", address(tslaMarket));
        console2.log("AMZN Market:", address(amznMarket));
        console2.log("NFLX Market:", address(nflxMarket));
        console2.log("NVDA Market:", address(nvdaMarket));
    }
}
