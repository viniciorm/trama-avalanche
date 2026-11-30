import { createPublicClient, http, zeroAddress, type Address } from "viem";
import { avalancheFuji } from "viem/chains";
import deploymentsJson from "./deployments.json";

export const FUJI_CHAIN_ID = 43113;
export const FUJI_RPC_URL =
  process.env.NEXT_PUBLIC_FUJI_RPC_URL || "https://api.avax-test.network/ext/bc/C/rpc";
export const EXPLORER_BASE_URL =
  process.env.NEXT_PUBLIC_EXPLORER_URL ||
  deploymentsJson.explorerBaseUrl ||
  "https://testnet.snowtrace.io";

export const CIRCLE_USDC_FUJI: Address =
  (process.env.NEXT_PUBLIC_CIRCLE_USDC_FUJI_ADDRESS as Address) ||
  (deploymentsJson.officialCircleUsdcFuji as Address) ||
  "0x5425890298aed601595a70AB815c96711a31Bc65";

export const TRAMA_TICKETS_ADDRESS: Address =
  ((process.env.NEXT_PUBLIC_TRAMA_TICKETS_ADDRESS ||
    deploymentsJson.contracts.TramaTickets.address) as Address) || zeroAddress;

export const TRAMA_CREDENTIALS_ADDRESS: Address =
  ((process.env.NEXT_PUBLIC_TRAMA_CREDENTIALS_ADDRESS ||
    deploymentsJson.contracts.TramaCredentialsAndEscrow.address) as Address) || zeroAddress;

export const TRAMA_DEMO_USD_ADDRESS: Address =
  ((process.env.NEXT_PUBLIC_TRAMA_DEMO_USD_ADDRESS ||
    deploymentsJson.contracts.TramaDemoUSD.address) as Address) || zeroAddress;

export const IS_FUJI_DEPLOYED =
  TRAMA_TICKETS_ADDRESS !== zeroAddress && TRAMA_CREDENTIALS_ADDRESS !== zeroAddress;

export const DEPLOYMENT_META = deploymentsJson;

export const fujiPublicClient = createPublicClient({
  chain: avalancheFuji,
  transport: http(FUJI_RPC_URL),
});

export function explorerTxUrl(txHash: string): string {
  return `${EXPLORER_BASE_URL}/tx/${txHash}`;
}

export function explorerAddressUrl(address: string): string {
  return `${EXPLORER_BASE_URL}/address/${address}`;
}

export function shortAddress(addr?: string | null): string {
  if (!addr) return "—";
  if (addr.length < 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

// Caché en memoria (no localStorage) para resolver hashes reales desde un bloque puntual en Fuji
const blockTxCache = new Map<string, string>();

export async function resolveBlockTxHash(
  contractAddress: Address,
  blockNumber: bigint | number
): Promise<string | null> {
  const bn = BigInt(blockNumber);
  if (bn === 0n || contractAddress === zeroAddress) return null;

  const key = `${contractAddress.toLowerCase()}-${bn.toString()}`;
  if (blockTxCache.has(key)) {
    return blockTxCache.get(key)!;
  }

  try {
    const logs = await fujiPublicClient.getLogs({
      address: contractAddress,
      fromBlock: bn,
      toBlock: bn,
    });
    const hash = logs[0]?.transactionHash ?? null;
    if (hash) {
      blockTxCache.set(key, hash);
    }
    return hash;
  } catch {
    return null;
  }
}

export async function requestSwitchToFuji(): Promise<void> {
  if (typeof window === "undefined") return;
  const win = window as unknown as {
    avalanche?: { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> };
    ethereum?: { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> };
  };
  const provider = win.avalanche ?? win.ethereum;
  if (!provider) {
    throw new Error("No se detectó una wallet EVM instalada (Core Wallet o MetaMask).");
  }

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: "0xA869" }], // 43113
    });
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: "0xA869",
            chainName: "Avalanche Fuji Testnet",
            nativeCurrency: { name: "Avalanche", symbol: "AVAX", decimals: 18 },
            rpcUrls: [FUJI_RPC_URL],
            blockExplorerUrls: [EXPLORER_BASE_URL],
          },
        ],
      });
    } else {
      throw err;
    }
  }
}

export function formatHumanError(err: unknown): { isUserRejected: boolean; message: string } {
  const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const lower = raw.toLowerCase();

  if (
    lower.includes("user rejected") ||
    lower.includes("user denied") ||
    lower.includes("4001") ||
    lower.includes("userrejectedrequesterror")
  ) {
    return {
      isUserRejected: true,
      message: "Firma cancelada en tu wallet. No se ejecutó ninguna transacción.",
    };
  }
  if (raw.includes("NotOrganizationOwner")) {
    return {
      isUserRejected: false,
      message:
        "Permiso denegado: únicamente el propietario raíz de esa organización puede conceder o revocar gestores y aprobadores en ella.",
    };
  }
  if (raw.includes("UnauthorizedOrgManager")) {
    return {
      isUserRejected: false,
      message:
        "Aislamiento por organización activo: tu wallet no es gestora autorizada de la organización propietaria de este registro.",
    };
  }
  if (raw.includes("UnauthorizedOrgApprover")) {
    return {
      isUserRejected: false,
      message:
        "Aislamiento por organización activo: tu wallet no está autorizada como aprobadora en la organización que emitió este trabajo.",
    };
  }
  if (raw.includes("AccessControlUnauthorizedAccount")) {
    return {
      isUserRejected: false,
      message:
        "Permiso denegado: la billetera conectada no cuenta con autorización de operador o responsable para esta acción.",
    };
  }
  if (raw.includes("TicketAlreadyUsed")) {
    return {
      isUserRejected: false,
      message: "Acceso repetido bloqueado: esta entrada ya registró su ingreso anteriormente.",
    };
  }
  if (raw.includes("TicketNotCheckedIn")) {
    return {
      isUserRejected: false,
      message: "Primero debe validarse el ingreso general de la entrada antes de acreditar experiencias.",
    };
  }
  if (raw.includes("VipTierRequired")) {
    return {
      isUserRejected: false,
      message:
        "Beneficio exclusivo VIP: esta entrada es General y el contrato impide acreditar experiencias reservadas a VIP.",
    };
  }
  if (raw.includes("ExperienceAlreadyValidated")) {
    return {
      isUserRejected: false,
      message: "Esta experiencia ya fue acreditada en el coleccionable de esta entrada.",
    };
  }
  if (raw.includes("OnlyAssignedCollaborator")) {
    return {
      isUserRejected: false,
      message:
        "Acción restringida: únicamente la billetera del colaborador asignado en el acuerdo puede aceptar o presentar evidencia.",
    };
  }
  if (raw.includes("TermsNotAccepted") || raw.includes("TermsVersionMismatch")) {
    return {
      isUserRejected: false,
      message:
        "Condiciones pendientes de aceptación: el colaborador debe aceptar la versión vigente del acuerdo antes de entregar o aprobar.",
    };
  }
  if (raw.includes("InsufficientEscrowDeposit") || raw.includes("InsufficientEscrowFunds")) {
    return {
      isUserRejected: false,
      message:
        "Fondos insuficientes en reserva: la organización debe reservar el monto íntegro acordado en el contrato antes de aprobar.",
    };
  }
  if (raw.includes("WorkAlreadyApprovedOrPaid")) {
    return {
      isUserRejected: false,
      message: "Pago duplicado bloqueado: este trabajo ya fue aprobado y liquidado en blockchain.",
    };
  }
  if (raw.includes("AgreementParametersMismatch")) {
    return {
      isUserRejected: false,
      message:
        "Protección activada: el destinatario, monto o versión del acuerdo cambió; recarga la ficha y verifica las condiciones vigentes.",
    };
  }
  if (raw.includes("NativePaymentTransferFailed")) {
    return {
      isUserRejected: false,
      message:
        "Fallo de transferencia al destinatario: la operación se revirtió atómicamente y el trabajo no se marcó como pagado.",
    };
  }
  if (raw.includes("CredentialNonTransferable")) {
    return {
      isUserRejected: false,
      message: "Las acreditaciones profesionales de TRAMA son intransferibles (Soulbound).",
    };
  }
  if (raw.includes("CredentialAlreadyRevoked")) {
    return {
      isUserRejected: false,
      message: "Esta acreditación ya se encuentra revocada en el registro histórico.",
    };
  }
  if (lower.includes("insufficient funds")) {
    return {
      isUserRejected: false,
      message:
        "Saldo AVAX insuficiente en Fuji para cubrir el monto o el gas de la transacción. Solicita AVAX de prueba en el Faucet de Avalanche.",
    };
  }

  return {
    isUserRejected: false,
    message: raw.length > 220 ? `${raw.slice(0, 220)}...` : raw,
  };
}
