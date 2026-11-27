import { createConfig, http, injected } from "wagmi";
import { avalancheFuji } from "wagmi/chains";
import { FUJI_RPC_URL } from "./contracts/client";

export const wagmiConfig = createConfig({
  chains: [avalancheFuji],
  ssr: true,
  connectors: [
    injected({
      target() {
        return {
          id: "core-avalanche",
          name: "Core Wallet",
          provider:
            typeof window !== "undefined"
              ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
                (window as any).avalanche ?? (window as any).ethereum
              : undefined,
        };
      },
    }),
    injected({
      shimDisconnect: true,
    }),
  ],
  transports: {
    [avalancheFuji.id]: http(FUJI_RPC_URL),
  },
});
