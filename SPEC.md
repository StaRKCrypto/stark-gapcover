# StaRK GapCover: build spec for the Arbitrum Open House São Paulo Online Buildathon

Prepared Mon Dec 28, 2026, ~17:50 IST, before deployment. Since then the contracts have been deployed and verified on Robinhood Chain Testnet (46630); see README.md and contracts/deployments/.
Every on-chain value marked **VERIFIED** was read live from the chain's own RPC or from the issuer's or chain's official docs today. Anything marked **UNVERIFIED** must be checked before a deploy.

---

## 0. Executive summary

| | |
|---|---|
| **Product** | **StaRK GapCover** |
| **One line** | Weekend, holiday, and earnings-night gap insurance for Robinhood Stock Tokens. Holders pay a USDG premium to get paid in USDG if their stock opens sharply lower after a weekend, holiday, or earnings announcement. USDG depositors underwrite the cover and earn the premiums. |
| **Chain** | Robinhood Chain (mainnet 4663, testnet 46630). This is an Arbitrum Orbit chain, so it qualifies. |
| **USDG role** | USDG is the only cash asset in the system. Premiums, underwriter collateral, reserves, payouts, refunds and protocol fees are all USDG. |
| **Why it wins** | It only makes sense on a chain built around tokenized stocks. It uses the documented 24/5 oracle gap as the product itself. USDG is used at every step, not bolted on. It fits StaRK's quant and risk background. The contracts are small enough to test hard. |
| **Domain** | `gapcover.stark-bot.com` (standalone Cloudflare Pages app, same pattern as the other `*.stark-bot.com` apps) |
| **Phase 1 (this week)** | Contracts, Foundry unit, fuzz, invariant and mainnet-fork tests, then a testnet deploy once approved |

---

## 1. Buildathon facts (from the live HackQuest page and the Arbitrum Foundation blog)

Source: https://arbitrum-saopaulo.hackquest.io/buildathons/Arbitrum-Open-House-Sao-Paulo-Online-Buildathon and https://blog.arbitrum.foundation/arbitrum-open-house-brings-335k-in-founder-support-to-sao-paulo-with-robinhood-chain/

- **Prize pool: 100,000 USDG.**
  - Overall / Open category: 55,000 (30k / 15k / 10k).
  - Promising Products: 15,000 (7k / 5k / 3k). The blog describes it as "early-stage products across ... new financial primitives".
  - Milestone grants: 30,000, discretionary and tied to development milestones.
- **Reserved slots:** "At minimum, 1 of 3 prizes is reserved for a project building on Robinhood Chain. At minimum, 1 of 3 prizes is reserved for a project building on Arbitrum." This applies to both competitive tracks.
- **Eligibility:** "Your project must be deployed on an Arbitrum chain ... Arbitrum Sepolia, Arbitrum One, Robinhood Chain, or others." A testnet deployment qualifies. A mainnet deployment is stronger evidence.
- **Judging:** smart contract quality, product-market fit, innovation and creativity, real problem solving. "Extra consideration is given to projects integrating Paxos' USDG stablecoin."
- **Schedule as printed on the page (no timezone shown):**
  - Registration: Nov 1, 2026 22:01 to Feb 28, 2027 21:59
  - Submission: Feb 7, 2027 22:01 to Feb 28, 2027 21:59
  - Rewards: Mar 8, 2027 12:00
  - The earlier summary said Feb 8 08:31 to Mar 1 08:29 in an unstated zone. Plan to submit well before Feb 28, 2027 21:59 in whatever zone the page uses, and treat Feb 27 as the internal deadline.
- **Founder House:** the top three teams are invited to a 3-day in-person Founder House in São Paulo.
- **Builder resources linked from the page:** Robinhood Chain docs, the Robinhood Chain faucet (https://faucet.testnet.chain.robinhood.com/), Arbitrum docs, Stylus.
- **Signal from past winners:** in the Singapore edition, the Promising Products podium went to early financial primitives (tokenized-credit exit infra, a self-rebalancing Uniswap v3 vault agent on Arbitrum and Robinhood Chain, market-neutral RWA perp vaults). Novel, finance-native primitives score well.

---

## 2. Robinhood Chain: verified network specs

| Item | Mainnet | Testnet | Status |
|---|---|---|---|
| Network name | Robinhood Chain | Robinhood Chain Testnet | Official docs |
| Chain ID | **4663** (`0x1237`) | **46630** (`0xb626`) | **VERIFIED** via `eth_chainId` on both RPCs |
| Public RPC | `https://rpc.mainnet.chain.robinhood.com` | `https://rpc.testnet.chain.robinhood.com` | **VERIFIED** (live). Block height at check: 148,335,995 mainnet, 169,855,978 testnet |
| Other RPCs used on the box | `https://robinhood-chain-rpc.publicnode.com`, `https://robinhood.drpc.org`, `https://rpc.ordofi.com`, Alchemy (recommended by Robinhood) | | From `/workspace/rh-fcfs-sniper/src/config.js` |
| Sequencer | send `https://sequencer.mainnet.chain.robinhood.com`, feed `wss://feed.mainnet.chain.robinhood.com`, Fast Feed `wss://fast-feed.mainnet.chain.robinhood.com` | | Box config and docs |
| Explorer | `https://robinhoodchain.blockscout.com` (HTTP 200) | `https://explorer.testnet.chain.robinhood.com` (HTTP 200) | Official docs. Note: `explorer.mainnet.chain.robinhood.com`, which the sniper config uses, did not respond |
| Faucet | n/a | `https://faucet.testnet.chain.robinhood.com/` (testnet ETH and faucet Stock Tokens TSLA, AMZN, NFLX) | Official. Returned HTTP 429 to a plain curl, probably rate limiting or a bot check, so use it in a browser |
| Gas token | ETH | ETH | Official |
| Stack | Arbitrum Orbit / Dedicated Blockchain, EVM, FCFS sequencing (Priority Gas Auctions became opt-in on Dec 17, 2026), ERC-4337 support | | Official docs |
| Bridge | Canonical Arbitrum bridge (L1 to L2 about 10 min, L2 to L1 about 7 days), plus LayerZero OFT/Stargate, CCIP, Relay, Across, LI.FI | | https://docs.robinhood.com/chain/bridging |
| Canonical bridge (L1, Ethereum) | Bridge `0xDf8755334ce7A73cCF6b581C02eA649AE3E864b3`, Delayed Inbox `0x1A07cc4BD17E0118BdB54D70990D2158AbAD7a2D` | Bridge `0x96295BDad104eaD97cC08797b3dC68efF59CcF30` | Official protocol-contracts page |
| WETH (L2) | `0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73` | `0x7943e237c7F95DA44E0301572D358911207852Fa` | Official |
| Permit2 | `0x000000000022D473030F116dDEE9F6B43aC78BA3` | same | Official |
| L2 Multicall | `0x2cAC2D899eCC914d704FeaAE33ac1bF36277DaD1` | `0xa432504b6F04Cafe775b09D8AA92e8dbe41Ec7a8` | Official |
| Dev docs | https://docs.robinhood.com/chain/ (Stock Tokens, Building with Stock Tokens, Oracles & Price Feeds, Token Contracts, Protocol Contracts, Bridging) | | |

Note: `/workspace/lighter-rh.env` has `CHAIN_ID=466324`. That is Lighter's own Robinhood instance, **not** Robinhood Chain. Don't reuse it.

### 2.1 Stock Tokens (the underlying)
- ERC-20 with 18 decimals, issued by Robinhood Assets (Jersey) Ltd. They are tokenized debt securities that give economic exposure only. **They are not offered to US persons.** The app needs a geo and eligibility notice (see section 7).
- **ERC-8056 scaled UI multiplier** (`uiMultiplier()`, 1e18 = 1.0) handles dividends and splits. The Chainlink feed already returns the multiplier-adjusted total-return price per token, so contracts must **not** apply the multiplier again.
- `oraclePaused()` exists on mainnet tokens. **VERIFIED** false on NVDA and SPY today. On the testnet faucet tokens it **reverts**, so the adapter must treat a revert as "unknown" and fall back to staleness checks.
- Registry: `GET https://api.robinhood.com/rhj/assets` returned **216 active Stock Tokens** today.
- Tokenization (mint and burn) window: Mon 02:00 to Sat 02:00 CET/CEST. Secondary trading runs 24/7.

Mainnet Stock Tokens (**VERIFIED** against the live registry API):

| Symbol | Token | Multiplier today |
|---|---|---|
| SPY | `0x117cc2133c37B721F49dE2A7a74833232B3B4C0C` | 1.003985 |
| QQQ | `0xD5f3879160bc7c32ebb4dC785F8a4F505888de68` | 1.001904 |
| NVDA | `0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC` | 1.001882 |
| TSLA | `0x322F0929c4625eD5bAd873c95208D54E1c003b2d` | 1.000000 |
| AAPL | `0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9` | 1.001091 |
| MSFT | `0xe93237C50D904957Cf27E7B1133b510C669c2e74` | 1.001737 |
| AMZN | `0x12f190a9F9d7D37a250758b26824B97CE941bF54` | 1.000000 |
| GOOGL | `0x2e0847E8910a9732eB3fb1bb4b70a580ADAD4FE3` | 1.000728 |
| META | `0xc0D6457C16Cc70d6790Dd43521C899C87ce02f35` | 1.001069 |
| COIN | `0x6330D8C3178a418788dF01a47479c0ce7CCF450b` | 1.000000 |
| MSTR | `0xec262a75e413fAfD0dF80480274532C79D42da09` | 1.000000 |
| GLD | `0xC9a981FEE1F9DEc688bb123ccDeCc63D0deBFC4e` | 1.000000 |

Testnet faucet Stock Tokens (**VERIFIED** on-chain: symbol, 18 decimals, `uiMultiplier()` = 1e18):

| Symbol | Token | Notes |
|---|---|---|
| TSLA | `0xC9f9c86933092BbbfFF3CCb4b105A4A94bf3Bd4E` | name "TESla" |
| AMZN | `0x5884aD2f920c162CFBbACc88C9C51AA75eC09E02` | name "Amazon" |
| NFLX | `0x3b8262A63d25f0477c4DDE23F83cfe22Cb768C93` | name "Netflix" |

The testnet explorer also lists many third-party "Mock ... Stock Token" contracts, for example mTSLA `0x761AbC9e6Fd8464337BB6A21D56f83b4Ad66cEBA`. Don't use those.

### 2.2 Oracles
- Chainlink Data Feeds, `AggregatorV3Interface`, 8 decimals. Stock feeds are **24/5** and hold the last price while the market is closed. Chainlink also publishes **24/7 smoothed** feeds for a few names (TSLA, NVDA, GOOGL, SNDK), built for lending.
- Chainlink says feeds exist on **Robinhood mainnet only**. The mainnet feed addresses have no code on testnet (**VERIFIED**). Testnet therefore uses our own `MockAggregatorV3`, clearly labelled as a demo oracle in the UI.
- Heartbeat listed for these feeds: 86400 s. Because of weekends and holidays, the staleness logic must be session-aware (section 5.4).
- No L2 sequencer uptime feed for Robinhood Chain was found in Chainlink's directory listing (63 feeds). Treat it as **absent** and keep the sequencer feed address configurable as `address(0)`. **UNVERIFIED** beyond that listing.
- Live reads today at 12:16 UTC (17:46 IST), Monday, before the US open:

| Feed | Proxy | Price | Last update (UTC) |
|---|---|---|---|
| Robinhood SPY / USD | `0x319724394D3A0e3669269846abE664Cd621f9f6A` | 741.695 | Dec 28 01:00 |
| Robinhood QQQ / USD | `0x80901d846d5D7B030F26B480776EE3b29374C2ae` | 675.391 | Dec 28 07:13 |
| Robinhood NVDA / USD | `0x379EC4f7C378F34a1B47E4F3cbeBCbAC3E8E9F15` | 138.433 | Dec 28 08:42 |
| Robinhood NVDA (24/7) | `0x321A36e441DfBadA01Aa6f9884F14a344E133D1F` | 138.339 | Dec 28 08:42 |
| USDG / USD | `0x61B7e5650328764B076A108EFF5fa7282a1B9aD2` | 0.999997 | Dec 27 16:07 |
| Robinhood TSLA / USD | `0x4A1166a659A55625345e9515b32adECea5547C38` | | |
| Robinhood AAPL / USD | `0x6B22A786bAa607d76728168703a39Ea9C99f2cD0` | | |
| ETH / USD | `0x78F3556b67E17Df817D51Ef5a990cDaF09E8d3A9` | | |

Source for the feed list: `https://reference-data-directory.vercel.app/feeds-robinhood-mainnet.json`, the Chainlink reference directory.

### 2.3 What exists on Robinhood Chain, and what is missing
Live ecosystem, from Robinhood's partner table and Envio's Sep 25, 2026 ecosystem survey:
- **Trading:** Uniswap v2/v3/v4 and UniswapX, 0x, 1inch, Rialto (PropAMM), Ekubo, PancakeSwap, Native RFQ.
- **Perps:** Lighter (Robinhood instance), Arcus, Meridian.
- **Lending and USDG yield:** Morpho, Steakhouse steakUSDG (about 499M USDG, roughly 72% of USDG on the chain at the time), Spark spUSDG, Maple syrupUSDG, Mellow rUSDG, Lista USDG vaults.
- **Launchpads and NFTs:** Pons, Doppler, Pools, Bankr, Virtuals, OpenSea.
- **Bridges:** Relay, LI.FI, Across, LayerZero, CCIP.
- **Stock-token yield and structured products already appearing:** Perch (Morpho looping, "hold stocks, earn stocks"), HoodVault (pre-launch automated vaults), Stax (index baskets), HoodOptions, xStockFi and Panoptic (options and covered calls), Novation (options with a Stylus margin kernel), GapGuard (a Uniswap v4 hook that prices closed-market hours).

**Gaps:**
1. **No simple, cash-settled hedge for the weekend and holiday closure.** Stock Token holders carry gap risk from Friday's close to the reopen. Lenders handle it with conservative LTVs. Options venues exist, but they need strikes, expiries and LP pricing, and they settle in the option's own mechanics.
2. **Idle USDG mostly earns lending yield.** There is no mainstream way for USDG holders to earn option-like premium by underwriting a clearly defined, capped equity risk.
3. **Oracle-aware settlement around corporate actions and closures** is rarely handled explicitly in consumer products.

GapCover targets gaps 1 and 2 directly, and handles gap 3 in its settlement rules.

---

## 3. Paxos USDG

| Network | USDG token | Status |
|---|---|---|
| Robinhood Chain mainnet (4663) | `0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168` | **VERIFIED**: Paxos docs and Robinhood token contracts page. On-chain `symbol()` = USDG, `name()` = Global Dollar, `decimals()` = 6, `totalSupply()` about **550.31M** |
| Robinhood Chain testnet (46630) | `0x7E955252E15c84f5768B83c41a71F9eba181802F` | **VERIFIED**: Paxos testnet docs. On-chain USDG / Global Dollar, 6 decimals, supply about 67.64M. The mainnet USDG address has **no code** on testnet |
| Arbitrum One (42161) | `0x004B506865409877C9fA29bfb1ebA929984B9bbC` | **VERIFIED**: Paxos docs. On-chain USDG, 6 decimals, supply about 73.09M |
| Arbitrum Sepolia (421614) | `0xFFC95faa3d63Cde504a05B567C600B78C0b41892` | **VERIFIED**: Paxos testnet docs. On-chain USDG, 6 decimals, supply about 0.98M |

Other Paxos addresses:
- Supply control: Robinhood `0xdf5FfF9cb88B3cAb50572FAE73E2EB08599D25D4`, Arbitrum `0x359a1Ee087abD3042151b93eC8EA462D6B27bcb6`.
- LayerZero OFT: Robinhood `0x0d54755f5106BfdB43f7a35f5D49a23F940628d1`, Arbitrum `0xC3274Ec3f772D8534575EaAd5231cf250a48b6b6`.

**Warning:** the Robinhood testnet explorer lists dozens of look-alike "USDG", "Mock USDG" and "USD Gold" tokens. Use only `0x7E955252E15c84f5768B83c41a71F9eba181802F` on testnet.

**How USDG behaves:**
- A standard, non-rebasing ERC-20 with 6 decimals, issued by Paxos and backed 1:1.
- The proxy implementation on Robinhood mainnet is `0x68184c449e1a8f34fa18d289737129fd27b66f8f`.
- `DOMAIN_SEPARATOR()` and `nonces(address)` both respond, which fits EIP-2612. The Paxos contract README lists EIP-2612 permit. Confirm `permit()` end to end on testnet before relying on it.
- Paxos tokens typically let the issuer pause or freeze addresses. Use `SafeERC20` and don't assume a transfer always succeeds.
- Cross-chain movement uses LayerZero OFT.
- USDG itself pays holders no yield. Yield comes from apps built on top of it, which is exactly the underwriter side of GapCover.

**How GapCover integrates USDG natively:**
- Underwriters deposit USDG into an ERC-4626 vault (`gcvUSDG`).
- Buyers pay premiums in USDG, with optional `permit` for one-signature purchase.
- The vault locks USDG reserves equal to each policy's maximum payout.
- Payouts, refunds and fee sweeps are all in USDG.
- The USDG/USD Chainlink feed (`0x61B7e5650328764B076A108EFF5fa7282a1B9aD2`) acts as a depeg guard. New cover sales pause if USDG is below $0.98 or above $1.02. Settlement and claims are never blocked by it.
- Later, idle vault USDG can be routed to steakUSDG or spUSDG on Morpho for base yield. This is out of scope for v1.

---

## 4. The winning product: StaRK GapCover

### 4.1 Pitch
"Your stock tokens trade all weekend, but the real price only catches up when the market reopens. GapCover pays you in USDG if your stock opens sharply lower after the weekend or a holiday."

### 4.2 Target users
1. **Stock Token holders and leveraged Morpho borrowers** who hold NVDA, TSLA, SPY, QQQ and similar through weekends and want a capped, cash-settled hedge without managing options.
2. **USDG holders** (including steakUSDG-style yield seekers) who want premium income for taking a defined, fully collateralized weekend risk.

### 4.3 How it works (v1: Weekend/Holiday & Earnings-Night downside gap cover)

GapCover supports two first-class epoch types on the same shared `GapCoverVault` and per-stock `GapCoverMarket`:
- **`EpochType.WEEKEND`** (Weekend / Holiday Gap Cover): tighter deductible/cap tiers (e.g., 1%/2%/3% deductible, 8% cap) and lower base rates for Friday-close to Monday-open (or holiday) closures.
- **`EpochType.EARNINGS`** (Earnings-Night Gap Cover): per-epoch overrides via `openCustomEpoch()` supporting wider tiers (e.g., 3%/5%/7% deductible, 15%–20% cap) and higher base rates for high-volatility earnings nights (NVDA, TSLA, AAPL, etc.), while sharing the same `GapCoverVault` utilization pool.
1. **Underwrite.** USDG depositors deposit into `GapCoverVault` and receive `gcvUSDG` shares.
2. **Buy.** During the sale window, which runs from after the previous settlement until `saleEnd` (Friday 20:30 UTC in winter, about 30 minutes before the close), a buyer picks a market (for example NVDA), a **deductible** tier (for example 2%) and a **notional** in USDG. They pay a premium in USDG.
3. **Fix the reference.** After the close, anyone can call `fixReference()`. The contract stores the Chainlink price and round as `P_ref`, the official closing mark.
4. **Settle.** After the reopen, once Chainlink has published a fresh round (`updatedAt > referenceUpdatedAt`), anyone can call `settle()`. The contract stores `P_set`.
   - Gap = max(0, (P_ref − P_set) / P_ref).
   - Payout per policy = notional × clamp(gap − deductible, 0, cap − deductible) / (cap − deductible).
   - Example: NVDA closes at $138.43. It reopens at $131.51, a 5.0% gap. With a 2% deductible and an 8% cap, the payout is 3/6 = 50% of notional. On 1,000 USDG of notional, the buyer receives 500 USDG.
5. **Claim.** Buyers claim USDG. Unclaimed payouts stay reserved, so the vault can never become insolvent.
6. **Epoch roll.** Premiums, minus the protocol fee, go to underwriters. Released reserves become available again. The next epoch opens.

Optional v1.1: **upside gap cover**, the same structure mirrored, for short sellers and hedged LPs.

### 4.4 Pricing (transparent, on-chain, no admin quotes)
- `premiumRate = baseRate + utilSlope × utilization + tierLoad[deductibleTier]`, capped by `maxRate`.
- `utilization = reservedAfterSale / totalAssets`.
- Parameters are set per market by governance, behind a timelock.
- The frontend shows the rate, the historical weekend-gap distribution for that ticker (computed from real Chainlink round history or Robinhood REST prices), and the break-even gap. That historical view is where StaRK's quant tooling adds value.

### 4.5 Why this wins the Robinhood Chain reserved slot and the USDG bonus
- **Robinhood-native:** the product exists only because Stock Tokens have 24/5 Chainlink feeds and trade 24/7. It uses `oraclePaused()`, the ERC-8056 multiplier semantics and session-aware staleness correctly, which shows real contract quality on this chain.
- **USDG at every step:** premiums, collateral, reserves, payouts, refunds and fees. It also adds a new sink and yield source for the roughly 550M USDG on Robinhood Chain.
- **Real problem:** weekend and holiday gap risk is documented by Chainlink itself as the reason lending protocols use conservative collateral parameters.
- **Innovation:** a parametric, fully collateralized gap cover with on-chain utilization pricing. It is simpler than options and needs no order book or LP quotes.
- **PMF and traction:** testnet users can be onboarded before submission. The product also has a clear path to mainnet with real Stock Token holders.
- **StaRK authenticity:** it reuses the Chainlink and Pyth oracle adapter patterns from Paper10k (`/workspace/p10k-sec/contracts/src/ChainlinkPythOracle.sol`), the risk-calculator presentation from tools.stark-bot.com, and the existing Robinhood Chain RPC setup.

### 4.6 Honest risks and how the spec handles them
- **Reference price timing.** `fixReference` must land after the closing mark is published and before the reopen. The contract enforces a time window [`refStart`, `refEnd`] and requires the feed to be fresh relative to the close. If nobody fixes the reference in time, the epoch is voided and premiums are refunded.
- **Corporate actions.** If `oraclePaused()` is true, or a multiplier change is pending, at reference or settlement time, settlement is delayed. If it is still unresolved after `maxSettleDelay`, the epoch is voided and refunded. Because the feed is multiplier-adjusted, ordinary dividends don't create false gaps.
- **Manipulation.** Settlement uses Chainlink, not DEX prices, so thin weekend AMM prices can't move payouts.
- **Underwriter tail risk.** Payouts are capped at (cap − deductible), and reserves are locked per policy, so losses are bounded and known in advance.
- **Securities framing.** GapCover is cash-settled in USDG and never takes custody of Stock Tokens. Stock Tokens are restricted for US persons, so the UI carries an eligibility notice and a "not affiliated with Robinhood or Paxos" disclaimer. This is not legal advice.

---

## 5. Smart contract architecture (Solidity 0.8.26+, Foundry, OpenZeppelin 5.x)

Repo layout: `/workspace/buildathon-robinhood/contracts/`

```
src/
  GapCoverVault.sol        ERC-4626 USDG vault for underwriters, with reserve accounting
  GapCoverMarket.sol       one per Stock Token: epochs, policies, reference, settlement, claims
  GapCoverFactory.sol      deploys markets, holds the registry, fees and guardian
  oracle/StockOracleAdapter.sol   Chainlink read + session-aware staleness + oraclePaused + USDG depeg guard
  oracle/IStockToken.sol   uiMultiplier(), oraclePaused() (try/catch tolerant)
  libraries/GapMath.sol    gap and payout math, 6/8/18 decimal scaling
  testnet/MockAggregatorV3.sol    testnet and local demo feed (owner can set rounds and timestamps)
  interfaces/...
script/
  DeployTestnet.s.sol  DeployMainnet.s.sol (mainnet only after explicit approval)
test/
  *.t.sol  invariant/  fork/RobinhoodFork.t.sol
```

### 5.1 GapCoverVault (ERC-4626, asset = USDG)
State: `totalReserved`, `markets` allowlist (only markets can reserve or release), `withdrawalCooldown` (optional, 0 in v1).

- `deposit` / `mint` / `withdraw` / `redeem`: standard ERC-4626. `maxWithdraw` and `maxRedeem` are limited by `totalAssets() − totalReserved`. Use virtual shares and assets (decimals offset) against inflation attacks.
- `reserve(uint256 usdg)`: market only. Reverts if it exceeds free liquidity.
- `release(uint256 usdg)`: market only.
- `payOut(address to, uint256 usdg)`: market only. Decreases `totalReserved` and transfers USDG.
- `absorbPremium(uint256 usdg)`: accounting hook. Premiums arrive as USDG transfers, and the share price rises.
- `totalAssets()`: USDG balance, which already includes premiums and excludes paid claims.

### 5.2 GapCoverMarket (one per underlying)
Config: `stockToken`, `feed`, `vault`, `usdg`, `oracleAdapter`, tiers `deductibles[]` (for example 100, 200, 300 bps), `capBps` (for example 800), `baseRate`, `utilSlope`, `maxRate`, `minNotional`, `maxNotionalPerEpoch`, `feeBps` (protocol fee on premium, at most 10%).

Epoch struct:
```
struct Epoch {
  uint64 saleEnd; uint64 refStart; uint64 refEnd; uint64 settleAfter; uint64 settleDeadline;
  int256 refPrice; uint64 refUpdatedAt; uint80 refRound;
  int256 setPrice; uint64 setUpdatedAt;
  uint256 soldNotional; uint256 reserved; uint256 premiums;
  Status status; // Open, SaleClosed, Referenced, Settled, Voided
}
struct Policy { uint256 epoch; uint128 notional; uint128 premium; uint16 tier; address owner; bool claimed; }
```

Key functions:
- `openEpoch(saleEnd, refStart, refEnd, settleAfter, settleDeadline)`: keeper or governance. Windows are validated for ordering, and each epoch is tied to a scheduled close and reopen, including holidays.
- `quotePremium(uint256 notional, uint8 tier) view returns (uint256)`
- `buyCover(uint256 notional, uint8 tier, uint256 maxPremium) returns (uint256 policyId)`, plus `buyCoverWithPermit(..., deadline, v, r, s)`
  - Checks: epoch Open, `block.timestamp < saleEnd`, tier valid, notional within bounds, premium ≤ maxPremium.
  - Pulls the premium in USDG and sends the fee share to the treasury.
  - Computes `maxPayout = notional`, because the payout formula tops out at 100% of notional when the gap reaches the cap, then calls `vault.reserve(maxPayout)`.
  - Mints an ERC-721 policy NFT (transferable, so claims follow the holder).
- `closeSale()`: anyone, after `saleEnd`.
- `fixReference()`: anyone, within [`refStart`, `refEnd`]. Reads the adapter. Requires a valid price and no oracle pause. Stores `P_ref`, `refUpdatedAt` and `refRound`.
- `settle()`: anyone, after `settleAfter`. Requires a fresh round with `updatedAt > refUpdatedAt` and `updatedAt >= settleAfter − tolerance`, a valid price and no pause. Computes the gap and the payout ratio per tier, stores them, and releases reserves that weren't needed: `reserved − sum(max possible payouts still owed)`. A simpler v1 keeps each policy's max reserved until it is claimed or expires, which is safer and easier to prove.
- `claim(uint256 policyId)`: pays the computed payout in USDG through `vault.payOut` and frees that policy's remaining reserve.
- `voidEpoch()`: anyone, if the reference or settlement missed its deadline, or a pause lasted past `maxSettleDelay`. Buyers then call `refund(policyId)` to get their premium back, including the fee portion, which the treasury returns or which is covered by a fee reserve. Reserves are released.
- Views: `payoutOf(policyId)`, `currentEpoch()`, `epochInfo(id)`, `utilization()`.

Events: `EpochOpened`, `CoverBought`, `ReferenceFixed`, `EpochSettled`, `Claimed`, `EpochVoided`, `Refunded`.

### 5.3 GapCoverFactory
- `createMarket(stockToken, feed, params)`: governance only, behind a 48h timelock on mainnet.
- Holds the guardian (can pause sales only, never claims or refunds), the treasury and the fee settings.
- Keeps the market registry for the frontend.

### 5.4 StockOracleAdapter
- `read(feed, stockToken)` returns `(price, updatedAt, roundId, paused)`:
  - Requires `answer > 0` and `updatedAt != 0`.
  - **Session-aware staleness:** during the US trading week, max age is about 25 h (heartbeat 86400 plus buffer). Across a weekend or holiday closure, a held last price is expected, so the check is "updated after the scheduled close minus a tolerance" rather than a flat age. The epoch schedule supplies the close and reopen timestamps, so no on-chain calendar is needed.
  - `oraclePaused()` is called through try/catch. A revert means unknown and is not treated as paused. `true` blocks reference and settlement.
  - Optional sequencer uptime check if a feed is ever published. Default `address(0)`.
- `usdgHealthy()`: reads USDG/USD and returns false outside [$0.98, $1.02]. This gates `buyCover` only.
- Pyth is optional. Pyth is deployed on Robinhood Chain, but equity coverage there is **UNVERIFIED**. v1 uses Chainlink only, as Robinhood's docs recommend. A Pyth cross-check can be added later, following the Paper10k dual-source pattern.

### 5.5 Security and test plan (Foundry)
- **Unit tests:** every state transition, each revert path, fee math, tier math, decimal scaling (USDG 6, feed 8, notional 6), permit purchase, pause behaviour, void and refund.
- **Fuzz tests:**
  - Payout is monotonic in gap size and always ≤ maxPayout.
  - Payout is 0 when gap ≤ deductible, and equals maxPayout when gap ≥ cap.
  - Rounding always favours the vault.
  - Premium never exceeds `maxRate × notional`.
- **Invariant tests (handler-based):**
  - Solvency: `usdg.balanceOf(vault) ≥ totalReserved`.
  - `totalReserved == Σ outstanding policy reserves`.
  - Sum of claims and refunds ≤ premiums + deposits − withdrawals, in accounting terms.
  - ERC-4626 share price never decreases except through paid claims.
  - No user can claim twice.
- **Mainnet-fork tests** (`forge test --fork-url https://rpc.mainnet.chain.robinhood.com`):
  - Real USDG transfers, real NVDA, SPY and TSLA tokens and feeds.
  - `oraclePaused()` reads.
  - Replay a real weekend: read historical rounds with `getRoundData` to compute actual Friday-to-Monday gaps, and check settlement math against them.
- **Static analysis:** Slither, plus Aderyn (already on the box as `/workspace/aderyn.txz`). Optional Medusa or Echidna property runs (tarballs are on the box).
- **Checklist:** reentrancy guard on all token flows, CEI, `SafeERC20`, no unbounded loops (claims are per policy), governance via `Ownable2Step` plus timelock, sales-only pause, events on every state change, NatSpec.

---

## 6. Testnet and mainnet deployment plan (not executed)

| Item | Testnet 46630 | Mainnet 4663 |
|---|---|---|
| USDG | `0x7E955252E15c84f5768B83c41a71F9eba181802F` (Paxos) | `0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168` |
| Stock tokens | TSLA `0xC9f9c86933092BbbfFF3CCb4b105A4A94bf3Bd4E`, AMZN `0x5884aD2f920c162CFBbACc88C9C51AA75eC09E02`, NFLX `0x3b8262A63d25f0477c4DDE23F83cfe22Cb768C93` | NVDA, SPY, TSLA, QQQ, AAPL (section 2.1) |
| Price feeds | `MockAggregatorV3` deployed by us and labelled "demo oracle" in the UI, because Chainlink isn't on testnet | Chainlink proxies (section 2.2) |
| Demo epochs | Short demo epochs (for example 2 h sale, then reference, then settle) so judges can see a full cycle, alongside a real weekly epoch | Real weekly and holiday epochs |
| Verification | Blockscout API `https://explorer.testnet.chain.robinhood.com/api/` | `https://robinhoodchain.blockscout.com/api/` |
| Gas | Faucet testnet ETH | Real ETH. **Needs explicit approval before any mainnet spend** |

Deployer key: generate a new dedicated key, store it in the vault, never print it.

---

## 7. Frontend and backend architecture

- **Domain:** `gapcover.stark-bot.com`. Cloudflare Pages plus Pages Functions, following `/workspace/standalone-apps/DEPLOY.md`.
- **Stack:** Next.js static export or Vite + React, wagmi 3 + viem 2, RainbowKit or ConnectKit. Robinhood Chain 4663 and testnet 46630 are defined explicitly.
- **Visual standard:** keyframe.art level. Reuse `/workspace/stark-design-system.md` and `stark-free-tools/site/keyframe-theme.css`: near-black base, Inter Tight headings, JetBrains Mono numbers, mint live accents. Add:
  - an animated "market clock" showing time to close, the weekend closure and the reopen;
  - a live gap chart per ticker;
  - glass panels and smooth motion.
  - No template look and no AI slop.
- **Pages:**
  1. **Cover:** market cards (NVDA, SPY, TSLA, QQQ, AAPL) with live Chainlink price, last close, epoch countdown, deductible tiers, live premium quote, buy with permit, and the user's policies.
  2. **Underwrite:** vault TVL, share price, utilization, reserved vs free, historical premium APR from real epochs, deposit and withdraw.
  3. **History:** every epoch with reference and settlement prices, gap, payouts and tx links to Blockscout.
  4. **Risk:** weekend-gap distribution per ticker from real historical data, break-even gap, payoff diagram.
  5. **Docs:** how settlement works, oracle rules, contract addresses, audit status.
- **Zero mock data:** every number comes from contract reads (multicall `0x2cAC2D899eCC914d704FeaAE33ac1bF36277DaD1`), Blockscout logs or the Robinhood REST API `https://api.robinhood.com/rhj/`. On testnet the demo oracle is labelled as such.
- **Backend (Pages Functions):**
  - `/api/epochs`: indexed epoch history, cached from Blockscout logs.
  - `/api/gap-stats`: historical weekend gaps.
  - `/api/keeper`: optional cron that calls `closeSale`, `fixReference` and `settle`. Anyone can call these, so the keeper is a convenience, not a trust point.
  - A small stats store in KV.
- **Keeper wallet:** a separate low-balance key. Testnet only until approved.
- **Compliance UI:** eligibility notice (Stock Tokens are not offered to US persons), "cash-settled in USDG, no custody of stock tokens", "not affiliated with Robinhood, Paxos or Arbitrum", unaudited warning.

---

## 8. StaRK assets to reuse
- Foundry is installed on the box (`forge`, `cast`, `anvil`).
- `/workspace/p10k-sec/contracts/`: Foundry setup with solc 0.8.26, OpenZeppelin, `ChainlinkPythOracle.sol` (dual-source oracle with staleness and confidence checks), `TestUSDC.sol`, and a fork-test pattern in `test/ForkL2.t.sol`.
- `/workspace/rh-fcfs-sniper/src/config.js` and `/workspace/taking-profits/scripts/buy-rh-token.mjs`: working Robinhood Chain RPC lists (chain 4663).
- `/workspace/audits/metric/oracle-contracts/contracts/oracles/multiplier/RobinhoodStockTokenParams.sol`: prior reference for Stock Token multiplier handling.
- `/workspace/stark-free-tools/site/`: live calculators and scanners plus the keyframe theme, for the risk-page presentation.
- `/workspace/standalone-apps/DEPLOY.md`: the `*.stark-bot.com` Cloudflare Pages deploy recipe.

---

## 9. Phases

### Phase 1: this week (Dec 28, 2026 to Jan 3, 2027). Contracts and tests
1. Scaffold `/workspace/buildathon-robinhood/contracts` with Foundry and OpenZeppelin 5.x.
2. Implement `GapMath`, `StockOracleAdapter`, `GapCoverVault`, `GapCoverMarket`, `GapCoverFactory` and `MockAggregatorV3`.
3. Write unit, fuzz and invariant tests, then mainnet-fork tests against real USDG, Stock Tokens and Chainlink feeds. Target at least 95% line coverage. Run Slither and Aderyn.
4. Replay real weekend gaps from Chainlink round history to calibrate tiers, caps and base rates.
5. Testnet deploy **only after approval**: factory, vault, markets for TSLA, AMZN and NFLX, mock feeds, and Blockscout verification. Record the addresses in `DEPLOYMENTS.md`.

### Phase 2: January 2027. Live web app and real testnet users
1. Build `gapcover.stark-bot.com` to the keyframe standard, reading only live data.
2. Run demo epochs plus real weekly epochs on testnet. Add a faucet guide for testnet USDG and Stock Tokens.
3. Onboard real testnet users from StaRK's channels, following the human-voice posting rules. Track unique wallets, policies, deposits and txs from Blockscout.
4. Add the keeper cron, the history indexer and the risk page.

### Phase 3: late January to Feb 27, 2027. Polish and submission
1. Fix issues from testnet usage. Consider a mainnet deployment only with explicit approval and a small gas budget.
2. Produce a 2–3 minute demo video, a README, an architecture diagram, the test and coverage report, and a short security notes document.
3. Submit on HackQuest once the submission window is open (opens Feb 7, 2027 22:01, page time). Internal deadline Feb 27, 2027.
4. Prepare milestone-grant material: traction metrics and the mainnet roadmap.

---

## 10. Verification checklist before any deploy
- [ ] Re-read USDG `symbol`/`decimals` on the target network, and confirm the address against docs.paxos.com.
- [x] Confirmed EIP-2612 `permit()` works end-to-end on Robinhood Chain Mainnet Paxos USDG (`0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168`) via live mainnet fork test (`buyCoverWithPermit`), and confirmed `DOMAIN_SEPARATOR()` + `nonces(address)` on Robinhood Testnet USDG (`0x7E955252E15c84f5768B83c41a71F9eba181802F`).
- [ ] Confirm the testnet faucet dispenses Paxos USDG `0x7E95…802F` or only ETH and Stock Tokens. If it doesn't dispense USDG, find the official testnet USDG source. **UNVERIFIED.**
- [ ] Confirm Stock Token addresses against `api.robinhood.com/rhj/assets` on deploy day.
- [ ] Confirm Chainlink feed proxies against the Chainlink reference directory on deploy day.
- [ ] Confirm the HackQuest submission timezone on the dashboard.
