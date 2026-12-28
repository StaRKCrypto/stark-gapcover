// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC4626} from "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {Ownable2Step, Ownable} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IGapCoverVault} from "./interfaces/IGapCoverVault.sol";

/// @title GapCoverVault
/// @notice ERC-4626 Paxos USDG underwriter vault for StaRK GapCover.
/// @dev Enforces locked reserve accounting so LPs cannot withdraw collateral backing active epoch liability.
///      Uses a 6-decimal virtual share/asset offset against ERC-4626 inflation attacks.
contract GapCoverVault is ERC4626, Ownable2Step, ReentrancyGuard, IGapCoverVault {
    using SafeERC20 for IERC20;

    /// @notice Total USDG currently locked as active cover liability across all authorized markets.
    uint256 public totalReserved;

    /// @notice Authorized GapCoverMarket contracts allowed to reserve, release, and pay out USDG.
    mapping(address => bool) public isMarket;

    /// @notice Factory address authorized to register newly deployed markets.
    address public factory;

    /// @notice Cumulative net premiums absorbed by the vault (informational telemetry).
    uint256 public cumulativePremiums;

    /// @notice Cumulative payouts disbursed by the vault (informational telemetry).
    uint256 public cumulativePayouts;

    event MarketUpdated(address indexed market, bool allowed);
    event FactoryUpdated(address indexed newFactory);
    event LiquidityReserved(address indexed market, uint256 amount, uint256 newTotalReserved);
    event LiquidityReleased(address indexed market, uint256 amount, uint256 newTotalReserved);
    event PayoutDisbursed(address indexed market, address indexed recipient, uint256 amount);
    event PremiumAbsorbed(address indexed market, uint256 amount);

    error OnlyMarket();
    error OnlyOwnerOrFactory();
    error ZeroAddress();
    error ZeroAmount();
    error InsufficientFreeLiquidity(uint256 requested, uint256 available);
    error ReserveUnderflow(uint256 requested, uint256 reserved);

    modifier onlyMarket() {
        if (!isMarket[msg.sender]) revert OnlyMarket();
        _;
    }

    modifier onlyOwnerOrFactory() {
        if (msg.sender != owner() && msg.sender != factory) revert OnlyOwnerOrFactory();
        _;
    }

    /// @param usdg Paxos USDG token address (6 decimals).
    /// @param initialOwner Governance / admin address.
    constructor(IERC20 usdg, address initialOwner)
        ERC20("StaRK GapCover USDG Vault", "gcvUSDG")
        ERC4626(usdg)
        Ownable(initialOwner)
    {
        if (address(usdg) == address(0)) revert ZeroAddress();
    }

    /// @notice Sets the GapCoverFactory address authorized to register markets.
    function setFactory(address newFactory) external onlyOwner {
        if (newFactory == address(0)) revert ZeroAddress();
        factory = newFactory;
        emit FactoryUpdated(newFactory);
    }

    /// @inheritdoc IGapCoverVault
    function setMarket(address market, bool allowed) external onlyOwnerOrFactory {
        if (market == address(0)) revert ZeroAddress();
        isMarket[market] = allowed;
        emit MarketUpdated(market, allowed);
    }

    /// @inheritdoc IGapCoverVault
    function freeLiquidity() public view returns (uint256) {
        uint256 assets = totalAssets();
        return assets > totalReserved ? assets - totalReserved : 0;
    }

    /// @inheritdoc ERC4626
    /// @dev Caps withdrawable USDG to unlocked freeLiquidity().
    function maxWithdraw(address owner_) public view override returns (uint256) {
        return Math.min(super.maxWithdraw(owner_), freeLiquidity());
    }

    /// @inheritdoc ERC4626
    /// @dev Caps redeemable shares to what converts within freeLiquidity().
    function maxRedeem(address owner_) public view override returns (uint256) {
        return Math.min(super.maxRedeem(owner_), convertToShares(freeLiquidity()));
    }

    /// @inheritdoc IGapCoverVault
    function reserve(uint256 amount) external onlyMarket {
        if (amount == 0) revert ZeroAmount();
        uint256 avail = freeLiquidity();
        if (amount > avail) revert InsufficientFreeLiquidity(amount, avail);
        totalReserved += amount;
        emit LiquidityReserved(msg.sender, amount, totalReserved);
    }

    /// @inheritdoc IGapCoverVault
    function release(uint256 amount) external onlyMarket {
        if (amount == 0) revert ZeroAmount();
        if (amount > totalReserved) revert ReserveUnderflow(amount, totalReserved);
        totalReserved -= amount;
        emit LiquidityReleased(msg.sender, amount, totalReserved);
    }

    /// @inheritdoc IGapCoverVault
    function payOut(address to, uint256 amount) external nonReentrant onlyMarket {
        if (to == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        if (amount > totalReserved) revert ReserveUnderflow(amount, totalReserved);

        totalReserved -= amount;
        cumulativePayouts += amount;
        IERC20(asset()).safeTransfer(to, amount);

        emit PayoutDisbursed(msg.sender, to, amount);
    }

    /// @inheritdoc IGapCoverVault
    /// @dev Called by GapCoverMarket immediately after transferring net premiums to the vault.
    function absorbPremium(uint256 amount) external onlyMarket {
        if (amount == 0) return;
        cumulativePremiums += amount;
        emit PremiumAbsorbed(msg.sender, amount);
    }

    /// @notice Total USDG held by the vault (override resolves ERC4626 vs IGapCoverVault).
    function totalAssets() public view override(ERC4626, IGapCoverVault) returns (uint256) {
        return super.totalAssets();
    }

    /// @dev Virtual offset of 6 decimals mitigates first-depositor ERC-4626 inflation attacks.
    function _decimalsOffset() internal pure override returns (uint8) {
        return 6;
    }

    /// @dev Defense-in-depth reentrancy and free-liquidity guard on all deposits.
    function _deposit(
        address caller,
        address receiver,
        uint256 assets,
        uint256 shares
    ) internal override nonReentrant {
        super._deposit(caller, receiver, assets, shares);
    }

    /// @dev Defense-in-depth reentrancy and free-liquidity guard on all withdrawals.
    function _withdraw(
        address caller,
        address receiver,
        address owner_,
        uint256 assets,
        uint256 shares
    ) internal override nonReentrant {
        uint256 avail = freeLiquidity();
        if (assets > avail) revert InsufficientFreeLiquidity(assets, avail);
        super._withdraw(caller, receiver, owner_, assets, shares);
    }
}
