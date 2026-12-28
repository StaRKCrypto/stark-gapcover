import { useCallback, useEffect, useState } from "react";
import {
  createWalletClient,
  custom,
  formatUnits,
  hexToSignature,
  type Address,
} from "viem";
import { erc20PermitAbi } from "../abi/contracts";
import { robinhoodMainnet, robinhoodTestnet, USDG_ADDRESS } from "../config/chains";
import { rhMainnetClient, rhTestnetClient } from "../lib/viemClient";

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on?: (event: string, cb: (...args: unknown[]) => void) => void;
      removeListener?: (event: string, cb: (...args: unknown[]) => void) => void;
    };
  }
}

export interface WalletState {
  address: Address | null;
  chainId: number | null;
  usdgBalance: number | null;
  connecting: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  switchChain: (targetChainId: 4663 | 46630) => Promise<void>;
  signUsdgPermit: (params: {
    spender: Address;
    value: bigint;
    deadline: bigint;
    targetChainId: 4663 | 46630;
  }) => Promise<{ v: number; r: `0x${string}`; s: `0x${string}` }>;
}

export function useWallet(): WalletState {
  const [address, setAddress] = useState<Address | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [usdgBalance, setUsdgBalance] = useState<number | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshBalance = useCallback(async (addr: Address, cid: number | null) => {
    try {
      const isTestnet = cid === 46630;
      const client = isTestnet ? rhTestnetClient : rhMainnetClient;
      const token = isTestnet ? USDG_ADDRESS.testnet : USDG_ADDRESS.mainnet;
      const bal = await client.readContract({
        address: token,
        abi: erc20PermitAbi,
        functionName: "balanceOf",
        args: [addr],
      });
      setUsdgBalance(Number(formatUnits(bal, 6)));
    } catch {
      setUsdgBalance(null);
    }
  }, []);

  useEffect(() => {
    const eth = window.ethereum;
    if (!eth) return;

    const handleAccounts = (accounts: unknown) => {
      const list = accounts as Address[];
      const next = list?.[0] ?? null;
      setAddress(next);
      if (next) void refreshBalance(next, chainId);
      else setUsdgBalance(null);
    };

    const handleChain = (hexId: unknown) => {
      const parsed = typeof hexId === "string" ? parseInt(hexId, 16) : null;
      setChainId(parsed);
      if (address && parsed) void refreshBalance(address, parsed);
    };

    eth.on?.("accountsChanged", handleAccounts);
    eth.on?.("chainChanged", handleChain);
    return () => {
      eth.removeListener?.("accountsChanged", handleAccounts);
      eth.removeListener?.("chainChanged", handleChain);
    };
  }, [address, chainId, refreshBalance]);

  const connect = useCallback(async () => {
    const eth = window.ethereum;
    if (!eth) {
      setError("No EIP-1193 wallet detected (install Zerion, MetaMask, or Rabby).");
      return;
    }
    setConnecting(true);
    setError(null);
    try {
      const accounts = (await eth.request({ method: "eth_requestAccounts" })) as Address[];
      const hexChain = (await eth.request({ method: "eth_chainId" })) as string;
      const cid = parseInt(hexChain, 16);
      const acct = accounts[0] ?? null;
      setAddress(acct);
      setChainId(cid);
      if (acct) void refreshBalance(acct, cid);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Wallet connection rejected");
    } finally {
      setConnecting(false);
    }
  }, [refreshBalance]);

  const disconnect = useCallback(() => {
    setAddress(null);
    setUsdgBalance(null);
    setError(null);
  }, []);

  const switchChain = useCallback(async (targetChainId: 4663 | 46630) => {
    const eth = window.ethereum;
    if (!eth) {
      setError("Connect a wallet first to switch networks.");
      return;
    }
    const chain = targetChainId === 4663 ? robinhoodMainnet : robinhoodTestnet;
    const hexId = `0x${targetChainId.toString(16)}`;
    try {
      await eth.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: hexId }],
      });
      setChainId(targetChainId);
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      if (code === 4902) {
        await eth.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: hexId,
              chainName: chain.name,
              nativeCurrency: chain.nativeCurrency,
              rpcUrls: [chain.rpcUrls.default.http[0]],
              blockExplorerUrls: [chain.blockExplorers.default.url],
            },
          ],
        });
        setChainId(targetChainId);
      } else {
        setError(err instanceof Error ? err.message : "Network switch failed");
      }
    }
  }, []);

  const signUsdgPermit = useCallback(
    async (params: {
      spender: Address;
      value: bigint;
      deadline: bigint;
      targetChainId: 4663 | 46630;
    }) => {
      if (!window.ethereum || !address) {
        throw new Error("Connect wallet first");
      }
      const isTestnet = params.targetChainId === 46630;
      const client = isTestnet ? rhTestnetClient : rhMainnetClient;
      const chain = isTestnet ? robinhoodTestnet : robinhoodMainnet;
      const token = isTestnet ? USDG_ADDRESS.testnet : USDG_ADDRESS.mainnet;

      const [nonce, name] = await Promise.all([
        client.readContract({
          address: token,
          abi: erc20PermitAbi,
          functionName: "nonces",
          args: [address],
        }),
        client.readContract({
          address: token,
          abi: erc20PermitAbi,
          functionName: "name",
        }),
      ]);

      const walletClient = createWalletClient({
        account: address,
        chain,
        transport: custom(window.ethereum),
      });

      const sig = await walletClient.signTypedData({
        account: address,
        domain: {
          name,
          version: "1",
          chainId: params.targetChainId,
          verifyingContract: token,
        },
        types: {
          Permit: [
            { name: "owner", type: "address" },
            { name: "spender", type: "address" },
            { name: "value", type: "uint256" },
            { name: "nonce", type: "uint256" },
            { name: "deadline", type: "uint256" },
          ],
        },
        primaryType: "Permit",
        message: {
          owner: address,
          spender: params.spender,
          value: params.value,
          nonce,
          deadline: params.deadline,
        },
      });

      const { r, s, v, yParity } = hexToSignature(sig);
      return { v: Number(v ?? (yParity ? 28 : 27)), r, s };
    },
    [address]
  );

  return {
    address,
    chainId,
    usdgBalance,
    connecting,
    error,
    connect,
    disconnect,
    switchChain,
    signUsdgPermit,
  };
}
