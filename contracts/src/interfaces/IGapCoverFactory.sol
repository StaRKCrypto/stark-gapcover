// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title IGapCoverFactory
/// @notice Read interface queried by GapCoverMarket for global protocol state.
interface IGapCoverFactory {
    function owner() external view returns (address);
    function treasury() external view returns (address);
    function guardian() external view returns (address);
    function keeper() external view returns (address);
    function salesPaused() external view returns (bool);
}
