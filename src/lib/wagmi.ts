import { createConfig, createStorage, http, injected, noopStorage } from "wagmi";
import { avalancheFuji } from "viem/chains";
import { FUJI_RPC_URL } from "./contracts/client";

/**
 * Configuración de descubrimiento y conexión de wallets:
 * 1. Usa el mecanismo estándar de descubrimiento de proveedores EIP-6963
 *    (multiInjectedProviderDiscovery: true), mediante el cual extensiones como Core
 *    anuncian su instancia en ventana (eip6963:announceProvider) sin envoltorios manuales
 *    que renombren window.ethereum como "Core Wallet".
 *    Nota: EIP-6963 resuelve el descubrimiento de múltiples proveedores inyectados;
 *    no constituye autenticación criptográfica de identidad del proveedor.
 * 2. Usa noopStorage junto con reconnectOnMount={false} en WagmiProvider para no persistir
 *    sesiones en localStorage ni disparar reconexiones automáticas al montar la aplicación.
 * 3. Conserva injected({ shimDisconnect: false }) como conector EIP-1193 de respaldo para
 *    entornos donde la wallet no emita anuncios EIP-6963.
 */
export const wagmiConfig = createConfig({
  chains: [avalancheFuji],
  ssr: true,
  multiInjectedProviderDiscovery: true,
  storage: createStorage({ storage: noopStorage }),
  connectors: [
    injected({
      shimDisconnect: false,
    }),
  ],
  transports: {
    [avalancheFuji.id]: http(FUJI_RPC_URL),
  },
});
