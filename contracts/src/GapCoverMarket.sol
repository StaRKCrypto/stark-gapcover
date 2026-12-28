// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IGapCoverVault} from "./interfaces/IGapCoverVault.sol";
import {IGapCoverFactory} from "./interfaces/IGapCoverFactory.sol";
import {IStockOracleAdapter} from "./interfaces/IStockOracleAdapter.sol";
import {GapMath} from "./libraries/GapMath.sol";

/// @title GapCoverMarket
/// @notice Per-stock parametric downside gap insurance market supporting both Weekend/Holiday
///         and Earnings-Night epochs, settled 100% in Paxos USDG via Chainlink Data Feeds.
/// @dev Policies are minted as transferable ERC-721 NFTs. Premiums are escrowed in the market
///      until settlement (sent to vault + treasury) or voiding (100% refunded to policy holders).
contract GapCoverMarket is ERC721, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint16 public constant MAX_FEE_BPS = 1_000; // 10% hard cap on protocol fee
    uint8 public constant MAX_TIERS = 8;

    enum EpochType {
        WEEKEND,
        EARNINGS
    }

    enum Status {
        None,
        Open,
        SaleClosed,
        Referenced,
        Settled,
        Voided
    }

    struct MarketParams {
        string ticker;
        uint16[] deductiblesBps;
        uint16[] tierLoadsBps;
        uint16 capBps;
        uint16 baseRateBps;
        uint16 utilSlopeBps;
        uint16 maxRateBps;
        uint16 feeBps;
        uint64 refTolerance;
        uint64 refMaxAge;
        uint64 settleTolerance;
        uint256 minNotional;
        uint256 maxNotionalPerEpoch;
    }

    struct Epoch {
        EpochType epochType;
        Status status;
        uint64 saleEnd;
        uint64 refStart;
        uint64 refEnd;
        uint64 settleAfter;
        uint64 settleDeadline;
        uint16 capBps;
        uint16 baseRateBps;
        uint16 utilSlopeBps;
        uint16 maxRateBps;
        uint16 feeBps;
        uint256 refPrice;
        uint64 refUpdatedAt;
        uint80 refRound;
        uint256 setPrice;
        uint64 setUpdatedAt;
        uint256 gapWad;
        uint256 soldNotional;
        uint256 reserved;
        uint256 premiums;
    }

    struct Policy {
        uint256 epochId;
        uint128 notional;
        uint128 premium;
        uint8 tier;
        bool claimed;
    }

    // Immutables
    IGapCoverFactory public immutable factory;
    IGapCoverVault public immutable vault;
    IERC20 public immutable usdg;
    IStockOracleAdapter public immutable oracleAdapter;
    address public immutable stockToken;
    address public immutable feed;

    // Default market parameters (used by openEpoch for standard WEEKEND epochs)
    string public ticker;
    uint16[] private _defaultDeductiblesBps;
    uint16[] private _defaultTierLoadsBps;
    uint16 public defaultCapBps;
    uint16 public defaultBaseRateBps;
    uint16 public defaultUtilSlopeBps;
    uint16 public defaultMaxRateBps;
    uint16 public defaultFeeBps;
    uint64 public refTolerance;
    uint64 public refMaxAge;
    uint64 public settleTolerance;
    uint256 public minNotional;
    uint256 public maxNotionalPerEpoch;

    // Epoch & policy storage
    uint256 public currentEpochId;
    uint256 public nextPolicyId = 1;

    mapping(uint256 => Epoch) private _epochs;
    mapping(uint256 => uint16[]) private _epochDeductiblesBps;
    mapping(uint256 => uint16[]) private _epochTierLoadsBps;
    mapping(uint256 => mapping(uint8 => uint256)) public epochTierNotional;
    mapping(uint256 => mapping(uint8 => uint256)) public epochTierPayoutRatioWad;
    mapping(uint256 => Policy) private _policies;

    event EpochCreated(
        uint256 indexed epochId,
        EpochType indexed epochType,
        uint64 saleEnd,
        uint64 refStart,
        uint64 refEnd,
        uint64 settleAfter,
        uint64 settleDeadline,
        uint16 capBps,
        uint16 baseRateBps
    );
    event CoverBought(
        uint256 indexed epochId,
        uint256 indexed policyId,
        EpochType indexed epochType,
        address buyer,
        uint256 notional,
        uint256 premium,
        uint8 tier
    );
    event SaleClosed(uint256 indexed epochId);
    event ReferenceFixed(uint256 indexed epochId, uint256 refPrice, uint64 refUpdatedAt, uint80 refRound);
    event EpochSettled(
        uint256 indexed epochId,
        EpochType indexed epochType,
        uint256 setPrice,
        uint64 setUpdatedAt,
        uint256 gapWad,
        uint256 netPremiumToVault,
        uint256 feeToTreasury,
        uint256 releasedReserve
    );
    event Claimed(uint256 indexed policyId, address indexed recipient, uint256 payout);
    event EpochVoided(uint256 indexed epochId, EpochType indexed epochType, uint256 releasedReserve);
    event Refunded(uint256 indexed policyId, address indexed recipient, uint256 refundAmount);
    event DefaultParamsUpdated(uint16 capBps, uint16 baseRateBps, uint16 utilSlopeBps, uint16 maxRateBps, uint16 feeBps);

    error OnlyGovernance();
    error OnlyKeeperOrGovernance();
    error ZeroAddress();
    error InvalidParams();
    error InvalidSchedule();
    error PreviousEpochActive();
    error SalesPaused();
    error UsdgUnhealthy();
    error EpochNotOpen();
    error SaleWindowEnded();
    error SaleWindowActive();
    error InvalidTier();
    error NotionalOutOfBounds();
    error EpochCapExceeded();
    error PremiumExceedsMax(uint256 premium, uint256 maxPremium);
    error InvalidReferenceWindow();
    error InvalidEpochStatus();
    error SettlementTooEarly();
    error SettlementWindowExpired();
    error CannotVoidYet();
    error NotPolicyOwner();
    error AlreadyClaimed();
    error PolicyDoesNotExist();

    modifier onlyGovernance() {
        if (msg.sender != factory.owner()) revert OnlyGovernance();
        _;
    }

    modifier onlyKeeperOrGovernance() {
        if (msg.sender != factory.keeper() && msg.sender != factory.owner()) {
            revert OnlyKeeperOrGovernance();
        }
        _;
    }

    constructor(
        address _factory,
        address _vault,
        address _usdg,
        address _oracleAdapter,
        address _stockToken,
        address _feed,
        MarketParams memory params
    )
        ERC721(
            string.concat("StaRK GapCover ", params.ticker, " Policy"),
            string.concat("GC-", params.ticker)
        )
    {
        if (
            _factory == address(0) ||
            _vault == address(0) ||
            _usdg == address(0) ||
            _oracleAdapter == address(0) ||
            _feed == address(0)
        ) revert ZeroAddress();

        _validateTierAndRateParams(
            params.deductiblesBps,
            params.tierLoadsBps,
            params.capBps,
            params.baseRateBps,
            params.maxRateBps
        );
        if (params.feeBps > MAX_FEE_BPS) revert InvalidParams();
        if (params.minNotional == 0 || params.maxNotionalPerEpoch < params.minNotional) revert InvalidParams();

        factory = IGapCoverFactory(_factory);
        vault = IGapCoverVault(_vault);
        usdg = IERC20(_usdg);
        oracleAdapter = IStockOracleAdapter(_oracleAdapter);
        stockToken = _stockToken;
        feed = _feed;

        ticker = params.ticker;
        _defaultDeductiblesBps = params.deductiblesBps;
        _defaultTierLoadsBps = params.tierLoadsBps;
        defaultCapBps = params.capBps;
        defaultBaseRateBps = params.baseRateBps;
        defaultUtilSlopeBps = params.utilSlopeBps;
        defaultMaxRateBps = params.maxRateBps;
        defaultFeeBps = params.feeBps;
        refTolerance = params.refTolerance;
        refMaxAge = params.refMaxAge;
        settleTolerance = params.settleTolerance;
        minNotional = params.minNotional;
        maxNotionalPerEpoch = params.maxNotionalPerEpoch;
    }

    // -------------------------------------------------------------------------
    // Epoch creation
    // -------------------------------------------------------------------------

    /// @notice Opens a standard WEEKEND/holiday epoch using the market's default tiers and pricing.
    function openEpoch(
        uint64 saleEnd,
        uint64 refStart,
        uint64 refEnd,
        uint64 settleAfter,
        uint64 settleDeadline
    ) external onlyKeeperOrGovernance returns (uint256 epochId) {
        uint16[] memory deds = _defaultDeductiblesBps;
        uint16[] memory loads = _defaultTierLoadsBps;
        epochId = _openEpochInternal(
            EpochType.WEEKEND,
            saleEnd,
            refStart,
            refEnd,
            settleAfter,
            settleDeadline,
            deds,
            loads,
            defaultCapBps,
            defaultBaseRateBps,
            defaultUtilSlopeBps,
            defaultMaxRateBps
        );
    }

    /// @notice Opens an epoch with explicit EpochType (WEEKEND or EARNINGS) and per-epoch tiers/pricing.
    /// @dev Enables wider deductibles/caps (e.g. 5% deductible / 15%-20% cap) and higher base rates for EARNINGS nights.
    function openCustomEpoch(
        EpochType epochType,
        uint64 saleEnd,
        uint64 refStart,
        uint64 refEnd,
        uint64 settleAfter,
        uint64 settleDeadline,
        uint16[] calldata deductiblesBps,
        uint16[] calldata tierLoadsBps,
        uint16 capBps,
        uint16 baseRateBps,
        uint16 utilSlopeBps,
        uint16 maxRateBps
    ) external onlyKeeperOrGovernance returns (uint256 epochId) {
        epochId = _openEpochInternal(
            epochType,
            saleEnd,
            refStart,
            refEnd,
            settleAfter,
            settleDeadline,
            deductiblesBps,
            tierLoadsBps,
            capBps,
            baseRateBps,
            utilSlopeBps,
            maxRateBps
        );
    }

    // -------------------------------------------------------------------------
    // Cover purchase
    // -------------------------------------------------------------------------

    /// @notice Quotes the USDG premium for a given notional and tier in the current open epoch.
    function quotePremium(uint256 notional, uint8 tier) public view returns (uint256) {
        uint256 epochId = currentEpochId;
        Epoch storage ep = _epochs[epochId];
        if (ep.status != Status.Open) revert EpochNotOpen();

        uint16[] storage loads = _epochTierLoadsBps[epochId];
        if (tier >= loads.length) revert InvalidTier();

        uint256 totalAssets = vault.totalAssets();
        uint256 reservedAfter = vault.totalReserved() + notional;
        uint256 rateBps = GapMath.computePremiumRateBps(
            ep.baseRateBps,
            ep.utilSlopeBps,
            loads[tier],
            ep.maxRateBps,
            reservedAfter,
            totalAssets
        );
        return GapMath.computePremium(notional, rateBps);
    }

    /// @notice Purchases downside gap cover for the current open epoch using prior USDG approval.
    function buyCover(
        uint256 notional,
        uint8 tier,
        uint256 maxPremium
    ) external nonReentrant returns (uint256 policyId) {
        return _buyCover(notional, tier, maxPremium);
    }

    /// @notice Purchases downside gap cover in one transaction using EIP-2612 USDG permit.
    /// @dev Uses try/catch around permit to prevent front-running griefing if permit was already submitted.
    function buyCoverWithPermit(
        uint256 notional,
        uint8 tier,
        uint256 maxPremium,
        uint256 deadline,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external nonReentrant returns (uint256 policyId) {
        try IERC20Permit(address(usdg)).permit(msg.sender, address(this), maxPremium, deadline, v, r, s) {} catch {}
        return _buyCover(notional, tier, maxPremium);
    }

    // -------------------------------------------------------------------------
    // Permissionless lifecycle transitions
    // -------------------------------------------------------------------------

    /// @notice Closes the sale window once saleEnd has passed.
    function closeSale() external {
        Epoch storage ep = _epochs[currentEpochId];
        if (ep.status != Status.Open) revert EpochNotOpen();
        if (block.timestamp < ep.saleEnd) revert SaleWindowActive();

        ep.status = Status.SaleClosed;
        emit SaleClosed(currentEpochId);
    }

    /// @notice Records the Chainlink closing mark within [refStart, refEnd].
    function fixReference() external nonReentrant {
        uint256 epochId = currentEpochId;
        Epoch storage ep = _epochs[epochId];
        if (ep.status != Status.Open && ep.status != Status.SaleClosed) revert InvalidEpochStatus();
        if (block.timestamp < ep.refStart || block.timestamp > ep.refEnd) revert InvalidReferenceWindow();

        uint64 minUpdatedAt = ep.refStart > refTolerance ? ep.refStart - refTolerance : 0;
        IStockOracleAdapter.OracleReading memory reading = oracleAdapter.readReference(
            feed,
            stockToken,
            minUpdatedAt,
            refMaxAge
        );

        ep.refPrice = reading.price;
        ep.refUpdatedAt = reading.updatedAt;
        ep.refRound = reading.roundId;
        ep.status = Status.Referenced;

        emit ReferenceFixed(epochId, reading.price, reading.updatedAt, reading.roundId);
    }

    /// @notice Settles the epoch using a fresh Chainlink reopen round within [settleAfter, settleDeadline].
    /// @dev Releases reserves for 0-payout tiers immediately and transfers net premiums to the vault and fee to treasury.
    function settle() external nonReentrant {
        uint256 epochId = currentEpochId;
        Epoch storage ep = _epochs[epochId];
        if (ep.status != Status.Referenced) revert InvalidEpochStatus();
        if (block.timestamp < ep.settleAfter) revert SettlementTooEarly();
        if (block.timestamp > ep.settleDeadline) revert SettlementWindowExpired();

        uint64 minUpdatedAt = ep.settleAfter > settleTolerance ? ep.settleAfter - settleTolerance : 0;
        IStockOracleAdapter.OracleReading memory reading = oracleAdapter.readSettlement(
            feed,
            stockToken,
            ep.refUpdatedAt,
            minUpdatedAt
        );

        uint256 gapWad = GapMath.computeDownsideGapWad(ep.refPrice, reading.price);
        ep.setPrice = reading.price;
        ep.setUpdatedAt = reading.updatedAt;
        ep.gapWad = gapWad;
        ep.status = Status.Settled;

        // Compute payout ratio per tier and release reserves for 0-payout tiers immediately
        uint16[] storage deductibles = _epochDeductiblesBps[epochId];
        uint256 tierCount = deductibles.length;
        uint256 reserveToRelease = 0;

        for (uint8 t = 0; t < tierCount; ++t) {
            uint256 ratioWad = GapMath.computePayoutRatioWad(gapWad, deductibles[t], ep.capBps);
            epochTierPayoutRatioWad[epochId][t] = ratioWad;
            if (ratioWad == 0) {
                uint256 tierNot = epochTierNotional[epochId][t];
                if (tierNot > 0) {
                    reserveToRelease += tierNot;
                }
            }
        }

        if (reserveToRelease > 0) {
            ep.reserved -= reserveToRelease;
            vault.release(reserveToRelease);
        }

        // Distribute escrowed premiums: protocol fee to treasury, net premium to vault
        uint256 totalPrem = ep.premiums;
        uint256 fee = 0;
        uint256 netPremium = 0;
        if (totalPrem > 0) {
            fee = Math.mulDiv(totalPrem, ep.feeBps, GapMath.BPS, Math.Rounding.Floor);
            netPremium = totalPrem - fee;

            if (fee > 0) {
                usdg.safeTransfer(factory.treasury(), fee);
            }
            if (netPremium > 0) {
                usdg.safeTransfer(address(vault), netPremium);
                vault.absorbPremium(netPremium);
            }
        }

        emit EpochSettled(
            epochId,
            ep.epochType,
            reading.price,
            reading.updatedAt,
            gapWad,
            netPremium,
            fee,
            reserveToRelease
        );
    }

    /// @notice Voids the current epoch if the reference or settlement deadline passed (e.g. prolonged oracle pause).
    /// @dev Releases all vault reserves immediately; policy holders can claim 100% premium refunds from escrow.
    function voidEpoch() external nonReentrant {
        uint256 epochId = currentEpochId;
        Epoch storage ep = _epochs[epochId];

        bool missedRef = (ep.status == Status.Open || ep.status == Status.SaleClosed) &&
            block.timestamp > ep.refEnd;
        bool missedSettle = ep.status == Status.Referenced && block.timestamp > ep.settleDeadline;

        if (!missedRef && !missedSettle) revert CannotVoidYet();

        uint256 toRelease = ep.reserved;
        ep.reserved = 0;
        ep.status = Status.Voided;

        if (toRelease > 0) {
            vault.release(toRelease);
        }

        emit EpochVoided(epochId, ep.epochType, toRelease);
    }

    // -------------------------------------------------------------------------
    // Policy holder claims & refunds (never blocked by salesPaused or depeg)
    // -------------------------------------------------------------------------

    /// @notice Claims the USDG payout for a settled policy. Callable only by the current NFT owner.
    function claim(uint256 policyId) external nonReentrant returns (uint256 payout) {
        Policy storage pol = _policies[policyId];
        if (pol.epochId == 0) revert PolicyDoesNotExist();
        if (ownerOf(policyId) != msg.sender) revert NotPolicyOwner();
        if (pol.claimed) revert AlreadyClaimed();

        Epoch storage ep = _epochs[pol.epochId];
        if (ep.status != Status.Settled) revert InvalidEpochStatus();

        pol.claimed = true;

        uint256 ratioWad = epochTierPayoutRatioWad[pol.epochId][pol.tier];
        payout = GapMath.computePayout(pol.notional, ratioWad);

        // Only winning tiers retained their reserve in the vault at settle()
        if (ratioWad > 0) {
            uint256 notional = pol.notional;
            ep.reserved -= notional;

            if (payout > 0) {
                vault.payOut(msg.sender, payout);
            }
            uint256 remainder = notional - payout;
            if (remainder > 0) {
                vault.release(remainder);
            }
        }

        emit Claimed(policyId, msg.sender, payout);
    }

    /// @notice Refunds 100% of the buyer's USDG premium for a voided epoch. Callable only by the current NFT owner.
    function refund(uint256 policyId) external nonReentrant returns (uint256 refundAmount) {
        Policy storage pol = _policies[policyId];
        if (pol.epochId == 0) revert PolicyDoesNotExist();
        if (ownerOf(policyId) != msg.sender) revert NotPolicyOwner();
        if (pol.claimed) revert AlreadyClaimed();

        Epoch storage ep = _epochs[pol.epochId];
        if (ep.status != Status.Voided) revert InvalidEpochStatus();

        pol.claimed = true;
        refundAmount = pol.premium;

        if (refundAmount > 0) {
            usdg.safeTransfer(msg.sender, refundAmount);
        }

        emit Refunded(policyId, msg.sender, refundAmount);
    }

    // -------------------------------------------------------------------------
    // Governance parameter updates (apply only to future epochs)
    // -------------------------------------------------------------------------

    /// @notice Updates default market parameters for future epochs. Active epochs keep their snapshotted params.
    function setDefaultParams(
        uint16[] calldata deductiblesBps,
        uint16[] calldata tierLoadsBps,
        uint16 capBps,
        uint16 baseRateBps,
        uint16 utilSlopeBps,
        uint16 maxRateBps,
        uint16 feeBps,
        uint256 _minNotional,
        uint256 _maxNotionalPerEpoch
    ) external onlyGovernance {
        _validateTierAndRateParams(deductiblesBps, tierLoadsBps, capBps, baseRateBps, maxRateBps);
        if (feeBps > MAX_FEE_BPS) revert InvalidParams();
        if (_minNotional == 0 || _maxNotionalPerEpoch < _minNotional) revert InvalidParams();

        _defaultDeductiblesBps = deductiblesBps;
        _defaultTierLoadsBps = tierLoadsBps;
        defaultCapBps = capBps;
        defaultBaseRateBps = baseRateBps;
        defaultUtilSlopeBps = utilSlopeBps;
        defaultMaxRateBps = maxRateBps;
        defaultFeeBps = feeBps;
        minNotional = _minNotional;
        maxNotionalPerEpoch = _maxNotionalPerEpoch;

        emit DefaultParamsUpdated(capBps, baseRateBps, utilSlopeBps, maxRateBps, feeBps);
    }

    // -------------------------------------------------------------------------
    // Views
    // -------------------------------------------------------------------------

    /// @notice Returns the computed USDG payout for a policy (0 if not settled or gap <= deductible).
    function payoutOf(uint256 policyId) external view returns (uint256) {
        Policy storage pol = _policies[policyId];
        if (pol.epochId == 0) return 0;
        Epoch storage ep = _epochs[pol.epochId];
        if (ep.status != Status.Settled) return 0;
        uint256 ratioWad = epochTierPayoutRatioWad[pol.epochId][pol.tier];
        return GapMath.computePayout(pol.notional, ratioWad);
    }

    function currentEpoch() external view returns (Epoch memory) {
        return _epochs[currentEpochId];
    }

    function epochInfo(uint256 epochId) external view returns (Epoch memory) {
        return _epochs[epochId];
    }

    function policyInfo(uint256 policyId) external view returns (Policy memory) {
        return _policies[policyId];
    }

    function epochDeductibles(uint256 epochId) external view returns (uint16[] memory) {
        return _epochDeductiblesBps[epochId];
    }

    function epochTierLoads(uint256 epochId) external view returns (uint16[] memory) {
        return _epochTierLoadsBps[epochId];
    }

    function defaultDeductibles() external view returns (uint16[] memory) {
        return _defaultDeductiblesBps;
    }

    function defaultTierLoads() external view returns (uint16[] memory) {
        return _defaultTierLoadsBps;
    }

    /// @notice Current vault utilization in bps (0..10_000).
    function utilization() external view returns (uint256) {
        uint256 assets = vault.totalAssets();
        if (assets == 0) return 0;
        return Math.mulDiv(vault.totalReserved(), GapMath.BPS, assets, Math.Rounding.Floor);
    }

    // -------------------------------------------------------------------------
    // Internals
    // -------------------------------------------------------------------------

    function _openEpochInternal(
        EpochType epochType,
        uint64 saleEnd,
        uint64 refStart,
        uint64 refEnd,
        uint64 settleAfter,
        uint64 settleDeadline,
        uint16[] memory deductiblesBps,
        uint16[] memory tierLoadsBps,
        uint16 capBps,
        uint16 baseRateBps,
        uint16 utilSlopeBps,
        uint16 maxRateBps
    ) internal returns (uint256 epochId) {
        if (currentEpochId > 0) {
            Status prevStatus = _epochs[currentEpochId].status;
            if (prevStatus != Status.Settled && prevStatus != Status.Voided) {
                revert PreviousEpochActive();
            }
        }

        if (
            block.timestamp >= saleEnd ||
            saleEnd > refStart ||
            refStart >= refEnd ||
            refEnd > settleAfter ||
            settleAfter >= settleDeadline
        ) revert InvalidSchedule();

        _validateTierAndRateParams(deductiblesBps, tierLoadsBps, capBps, baseRateBps, maxRateBps);

        epochId = currentEpochId + 1;
        currentEpochId = epochId;

        Epoch storage ep = _epochs[epochId];
        ep.epochType = epochType;
        ep.status = Status.Open;
        ep.saleEnd = saleEnd;
        ep.refStart = refStart;
        ep.refEnd = refEnd;
        ep.settleAfter = settleAfter;
        ep.settleDeadline = settleDeadline;
        ep.capBps = capBps;
        ep.baseRateBps = baseRateBps;
        ep.utilSlopeBps = utilSlopeBps;
        ep.maxRateBps = maxRateBps;
        ep.feeBps = defaultFeeBps;

        uint256 len = deductiblesBps.length;
        for (uint256 i = 0; i < len; ++i) {
            _epochDeductiblesBps[epochId].push(deductiblesBps[i]);
            _epochTierLoadsBps[epochId].push(tierLoadsBps[i]);
        }

        emit EpochCreated(
            epochId,
            epochType,
            saleEnd,
            refStart,
            refEnd,
            settleAfter,
            settleDeadline,
            capBps,
            baseRateBps
        );
    }

    function _buyCover(
        uint256 notional,
        uint8 tier,
        uint256 maxPremium
    ) internal returns (uint256 policyId) {
        if (factory.salesPaused()) revert SalesPaused();
        if (!oracleAdapter.usdgHealthy()) revert UsdgUnhealthy();

        uint256 epochId = currentEpochId;
        Epoch storage ep = _epochs[epochId];
        if (ep.status != Status.Open) revert EpochNotOpen();
        if (block.timestamp >= ep.saleEnd) revert SaleWindowEnded();

        if (notional < minNotional || notional > type(uint128).max) revert NotionalOutOfBounds();
        if (ep.soldNotional + notional > maxNotionalPerEpoch) revert EpochCapExceeded();

        uint256 premium = quotePremium(notional, tier);
        if (premium > maxPremium) revert PremiumExceedsMax(premium, maxPremium);
        if (premium > type(uint128).max) revert NotionalOutOfBounds();

        // Update state before external calls (CEI)
        policyId = nextPolicyId++;
        ep.soldNotional += notional;
        ep.reserved += notional;
        ep.premiums += premium;
        epochTierNotional[epochId][tier] += notional;

        _policies[policyId] = Policy({
            epochId: epochId,
            notional: uint128(notional),
            premium: uint128(premium),
            tier: tier,
            claimed: false
        });

        // Pull escrowed premium and lock vault reserve
        if (premium > 0) {
            usdg.safeTransferFrom(msg.sender, address(this), premium);
        }
        vault.reserve(notional);

        _safeMint(msg.sender, policyId);

        emit CoverBought(epochId, policyId, ep.epochType, msg.sender, notional, premium, tier);
    }

    function _validateTierAndRateParams(
        uint16[] memory deductiblesBps,
        uint16[] memory tierLoadsBps,
        uint16 capBps,
        uint16 baseRateBps,
        uint16 maxRateBps
    ) internal pure {
        uint256 len = deductiblesBps.length;
        if (len == 0 || len > MAX_TIERS || len != tierLoadsBps.length) revert InvalidParams();
        if (capBps == 0 || capBps > GapMath.BPS) revert InvalidParams();
        if (maxRateBps == 0 || maxRateBps > GapMath.BPS || baseRateBps > maxRateBps) revert InvalidParams();

        for (uint256 i = 0; i < len; ++i) {
            if (deductiblesBps[i] >= capBps) revert InvalidParams();
            if (i > 0 && deductiblesBps[i] <= deductiblesBps[i - 1]) revert InvalidParams();
        }
    }
}
