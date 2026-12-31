# StaRK GapCover

Parametric downside gap cover for Robinhood Stock Tokens, priced and paid entirely in Paxos USDG.

**Live app:** [https://gapcover.stark-bot.com](https://gapcover.stark-bot.com) (also served at [https://stark-gapcover.pages.dev](https://stark-gapcover.pages.dev))

Built for the Arbitrum Open House São Paulo Online Buildathon, Robinhood Chain + Paxos USDG track.

<p align="center">
  <a href="https://gapcover.stark-bot.com"><img src="assets/app.png" alt="StaRK GapCover app on Robinhood Chain testnet" width="900"></a>
</p>

## Problem

Robinhood Stock Tokens trade 24/5, but the underlying stocks do not. A holder who is long over a weekend, a market holiday, or an earnings release cannot exit while the price moves, and the loss shows up as a gap at the next open. There is no on-chain instrument on Robinhood Chain that pays out on that specific event.

## Mechanism

GapCover sells cash-settled downside gap cover for a defined window.

- **Two epoch types.** `WEEKEND` covers weekend and holiday gaps (default tiers 1% / 2% / 3% deductible, 8% cap). `EARNINGS` covers earnings-night gaps with wider tiers (3% / 5% / 7% deductible, 15% cap) and higher base rates.
- **Buy.** A holder picks a notional and a deductible tier and pays a USDG premium. The policy is an ERC-721, so it can be transferred. `buyCoverWithPermit` takes an EIP-2612 signature, so purchase is one transaction with no prior approval.
- **Underwrite.** USDG depositors supply the ERC-4626 vault `GapCoverVault` and receive `gcvUSDG`. Each sale locks a reserve equal to the policy notional. LPs can withdraw only free liquidity, so reserved cover is always funded.
- **Price.** The premium rate is `base rate + utilization slope × vault utilization + tier load`, capped by `maxRateBps`. It is computed on-chain; there are no admin quotes.
- **Settle.** Anyone can call `fixReference` inside the reference window (the pre-gap close) and `settle` inside the settlement window (the post-gap open). Both read Chainlink `AggregatorV3` feeds through `StockOracleAdapter`, which checks round completeness, staleness, the stock token's `oraclePaused()` flag, an optional sequencer uptime feed, and a USDG/USD depeg band of $0.98 to $1.02.
- **Pay.** The payout ratio rises linearly from 0 at the deductible to 100% of notional at the cap. Tiers that owe nothing release their reserves at settlement. If the oracle cannot settle before the deadline, anyone can void the epoch and policy holders get a full premium refund, fee share included.
- **USDG everywhere.** Premiums, LP collateral, reserves, payouts, refunds and the protocol fee are all Paxos USDG. The protocol never takes custody of stock tokens.

Payout math for a 5% gap on the 2% deductible / 8% cap tier: (5% − 2%) / (8% − 2%) = 50% of notional. The live testnet run below produced exactly this.

## Architecture

```mermaid
flowchart LR
    LP[USDG depositor] -- deposit USDG --> V[GapCoverVault ERC-4626 gcvUSDG]
    V -- gcvUSDG --> LP
    B[Stock Token holder] -- "buyCover / buyCoverWithPermit" --> M[GapCoverMarket per ticker]
    M -- escrow premium --> M
    M -- reserve notional --> V
    F[GapCoverFactory] -- registers --> M
    F -- authorizes market --> V
    K[Keeper or anyone] -- "fixReference / settle" --> M
    O[StockOracleAdapter] --> M
    CL[Chainlink AggregatorV3 feeds] --> O
    ST[Stock Token oraclePaused] --> O
    M -- "net premium" --> V
    M -- protocol fee --> T[Treasury]
    M -- "settle payout" --> V
    V -- payout USDG --> B
```

| Contract | Role |
|---|---|
| `GapCoverVault` | ERC-4626 USDG vault (`gcvUSDG`) with reserve accounting and a 6-decimal virtual offset against inflation attacks |
| `GapCoverMarket` | One market per ticker: epochs, ERC-721 policies, permit purchase, reference, settlement, claims, refunds |
| `GapCoverFactory` | Registers markets, holds owner / guardian / keeper / treasury roles, sales pause |
| `StockOracleAdapter` | Session-aware Chainlink wrapper with pause, staleness, sequencer and USDG depeg checks |
| `DemoPriceFeed` | Testnet-only Chainlink-compatible feed, used because Chainlink Data Feeds are live on Robinhood Chain mainnet only |

## Robinhood Chain Testnet (46630) deployments

RPC `https://rpc.testnet.chain.robinhood.com` · Explorer [explorer.testnet.chain.robinhood.com](https://explorer.testnet.chain.robinhood.com)

| Contract | Address | Blockscout |
|---|---|---|
| StockOracleAdapter | `0xB89b254135F59A3Eeb8C982Ec89F4F53976F5e5a` | [verified](https://explorer.testnet.chain.robinhood.com/address/0xB89b254135F59A3Eeb8C982Ec89F4F53976F5e5a?tab=contract) |
| GapCoverVault (gcvUSDG) | `0x3888f8d8975738080e2EFC0a1eBEBd15B743688E` | [verified](https://explorer.testnet.chain.robinhood.com/address/0x3888f8d8975738080e2EFC0a1eBEBd15B743688E?tab=contract) |
| GapCoverFactory | `0x27aEEccC230deE142026707c2a1d44e56A128d43` | [verified](https://explorer.testnet.chain.robinhood.com/address/0x27aEEccC230deE142026707c2a1d44e56A128d43?tab=contract) |
| TSLA Market (WEEKEND) | `0x66E47600b3485010b0118001A890778f03AfBCC2` | [verified](https://explorer.testnet.chain.robinhood.com/address/0x66E47600b3485010b0118001A890778f03AfBCC2?tab=contract) |
| AMZN Market (WEEKEND) | `0x6cd3ed5A90B2ac85ADf703E24e50060AD8D3a2e1` | [verified](https://explorer.testnet.chain.robinhood.com/address/0x6cd3ed5A90B2ac85ADf703E24e50060AD8D3a2e1?tab=contract) |
| NFLX Market (EARNINGS) | `0xB58aEEB1bbe6ef7E6105e0811bd385A4021CaBF3` | [verified](https://explorer.testnet.chain.robinhood.com/address/0xB58aEEB1bbe6ef7E6105e0811bd385A4021CaBF3?tab=contract) |
| NVDA Market (EARNINGS) | `0x0930972D8BD70e29201331268366c7932b0F88EF` | [verified](https://explorer.testnet.chain.robinhood.com/address/0x0930972D8BD70e29201331268366c7932b0F88EF?tab=contract) |
| NVDA-DEMO Market (lifecycle demo) | `0x75fbB0F6E660D4c912b045FDfBE2262dBf8779A6` | [verified](https://explorer.testnet.chain.robinhood.com/address/0x75fbB0F6E660D4c912b045FDfBE2262dBf8779A6?tab=contract) |
| DemoPriceFeed USDG/USD | `0xf145e20B0aba180874bf2a0026582473d977F9e3` | [verified](https://explorer.testnet.chain.robinhood.com/address/0xf145e20B0aba180874bf2a0026582473d977F9e3?tab=contract) |
| DemoPriceFeed TSLA/USD | `0x2dEdb2C8f55f3C45485D86C9f19d39A2d1374f92` | [verified](https://explorer.testnet.chain.robinhood.com/address/0x2dEdb2C8f55f3C45485D86C9f19d39A2d1374f92?tab=contract) |
| DemoPriceFeed AMZN/USD | `0x299cDF12a97d7af976Ae76814bc5EAd7cA739Dba` | [verified](https://explorer.testnet.chain.robinhood.com/address/0x299cDF12a97d7af976Ae76814bc5EAd7cA739Dba?tab=contract) |
| DemoPriceFeed NFLX/USD | `0xa6f86f0eADB0c61839cAfbE222738B556AB374d8` | [verified](https://explorer.testnet.chain.robinhood.com/address/0xa6f86f0eADB0c61839cAfbE222738B556AB374d8?tab=contract) |
| DemoPriceFeed NVDA/USD | `0x6CA741DD3367A315B0eBDf550F4D89e1A0bDBbEF` | [verified](https://explorer.testnet.chain.robinhood.com/address/0x6CA741DD3367A315B0eBDf550F4D89e1A0bDBbEF?tab=contract) |
| DemoPriceFeed NVDA-DEMO/USD | `0x47B0ad0D6009ac03C277187D6588099B93688482` | [verified](https://explorer.testnet.chain.robinhood.com/address/0x47B0ad0D6009ac03C277187D6588099B93688482?tab=contract) |
| Paxos USDG (external) | `0x7E955252E15c84f5768B83c41a71F9eba181802F` | [token](https://explorer.testnet.chain.robinhood.com/token/0x7E955252E15c84f5768B83c41a71F9eba181802F) |

`GapCoverVault.asset()` returns the Paxos testnet USDG address listed in the [Paxos USDG testnet docs](https://docs.paxos.com/guides/stablecoin/usdg/testnet).

## On-chain lifecycle proof

Full run on testnet 46630, executed Dec 28, 2026 between 20:09 and 20:26 IST. Machine-readable record: [`contracts/deployments/testnet-46630-proof.json`](contracts/deployments/testnet-46630-proof.json).

The official Robinhood testnet faucet pays ETH and the TSLA, AMZN, PLTR, NFLX and AMD stock tokens, not USDG, and the deployer started with 0 USDG. It swapped 0.0008 testnet ETH for 60.602117 Paxos testnet USDG in the WETH/USDG Uniswap v3 0.01% pool ([swap tx](https://explorer.testnet.chain.robinhood.com/tx/0x440dc102774bfca769075d655d7703dee481f048325cbd86ef1f8e334cb3ae9c)).

The four markets opened at deployment run weekly-length epochs that settle around Jan 4, 2027, and a market cannot open a new epoch while its current one is active. The lifecycle therefore ran on a fresh NVDA-DEMO market, registered with the same factory and vault, with a short demo epoch.

| Step | Transaction |
|---|---|
| Deploy NVDA-DEMO price feed | [0xf72b0303…feb6](https://explorer.testnet.chain.robinhood.com/tx/0xf72b03037ef24e1dc328a2349611b45f5d1a732f2ac02d677158df2b3168feb6) |
| Deploy NVDA-DEMO market | [0x293f2757…5727](https://explorer.testnet.chain.robinhood.com/tx/0x293f275766493dda796ade4b796524cdd493f70b330b0799aeb6cfe8a2185727) |
| Register market with factory | [0x05776c13…9f8d](https://explorer.testnet.chain.robinhood.com/tx/0x05776c138855f554421ca28d023a75f2249d36b943ee9792079225282b6c9f8d) |
| Open short demo epoch | [0x34518102…16fa](https://explorer.testnet.chain.robinhood.com/tx/0x345181022c462769e6b7443a32670c852778dfc969ac1cdd13f73d0e6eb716fa) |
| Approve vault for 50 USDG | [0xee89678d…fa83](https://explorer.testnet.chain.robinhood.com/tx/0xee89678d9452fe9873f9fddfb9540e4c5156ba6184e2c3e2c9b127c33bdcfa83) |
| LP deposit 50 USDG, gcvUSDG minted | [0x0f1eb7f1…c09c](https://explorer.testnet.chain.robinhood.com/tx/0x0f1eb7f16aabb17c1b6f3255ce75f0874b5fe418efab0f7f8a6b0430a241c09c) |
| Buy 10 USDG cover, tier 1, one-tx EIP-2612 permit, policy NFT #1 | [0x065fd7e8…e628](https://explorer.testnet.chain.robinhood.com/tx/0x065fd7e8091e87d9106a8a5adefdde8b0ff2b0ec2bc22dfd60eb8cf4949fe628) |
| Fix reference price at $138.43 | [0x9ea1ed52…39b5](https://explorer.testnet.chain.robinhood.com/tx/0x9ea1ed52e8517f91472c683a9513264ddded7fdd2f8704075dc2c745570039b5) |
| Demo feed: simulated gap-down to $131.5085 | [0x898ef11c…1bc1](https://explorer.testnet.chain.robinhood.com/tx/0x898ef11cc908ebcf868f5d85a3f73aa43b0415ac51de176ebf03a4ba4d411bc1) |
| Settle: 5.00% gap, 50% payout ratio | [0x03d7daaf…f85c](https://explorer.testnet.chain.robinhood.com/tx/0x03d7daaf1893e190daf987bf5be5279bf00fba922f9d2c879eb8bebf50e0f85c) |
| Claim: 5.000000 USDG paid to policy holder | [0x3bcee82a…eb51](https://explorer.testnet.chain.robinhood.com/tx/0x3bcee82a9d4d64b9528f5110869d0c2df3386d1bcd9381137a6d2d994ac3eb51) |

Result: premium 0.235 USDG, of which 0.01175 USDG went to the treasury and 0.22325 USDG to the vault at settlement. The claim paid 5.000000 USDG. Vault reserves returned to 0.

## Security and tests

Run from `contracts/`:

| Suite | Result |
|---|---|
| Unit (`test/GapCoverUnit.t.sol`) | 11 / 11 passed |
| Fuzz (`test/GapCoverFuzz.t.sol`) | 3 / 3 passed, 512 runs each (1,536 runs) |
| Stateful invariants (`test/invariant/GapCoverInvariant.t.sol`) | 3 / 3 passed, 64 runs × 4,096 calls, 0 reverts |
| Robinhood Chain mainnet (4663) fork, read-only | 4 / 4 passed, including real Paxos USDG `permit()` through `buyCoverWithPermit` |
| Slither | 0 High, 0 Medium |
| Aderyn | No open findings; the remaining High flag is a false positive on `view` oracle reads ([report](contracts/aderyn-report.md)) |

Invariants checked: vault USDG balance ≥ total reserved, total reserved equals the sum of epoch reserves, and USDG is conserved across LPs, buyers, vault, markets and treasury.

The contracts are unaudited.

## Quick start

Contracts (Foundry, Solidity 0.8.26):

```bash
cd contracts
forge build
forge test
forge test --fork-url robinhood_mainnet --match-contract RobinhoodForkTest
```

Web app (Vite + React + viem):

```bash
cd web
npm install
npm run dev
```

Testnet deployment script: `contracts/script/DeployTestnet.s.sol`. It reads the deployer key from the `DEPLOYER_PRIVATE_KEY` environment variable. Deployment addresses are in [`contracts/deployments/testnet-46630.json`](contracts/deployments/testnet-46630.json).

## Repository layout

```
contracts/   Solidity sources, tests, deploy script, deployment records
web/         Standalone web app served at gapcover.stark-bot.com
SPEC.md      Product and protocol specification
```

## Disclaimer

Robinhood Stock Tokens are not offered to US persons. StaRK GapCover is not affiliated with Robinhood, Paxos or Arbitrum.

## Contributing

Issues and pull requests are welcome, especially around tests and docs. Starter tasks:

- [#2 Add NatSpec documentation to GapCoverMarket and GapCoverVault](https://github.com/StaRKCrypto/stark-gapcover/issues/2)
- [#3 Add a GitHub Actions workflow that runs forge build and forge test](https://github.com/StaRKCrypto/stark-gapcover/issues/3)

Open an issue before starting on anything that changes contract behaviour.
