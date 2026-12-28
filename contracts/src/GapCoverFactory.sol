// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Ownable2Step, Ownable} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {IGapCoverFactory} from "./interfaces/IGapCoverFactory.sol";
import {IGapCoverVault} from "./interfaces/IGapCoverVault.sol";
import {GapCoverMarket} from "./GapCoverMarket.sol";

/// @title GapCoverFactory
/// @notice Registers per-stock GapCoverMarket instances and holds global protocol roles.
/// @dev Designed to be owned by a 48h TimelockController on mainnet via Ownable2Step.
///      Markets are deployed externally and registered via registerMarket() to keep factory
///      runtime bytecode well under the EIP-170 24,576-byte limit on Arbitrum Orbit chains.
///      Guardian can pause new cover sales only; claims, refunds, settlements, and withdrawals are never paused.
contract GapCoverFactory is Ownable2Step, IGapCoverFactory {
    address public immutable vault;
    address public immutable usdg;
    address public immutable oracleAdapter;

    address public treasury;
    address public guardian;
    address public keeper;
    bool public salesPaused;

    address[] public allMarkets;
    mapping(address => address) public marketByStockToken;
    mapping(address => bool) public isRegisteredMarket;

    event MarketCreated(
        address indexed market,
        address indexed stockToken,
        address indexed feed,
        string ticker
    );
    event TreasuryUpdated(address indexed newTreasury);
    event GuardianUpdated(address indexed newGuardian);
    event KeeperUpdated(address indexed newKeeper);
    event SalesPausedUpdated(bool paused);

    error ZeroAddress();
    error MarketAlreadyExists(address stockToken);
    error MarketAlreadyRegistered(address market);
    error InvalidMarketConfig();
    error OnlyGuardianOrOwner();

    constructor(
        address initialOwner,
        address _vault,
        address _usdg,
        address _oracleAdapter,
        address _treasury,
        address _guardian,
        address _keeper
    ) Ownable(initialOwner) {
        if (
            _vault == address(0) ||
            _usdg == address(0) ||
            _oracleAdapter == address(0) ||
            _treasury == address(0) ||
            _guardian == address(0) ||
            _keeper == address(0)
        ) revert ZeroAddress();

        vault = _vault;
        usdg = _usdg;
        oracleAdapter = _oracleAdapter;
        treasury = _treasury;
        guardian = _guardian;
        keeper = _keeper;
    }

    /// @notice Registers a deployed GapCoverMarket after validating its immutable wiring and authorizes it in the shared GapCoverVault.
    function registerMarket(address market) external onlyOwner returns (address) {
        if (market == address(0)) revert ZeroAddress();
        if (isRegisteredMarket[market]) revert MarketAlreadyRegistered(market);

        GapCoverMarket m = GapCoverMarket(market);
        if (
            address(m.factory()) != address(this) ||
            address(m.vault()) != vault ||
            address(m.usdg()) != usdg ||
            address(m.oracleAdapter()) != oracleAdapter ||
            m.feed() == address(0)
        ) revert InvalidMarketConfig();

        address stockToken = m.stockToken();
        if (stockToken != address(0) && marketByStockToken[stockToken] != address(0)) {
            revert MarketAlreadyExists(stockToken);
        }

        allMarkets.push(market);
        isRegisteredMarket[market] = true;
        if (stockToken != address(0)) {
            marketByStockToken[stockToken] = market;
        }

        emit MarketCreated(market, stockToken, m.feed(), m.ticker());

        IGapCoverVault(vault).setMarket(market, true);
        return market;
    }

    /// @notice Pauses or unpauses new cover sales across all markets. Never blocks claims, refunds, or settlement.
    function setSalesPaused(bool paused) external {
        if (msg.sender != guardian && msg.sender != owner()) revert OnlyGuardianOrOwner();
        salesPaused = paused;
        emit SalesPausedUpdated(paused);
    }

    function setTreasury(address newTreasury) external onlyOwner {
        if (newTreasury == address(0)) revert ZeroAddress();
        treasury = newTreasury;
        emit TreasuryUpdated(newTreasury);
    }

    function setGuardian(address newGuardian) external onlyOwner {
        if (newGuardian == address(0)) revert ZeroAddress();
        guardian = newGuardian;
        emit GuardianUpdated(newGuardian);
    }

    function setKeeper(address newKeeper) external onlyOwner {
        if (newKeeper == address(0)) revert ZeroAddress();
        keeper = newKeeper;
        emit KeeperUpdated(newKeeper);
    }

    function marketCount() external view returns (uint256) {
        return allMarkets.length;
    }

    function getAllMarkets() external view returns (address[] memory) {
        return allMarkets;
    }

    /// @notice Resolves Ownable vs IGapCoverFactory owner() view.
    function owner() public view override(Ownable, IGapCoverFactory) returns (address) {
        return super.owner();
    }
}
