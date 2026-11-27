"use client";

import { useState, useCallback } from "react";
import { useWriteContract } from "wagmi";
import type { Address } from "viem";
import { fujiPublicClient, formatHumanError } from "@/lib/contracts/client";

export type TramaTxLifecycle =
  | "idle"
  | "signing"
  | "processing"
  | "confirmed"
  | "rejected"
  | "error";

export interface TramaWriteRequest {
  address: Address;
  abi: readonly unknown[];
  functionName: string;
  args?: readonly unknown[];
  value?: bigint;
  chainId?: number;
}

export function useTramaTx() {
  const { writeContractAsync } = useWriteContract();
  const [status, setStatus] = useState<TramaTxLifecycle>("idle");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const reset = useCallback(() => {
    setStatus("idle");
    setTxHash(null);
    setMessage(null);
  }, []);

  const execute = useCallback(
    async (
      params: TramaWriteRequest,
      successCopy: string,
      onConfirmed?: (hash: string) => Promise<void> | void
    ) => {
      setStatus("signing");
      setTxHash(null);
      setMessage("Confirma la firma en tu wallet (Core o MetaMask)...");

      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const hash = await writeContractAsync(params as any);
        setTxHash(hash);
        setStatus("processing");
        setMessage("Procesando transacción en Avalanche Fuji (~2s)...");

        const receipt = await fujiPublicClient.waitForTransactionReceipt({ hash });
        if (receipt.status !== "success") {
          setStatus("error");
          setMessage("La transacción fue revertida en la red Fuji.");
          return null;
        }

        setStatus("confirmed");
        setMessage(successCopy);
        if (onConfirmed) {
          await onConfirmed(hash);
        }
        return hash;
      } catch (err) {
        const parsed = formatHumanError(err);
        setStatus(parsed.isUserRejected ? "rejected" : "error");
        setMessage(parsed.message);
        return null;
      }
    },
    [writeContractAsync]
  );

  return {
    status,
    txHash,
    message,
    execute,
    reset,
    isBusy: status === "signing" || status === "processing",
  };
}
