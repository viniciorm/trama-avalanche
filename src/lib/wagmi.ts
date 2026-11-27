import { createConfig, createStorage, http, injected, noopStorage } from "wagmi";
import { avalancheFuji } from "wagmi/chains";
import { FUJI_RPC_URL } from "./contracts/client";

/**
 * Configuración de seguridad endurecida:
 * 1. Usa descubrimiento estándar EIP-6963 (multiInjectedProviderDiscovery: true) para que
 *    Core Wallet ("app.core.extension") y demás wallets anuncien su propio proveedor autenticado,
 *    sin envoltorios personalizados que suplanten el nombre "Core Wallet".
 * 2. Usa noopStorage (sin persistencia en localStorage ni reconexión silenciosa al cargar la página):
 *    no se envía ninguna llamada EIP-1193 a la wallet hasta que la persona pulsa explícitamente conectar.
 * 3. El conector injected() neutro queda únicamente como respaldo para navegadores sin EIP-6963.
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
