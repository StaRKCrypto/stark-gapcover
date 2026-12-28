// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title IStockToken
/// @notice Minimal interface for Robinhood Stock Tokens (ERC-8056 multiplier + oracle pause flag).
/// @dev Callers must use try/catch for oraclePaused() because testnet faucet tokens revert on it.
interface IStockToken {
    /// @notice ERC-8056 scaled UI multiplier (1e18 = 1.0). Chainlink feeds already reflect this.
    function uiMultiplier() external view returns (uint256);

    /// @notice Returns true while a corporate action or oracle pause is active on mainnet Stock Tokens.
    function oraclePaused() external view returns (bool);
}
