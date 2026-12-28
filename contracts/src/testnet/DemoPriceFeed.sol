// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Ownable2Step, Ownable} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {AggregatorV3Interface} from "../interfaces/AggregatorV3Interface.sol";

/// @title DemoPriceFeed
/// @notice TESTNET-ONLY demo Chainlink AggregatorV3 price feed for Robinhood Chain Testnet (46630) and local tests.
/// @dev Chainlink Data Feeds are live on Robinhood Chain Mainnet (4663) only. Never deploy this on mainnet.
contract DemoPriceFeed is AggregatorV3Interface, Ownable2Step {
    uint8 private immutable _decimals;
    string private _description;

    struct Round {
        int256 answer;
        uint256 startedAt;
        uint256 updatedAt;
        uint80 answeredInRound;
    }

    uint80 public latestRound;
    mapping(uint80 => Round) private _rounds;

    event RoundUpdated(uint80 indexed roundId, int256 answer, uint256 updatedAt);

    error InvalidRoundId();
    error InvalidAnswer();

    constructor(
        address initialOwner,
        uint8 decimals_,
        string memory description_,
        int256 initialAnswer
    ) Ownable(initialOwner) {
        if (initialAnswer <= 0) revert InvalidAnswer();
        _decimals = decimals_;
        _description = description_;
        _pushRound(initialAnswer, block.timestamp);
    }

    /// @notice Pushes a new price round using block.timestamp.
    function setPrice(int256 newAnswer) external onlyOwner {
        if (newAnswer <= 0) revert InvalidAnswer();
        _pushRound(newAnswer, block.timestamp);
    }

    /// @notice Pushes a new price round with an explicit timestamp (for demo epoch simulation & tests).
    function setPriceAt(int256 newAnswer, uint256 updatedAt) external onlyOwner {
        if (newAnswer <= 0) revert InvalidAnswer();
        _pushRound(newAnswer, updatedAt);
    }

    /// @notice Pushes a raw round (allows testing negative/zero/incomplete rounds in local unit tests).
    function setRawRound(
        int256 answer,
        uint256 startedAt,
        uint256 updatedAt,
        uint80 answeredInRound
    ) external onlyOwner {
        uint80 nextId = latestRound + 1;
        latestRound = nextId;
        _rounds[nextId] = Round({
            answer: answer,
            startedAt: startedAt,
            updatedAt: updatedAt,
            answeredInRound: answeredInRound
        });
        emit RoundUpdated(nextId, answer, updatedAt);
    }

    function decimals() external view returns (uint8) {
        return _decimals;
    }

    function description() external view returns (string memory) {
        return _description;
    }

    function version() external pure returns (uint256) {
        return 1;
    }

    function getRoundData(uint80 _roundId)
        external
        view
        returns (
            uint80 roundId,
            int256 answer,
            uint256 startedAt,
            uint256 updatedAt,
            uint80 answeredInRound
        )
    {
        if (_roundId == 0 || _roundId > latestRound) revert InvalidRoundId();
        Round memory r = _rounds[_roundId];
        return (_roundId, r.answer, r.startedAt, r.updatedAt, r.answeredInRound);
    }

    function latestRoundData()
        external
        view
        returns (
            uint80 roundId,
            int256 answer,
            uint256 startedAt,
            uint256 updatedAt,
            uint80 answeredInRound
        )
    {
        Round memory r = _rounds[latestRound];
        return (latestRound, r.answer, r.startedAt, r.updatedAt, r.answeredInRound);
    }

    function _pushRound(int256 answer, uint256 updatedAt) internal {
        uint80 nextId = latestRound + 1;
        latestRound = nextId;
        _rounds[nextId] = Round({
            answer: answer,
            startedAt: updatedAt,
            updatedAt: updatedAt,
            answeredInRound: nextId
        });
        emit RoundUpdated(nextId, answer, updatedAt);
    }
}
