import { defineChain, type Address } from "viem";

export const robinhoodMainnet = defineChain({
  id: 4663,
  name: "Robinhood Chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: {
      http: [
        "https://rpc.mainnet.chain.robinhood.com",
        "https://robinhood-chain-rpc.publicnode.com",
        "https://robinhood.drpc.org",
      ],
    },
  },
  blockExplorers: {
    default: {
      name: "Blockscout",
      url: "https://robinhoodchain.blockscout.com",
    },
  },
});

export const robinhoodTestnet = defineChain({
  id: 46630,
  name: "Robinhood Chain Testnet",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: {
      http: ["https://rpc.testnet.chain.robinhood.com"],
    },
  },
  blockExplorers: {
    default: {
      name: "Robinhood Testnet Explorer",
      url: "https://explorer.testnet.chain.robinhood.com",
    },
  },
  testnet: true,
});

export const USDG_ADDRESS = {
  mainnet: "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168" as Address,
  testnet: "0x7E955252E15c84f5768B83c41a71F9eba181802F" as Address,
} as const;

export const USDG_USD_FEED_MAINNET = "0x61B7e5650328764B076A108EFF5fa7282a1B9aD2" as Address;

export type EpochMode = "WEEKEND" | "EARNINGS";

export interface StockMarketConfig {
  symbol: string;
  name: string;
  sector: string;
  stockToken: Address;
  feed: Address;
  supportedModes: EpochMode[];
  defaultMode: EpochMode;
  accent: string;
  nextWindowLabel: string;
}

export const STOCK_MARKETS: StockMarketConfig[] = [
  {
    symbol: "NVDA",
    name: "NVIDIA Corp.",
    sector: "Semiconductors · AI",
    stockToken: "0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC",
    feed: "0x379EC4f7C378F34a1B47E4F3cbeBCbAC3E8E9F15",
    supportedModes: ["WEEKEND", "EARNINGS"],
    defaultMode: "EARNINGS",
    accent: "#00F5A0",
    nextWindowLabel: "Fri Close -> Mon Open · Earnings Ready",
  },
  {
    symbol: "TSLA",
    name: "Tesla, Inc.",
    sector: "Autonomous · EV",
    stockToken: "0x322F0929c4625eD5bAd873c95208D54E1c003b2d",
    feed: "0x4A1166a659A55625345e9515b32adECea5547C38",
    supportedModes: ["WEEKEND", "EARNINGS"],
    defaultMode: "EARNINGS",
    accent: "#FF3366",
    nextWindowLabel: "High-Beta Weekend & Earnings Gap",
  },
  {
    symbol: "SPY",
    name: "SPDR S&P 500 ETF",
    sector: "US Broad Index",
    stockToken: "0x117cc2133c37B721F49dE2A7a74833232B3B4C0C",
    feed: "0x319724394D3A0e3669269846abE664Cd621f9f6A",
    supportedModes: ["WEEKEND"],
    defaultMode: "WEEKEND",
    accent: "#00D9F5",
    nextWindowLabel: "Weekend & Holiday Macro Gap",
  },
  {
    symbol: "QQQ",
    name: "Invesco QQQ Trust",
    sector: "Nasdaq-100 Index",
    stockToken: "0xD5f3879160bc7c32ebb4dC785F8a4F505888de68",
    feed: "0x80901d846d5D7B030F26B480776EE3b29374C2ae",
    supportedModes: ["WEEKEND"],
    defaultMode: "WEEKEND",
    accent: "#00D9F5",
    nextWindowLabel: "Weekend & Holiday Tech Index Gap",
  },
  {
    symbol: "AAPL",
    name: "Apple Inc.",
    sector: "Consumer Silicon",
    stockToken: "0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9",
    feed: "0x6B22A786bAa607d76728168703a39Ea9C99f2cD0",
    supportedModes: ["WEEKEND", "EARNINGS"],
    defaultMode: "WEEKEND",
    accent: "#00F5A0",
    nextWindowLabel: "Weekend & Quarterly Print",
  },
  {
    symbol: "AMZN",
    name: "Amazon.com, Inc.",
    sector: "Cloud · Commerce",
    stockToken: "0x12f190a9F9d7D37a250758b26824B97CE941bF54",
    feed: "0xD5a1508ceD74c084eBf3cBe853e2C968fB2a651C",
    supportedModes: ["WEEKEND", "EARNINGS"],
    defaultMode: "EARNINGS",
    accent: "#FFB020",
    nextWindowLabel: "Weekend & AWS Earnings Gap",
  },
  {
    symbol: "MSFT",
    name: "Microsoft Corp.",
    sector: "Enterprise Cloud",
    stockToken: "0xe93237C50D904957Cf27E7B1133b510C669c2e74",
    feed: "0x45C3C877C15E6BA2EBB19eA114Ea508d14C1Af2E",
    supportedModes: ["WEEKEND", "EARNINGS"],
    defaultMode: "WEEKEND",
    accent: "#00D9F5",
    nextWindowLabel: "Weekend & Guidance Print",
  },
  {
    symbol: "COIN",
    name: "Coinbase Global",
    sector: "Crypto Equity",
    stockToken: "0x6330D8C3178a418788dF01a47479c0ce7CCF450b",
    feed: "0xA3a468A452940B7D6b69991207B508c609a98Ef2",
    supportedModes: ["WEEKEND", "EARNINGS"],
    defaultMode: "EARNINGS",
    accent: "#00F5A0",
    nextWindowLabel: "24/7 BTC Weekend Gap Exposure",
  },
];
