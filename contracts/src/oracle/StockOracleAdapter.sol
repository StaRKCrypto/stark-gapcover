// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Ownable2Step, Ownable} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {AggregatorV3Interface} from "../interfaces/AggregatorV3Interface.sol";
import {IStockOracleAdapter} from "../interfaces/IStockOracleAdapter.sol";
import {IStockToken} from "./IStockToken.sol";

/// @title StockOracleAdapter
/// @notice Session-aware Chainlink AggregatorV3 wrapper for Robinhood Stock Tokens and Paxos USDG health.
/// @dev Handles 24/5 stock feed staleness, ERC-8056 multiplier-adjusted prices, try/catch oraclePaused(),
///      decimals normalization to 8 decimals, round completeness, and optional L2 sequencer uptime checks.
contract StockOracleAdapter is IStockOracleAdapter, Ownable2Step {
    uint8 public constant TARGET_DECIMALS = 8;
    uint256 public constant USDG_MIN_PRICE = 98_000_000;  // $0.98 (8 decimals)
    uint256 public constant USDG_MAX_PRICE = 102_000_000; // $1.02 (8 decimals)
    uint64 public constant DEFAULT_USDG_HEARTBEAT = 25 hours;
    uint64 public constant SEQUENCER_GRACE_PERIOD = 1 hours;

    /// @notice Optional Chainlink USDG/USD feed for depeg guard (address(0) disables depeg check).
    address public usdgFeed;

    /// @notice Max acceptable age for USDG/USD feed readings.
    uint64 public usdgHeartbeat;

    /// @notice Optional L2 sequencer uptime feed (address(0) when not deployed on chain).
    address public sequencerUptimeFeed;

    event UsdgFeedUpdated(address indexed newFeed, uint64 newHeartbeat);
    event SequencerFeedUpdated(address indexed newFeed);

    error ZeroAddress();
    error InvalidFeedAnswer();
    error IncompleteRound();
    error InvalidTimestamp();
    error OraclePaused();
    error StalePrice();
    error RoundNotFresh();
    error SequencerDown();
    error SequencerGracePeriodNotOver();
    error UnsupportedDecimals(uint8 decimals);

    /// @param initialOwner Governance / admin address.
    /// @param _usdgFeed Chainlink USDG/USD feed proxy (or address(0) on testnet if unavailable).
    /// @param _sequencerUptimeFeed Optional L2 sequencer uptime feed (address(0) on Robinhood Chain today).
    constructor(
        address initialOwner,
        address _usdgFeed,
        address _sequencerUptimeFeed
    ) Ownable(initialOwner) {
        usdgFeed = _usdgFeed;
        usdgHeartbeat = DEFAULT_USDG_HEARTBEAT;
        sequencerUptimeFeed = _sequencerUptimeFeed;
    }

    /// @notice Updates the USDG/USD feed and heartbeat used by usdgHealthy().
    function setUsdgFeed(address newFeed, uint64 newHeartbeat) external onlyOwner {
        usdgFeed = newFeed;
        usdgHeartbeat = newHeartbeat == 0 ? DEFAULT_USDG_HEARTBEAT : newHeartbeat;
        emit UsdgFeedUpdated(newFeed, usdgHeartbeat);
    }

    /// @notice Updates the optional L2 sequencer uptime feed.
    function setSequencerUptimeFeed(address newFeed) external onlyOwner {
        sequencerUptimeFeed = newFeed;
        emit SequencerFeedUpdated(newFeed);
    }

    /// @inheritdoc IStockOracleAdapter
    function read(address feed, address stockToken) public view returns (OracleReading memory reading) {
        if (feed == address(0)) revert ZeroAddress();
        _checkSequencer();

        AggregatorV3Interface agg = AggregatorV3Interface(feed);
        (uint80 roundId, int256 answer, , uint256 updatedAt, uint80 answeredInRound) = agg.latestRoundData();

        if (answer <= 0) revert InvalidFeedAnswer();
        if (updatedAt == 0 || updatedAt > block.timestamp) revert InvalidTimestamp();
        if (answeredInRound < roundId) revert IncompleteRound();

        uint8 feedDecimals = agg.decimals();
        uint256 normalizedPrice = _normalizeTo8(uint256(answer), feedDecimals);

        bool paused = _readStockOraclePaused(stockToken);

        reading = OracleReading({
            price: normalizedPrice,
            updatedAt: uint64(updatedAt),
            roundId: roundId,
            paused: paused
        });
    }

    /// @inheritdoc IStockOracleAdapter
    function readReference(
        address feed,
        address stockToken,
        uint64 minUpdatedAt,
        uint64 maxAge
    ) external view returns (OracleReading memory reading) {
        reading = read(feed, stockToken);
        if (reading.paused) revert OraclePaused();
        if (reading.updatedAt < minUpdatedAt) revert StalePrice();
        if (maxAge > 0 && block.timestamp - reading.updatedAt > maxAge) revert StalePrice();
    }

    /// @inheritdoc IStockOracleAdapter
    function readSettlement(
        address feed,
        address stockToken,
        uint64 refUpdatedAt,
        uint64 minUpdatedAt
    ) external view returns (OracleReading memory reading) {
        reading = read(feed, stockToken);
        if (reading.paused) revert OraclePaused();
        if (reading.updatedAt <= refUpdatedAt) revert RoundNotFresh();
        if (reading.updatedAt < minUpdatedAt) revert StalePrice();
    }

    /// @inheritdoc IStockOracleAdapter
    /// @dev Returns true if usdgFeed is unset, or if USDG/USD is fresh and within [$0.98, $1.02].
    function usdgHealthy() external view returns (bool) {
        address feed = usdgFeed;
        if (feed == address(0)) return true;

        try AggregatorV3Interface(feed).latestRoundData() returns (
            uint80 roundId,
            int256 answer,
            uint256,
            uint256 updatedAt,
            uint80 answeredInRound
        ) {
            if (answer <= 0 || updatedAt == 0 || updatedAt > block.timestamp) return false;
            if (answeredInRound < roundId) return false;
            if (block.timestamp - updatedAt > usdgHeartbeat) return false;

            uint8 dec = AggregatorV3Interface(feed).decimals();
            if (dec > 38) return false;
            uint256 price8 = _normalizeTo8(uint256(answer), dec);
            return price8 >= USDG_MIN_PRICE && price8 <= USDG_MAX_PRICE;
        } catch {
            return false;
        }
    }

    /// @dev Checks optional L2 sequencer uptime feed.
    function _checkSequencer() internal view {
        address seqFeed = sequencerUptimeFeed;
        if (seqFeed == address(0)) return;

        (, int256 answer, uint256 startedAt, , ) = AggregatorV3Interface(seqFeed).latestRoundData();
        // Chainlink L2 sequencer feed: answer == 0 means UP, answer == 1 means DOWN
        if (answer != 0) revert SequencerDown();
        if (startedAt == 0 || block.timestamp - startedAt < SEQUENCER_GRACE_PERIOD) {
            revert SequencerGracePeriodNotOver();
        }
    }

    /// @dev Reads oraclePaused() via try/catch; reverts on testnet faucet tokens are treated as false (unknown).
    function _readStockOraclePaused(address stockToken) internal view returns (bool) {
        if (stockToken == address(0)) return false;
        try IStockToken(stockToken).oraclePaused() returns (bool isPaused) {
            return isPaused;
        } catch {
            return false;
        }
    }

    /// @dev Scales an unsigned Chainlink answer to 8 decimals.
    function _normalizeTo8(uint256 value, uint8 feedDecimals) internal pure returns (uint256) {
        if (feedDecimals == TARGET_DECIMALS) return value;
        if (feedDecimals < TARGET_DECIMALS) {
            return value * (10 ** (TARGET_DECIMALS - feedDecimals));
        }
        if (feedDecimals > 38) revert UnsupportedDecimals(feedDecimals);
        return value / (10 ** (feedDecimals - TARGET_DECIMALS));
    }
}
