import { useCallback, useEffect, useState } from "react";
import { formatUnits } from "viem";
import { aggregatorV3Abi, erc20PermitAbi, stockTokenAbi } from "../abi/contracts";
import {
  STOCK_MARKETS,
  USDG_ADDRESS,
  USDG_USD_FEED_MAINNET,
  type StockMarketConfig,
} from "../config/chains";
import { rhMainnetClient } from "../lib/viemClient";

export interface LiveStockData extends StockMarketConfig {
  price: number | null;
  updatedAt: number | null;
  roundId: string | null;
  oraclePaused: boolean | null;
  uiMultiplier: number | null;
  status: "live" | "loading" | "error";
}

export interface LiveProtocolTelemetry {
  stocks: LiveStockData[];
  usdgSupply: number | null;
  usdgPrice: number | null;
  usdgUpdatedAt: number | null;
  usdgHealthy: boolean;
  blockNumber: bigint | null;
  lastSyncedAt: number | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

const initialStocks: LiveStockData[] = STOCK_MARKETS.map((m) => ({
  ...m,
  price: null,
  updatedAt: null,
  roundId: null,
  oraclePaused: null,
  uiMultiplier: null,
  status: "loading",
}));

export function useLiveRobinhoodData(): LiveProtocolTelemetry {
  const [stocks, setStocks] = useState<LiveStockData[]>(initialStocks);
  const [usdgSupply, setUsdgSupply] = useState<number | null>(null);
  const [usdgPrice, setUsdgPrice] = useState<number | null>(null);
  const [usdgUpdatedAt, setUsdgUpdatedAt] = useState<number | null>(null);
  const [blockNumber, setBlockNumber] = useState<bigint | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      const [blockRes, usdgSupplyRes, usdgFeedRes, ...stockResults] = await Promise.all([
        rhMainnetClient.getBlockNumber().catch(() => null),
        rhMainnetClient
          .readContract({
            address: USDG_ADDRESS.mainnet,
            abi: erc20PermitAbi,
            functionName: "totalSupply",
          })
          .catch(() => null),
        rhMainnetClient
          .readContract({
            address: USDG_USD_FEED_MAINNET,
            abi: aggregatorV3Abi,
            functionName: "latestRoundData",
          })
          .catch(() => null),
        ...STOCK_MARKETS.map(async (market): Promise<LiveStockData> => {
          const [roundRes, pausedRes, multRes] = await Promise.all([
            rhMainnetClient
              .readContract({
                address: market.feed,
                abi: aggregatorV3Abi,
                functionName: "latestRoundData",
              })
              .catch(() => null),
            rhMainnetClient
              .readContract({
                address: market.stockToken,
                abi: stockTokenAbi,
                functionName: "oraclePaused",
              })
              .catch(() => null),
            rhMainnetClient
              .readContract({
                address: market.stockToken,
                abi: stockTokenAbi,
                functionName: "uiMultiplier",
              })
              .catch(() => null),
          ]);

          if (!roundRes) {
            return {
              ...market,
              price: null,
              updatedAt: null,
              roundId: null,
              oraclePaused: pausedRes,
              uiMultiplier: multRes ? Number(formatUnits(multRes, 18)) : null,
              status: "error",
            };
          }

          const [roundId, answer, , updatedAt] = roundRes;
          return {
            ...market,
            price: Number(formatUnits(answer, 8)),
            updatedAt: Number(updatedAt),
            roundId: roundId.toString(),
            oraclePaused: pausedRes,
            uiMultiplier: multRes ? Number(formatUnits(multRes, 18)) : null,
            status: "live",
          };
        }),
      ]);

      setStocks(stockResults);
      if (blockRes !== null) setBlockNumber(blockRes);
      if (usdgSupplyRes !== null) {
        setUsdgSupply(Number(formatUnits(usdgSupplyRes, 6)));
      }
      if (usdgFeedRes !== null) {
        setUsdgPrice(Number(formatUnits(usdgFeedRes[1], 8)));
        setUsdgUpdatedAt(Number(usdgFeedRes[3]));
      }
      setLastSyncedAt(Date.now());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "RPC sync failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
    const timer = window.setInterval(() => {
      void fetchAll();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [fetchAll]);

  const usdgHealthy =
    usdgPrice === null ? true : usdgPrice >= 0.98 && usdgPrice <= 1.02;

  return {
    stocks,
    usdgSupply,
    usdgPrice,
    usdgUpdatedAt,
    usdgHealthy,
    blockNumber,
    lastSyncedAt,
    loading,
    error,
    refresh: () => void fetchAll(),
  };
}
