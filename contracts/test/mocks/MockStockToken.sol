// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IStockToken} from "../../src/oracle/IStockToken.sol";

/// @notice Test-only mock of Robinhood Stock Token supporting normal, paused, and reverting oraclePaused() modes.
contract MockStockToken is IStockToken {
    uint256 public uiMultiplier = 1e18;
    bool private _paused;
    bool public revertOnPaused;

    function setPaused(bool p) external {
        _paused = p;
    }

    function setRevertOnPaused(bool r) external {
        revertOnPaused = r;
    }

    function setUiMultiplier(uint256 m) external {
        uiMultiplier = m;
    }

    function oraclePaused() external view returns (bool) {
        if (revertOnPaused) revert("not implemented on testnet faucet token");
        return _paused;
    }
}
