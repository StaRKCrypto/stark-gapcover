// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title IGapCoverVault
/// @notice Interface used by GapCoverMarket and GapCoverFactory to coordinate USDG reserves and payouts.
interface IGapCoverVault {
    function totalAssets() external view returns (uint256);
    function totalReserved() external view returns (uint256);
    function freeLiquidity() external view returns (uint256);
    function isMarket(address market) external view returns (bool);

    function reserve(uint256 amount) external;
    function release(uint256 amount) external;
    function payOut(address to, uint256 amount) external;
    function absorbPremium(uint256 amount) external;
    function setMarket(address market, bool allowed) external;
}
