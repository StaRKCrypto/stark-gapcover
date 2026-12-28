import type { Address } from "viem";

export interface DeploymentAddresses {
  chainId: 4663 | 46630;
  vault: Address | null;
  factory: Address | null;
  oracleAdapter: Address | null;
  markets: Partial<Record<string, Address>>;
}

export const TESTNET_EXPLORER_URL = "https://explorer.testnet.chain.robinhood.com";

export function testnetAddressUrl(address: Address): string {
  return `${TESTNET_EXPLORER_URL}/address/${address}`;
}

/**
 * Contract deployment registry.
 * Robinhood Chain Testnet (46630) contracts are live and Blockscout-verified.
 * Mainnet (4663) addresses remain null until mainnet launch.
 */
export const DEPLOYMENTS: Record<4663 | 46630, DeploymentAddresses> = {
  46630: {
    chainId: 46630,
    oracleAdapter: "0xB89b254135F59A3Eeb8C982Ec89F4F53976F5e5a",
    vault: "0x3888f8d8975738080e2EFC0a1eBEBd15B743688E",
    factory: "0x27aEEccC230deE142026707c2a1d44e56A128d43",
    markets: {
      TSLA: "0x66E47600b3485010b0118001A890778f03AfBCC2",
      AMZN: "0x6cd3ed5A90B2ac85ADf703E24e50060AD8D3a2e1",
      NFLX: "0xB58aEEB1bbe6ef7E6105e0811bd385A4021CaBF3",
      NVDA: "0x0930972D8BD70e29201331268366c7932b0F88EF",
    },
  },
  4663: {
    chainId: 4663,
    vault: null,
    factory: null,
    oracleAdapter: null,
    markets: {},
  },
};

export function isDeployed(chainId: 4663 | 46630): boolean {
  const d = DEPLOYMENTS[chainId];
  return Boolean(d.vault && d.factory && d.oracleAdapter);
}
