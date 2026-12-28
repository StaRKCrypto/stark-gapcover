// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title IStockOracleAdapter
/// @notice Session-aware Chainlink oracle adapter for Robinhood Stock Tokens and Paxos USDG health.
interface IStockOracleAdapter {
    struct OracleReading {
        uint256 price;      // Normalized to 8 decimals
        uint64 updatedAt;
        uint80 roundId;
        bool paused;
    }

    function read(address feed, address stockToken) external view returns (OracleReading memory);

    function readReference(
        address feed,
        address stockToken,
        uint64 minUpdatedAt,
        uint64 maxAge
    ) external view returns (OracleReading memory);

    function readSettlement(
        address feed,
        address stockToken,
        uint64 refUpdatedAt,
        uint64 minUpdatedAt
    ) external view returns (OracleReading memory);

    function usdgHealthy() external view returns (bool);
}
