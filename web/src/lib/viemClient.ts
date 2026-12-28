import { createPublicClient, fallback, http } from "viem";
import { robinhoodMainnet, robinhoodTestnet } from "../config/chains";

export const rhMainnetClient = createPublicClient({
  chain: robinhoodMainnet,
  transport: fallback(
    [
      http("https://rpc.mainnet.chain.robinhood.com", { timeout: 10_000 }),
      http("https://robinhood-chain-rpc.publicnode.com", { timeout: 10_000 }),
      http("https://robinhood.drpc.org", { timeout: 10_000 }),
    ],
    { rank: false }
  ),
});

export const rhTestnetClient = createPublicClient({
  chain: robinhoodTestnet,
  transport: http("https://rpc.testnet.chain.robinhood.com", { timeout: 10_000 }),
});
