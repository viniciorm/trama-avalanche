"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useAccount,
  useChainId,
  useConnect,
  useDisconnect,
  type Connector,
} from "wagmi";
import { Wallet, AlertTriangle, LogOut, Radio, ShieldCheck, X } from "lucide-react";
import {
  FUJI_CHAIN_ID,
  IS_FUJI_DEPLOYED,
  requestSwitchToFuji,
  shortAddress,
} from "@/lib/contracts/client";
import { useState } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Inicio y Negocio" },
  { href: "/organizador", label: "Organización y Pagos" },
  { href: "/trabajo", label: "Ficha de Trabajo" },
  { href: "/perfil", label: "Perfil Público" },
  { href: "/mi-entrada", label: "Entradas y VIP" },
  { href: "/prueba-guiada", label: "Prueba 2 Wallets" },
];

export function Header() {
  const pathname = usePathname();
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { connect, connectors, isPending, error: connectError } = useConnect();
  const { disconnect } = useDisconnect();
  const [switchErr, setSwitchErr] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const wrongNetwork = isConnected && chainId !== FUJI_CHAIN_ID;

  // Muestra tanto proveedores anunciados vía EIP-6963 como el conector injected() de respaldo si aplica
  const eip6963Connectors = connectors.filter((c) => c.id !== "injected");
  const fallbackConnectors = connectors.filter((c) => c.id === "injected");
  const orderedConnectors: readonly Connector[] = [
    ...eip6963Connectors,
    ...fallbackConnectors,
  ];

  const handleSelectConnector = (connector: Connector) => {
    setSwitchErr(null);
    connect(
      { connector },
      {
        onSuccess: () => setModalOpen(false),
      }
    );
  };

  const handleSwitchFuji = async () => {
    setSwitchErr(null);
    try {
      await requestSwitchToFuji();
    } catch (e) {
      setSwitchErr(
        e instanceof Error ? e.message : "No se pudo cambiar a Avalanche Fuji."
      );
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#9AA6BD]/15 bg-[#0B1020]/90 backdrop-blur-md">
        <div className="border-b border-[#9AA6BD]/10 bg-[#121A30]/80 px-4 py-1.5 text-xs">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#9AA6BD]">
              <Radio
                className={`h-3.5 w-3.5 ${
                  IS_FUJI_DEPLOYED ? "text-[#42E8B4]" : "text-[#F4C56A]"
                }`}
              />
              <span>
                Red objetivo: <strong className="text-[#F5F7FB]">Avalanche Fuji C-Chain (43113)</strong>
                {" · "}
                {IS_FUJI_DEPLOYED
                  ? "Contratos activos en Fuji · Estado compartido on-chain"
                  : "Contratos probados localmente · Pendiente fondeo AVAX para despliegue en Fuji"}
              </span>
            </div>
            <span className="rounded-full bg-[#F4C56A] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B1020]">
              Demo con datos sintéticos identificados
            </span>
          </div>
        </div>

        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5">
          <Link href="/" className="flex items-center gap-3">
            <Image
              src="/brand/trama-logo-primary.svg"
              alt="TRAMA — Tu participación deja huella"
              width={152}
              height={40}
              priority
            />
          </Link>

          <nav
            aria-label="Navegación principal"
            className="order-3 flex w-full gap-1 overflow-x-auto pb-1 md:order-2 md:w-auto md:pb-0"
          >
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#6D4AFF] text-white"
                      : "text-[#9AA6BD] hover:bg-[#182341] hover:text-[#F5F7FB]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="order-2 flex items-center gap-2 md:order-3">
            {wrongNetwork && (
              <button
                type="button"
                onClick={handleSwitchFuji}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4C56A] px-3 py-2 text-xs font-semibold text-[#0B1020] transition hover:brightness-95"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Cambiar a Fuji</span>
              </button>
            )}

            {isConnected && address ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#9AA6BD]/20 bg-[#121A30] px-3 py-1.5">
                <span
                  className={`h-2 w-2 rounded-full ${
                    wrongNetwork ? "bg-[#F4C56A]" : "bg-[#42E8B4]"
                  }`}
                />
                <Link
                  href={`/perfil/${address}`}
                  className="text-xs font-semibold text-[#F5F7FB] hover:text-[#42E8B4]"
                  title="Ver mi perfil público"
                >
                  {shortAddress(address)}
                </Link>
                <button
                  type="button"
                  onClick={() => disconnect()}
                  title="Desconectar wallet"
                  className="rounded-lg p-1 text-[#9AA6BD] hover:bg-white/5 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                disabled={isPending}
                className="inline-flex items-center gap-2 rounded-xl bg-[#6D4AFF] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#5c37f2] disabled:opacity-60"
              >
                <Wallet className="h-4 w-4" />
                <span>{isPending ? "Conectando..." : "Conectar wallet"}</span>
              </button>
            )}
          </div>
        </div>

        {switchErr && (
          <div className="border-t border-rose-400/30 bg-rose-950/50 px-4 py-2 text-center text-xs text-rose-200">
            {switchErr}
          </div>
        )}
      </header>

      {modalOpen && !isConnected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="connect-wallet-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#9AA6BD]/25 bg-[#121A30] p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="connect-wallet-title"
                  className="font-heading text-lg font-bold text-[#F5F7FB]"
                >
                  Conectar wallet en Avalanche Fuji
                </h2>
                <p className="mt-1 text-xs text-[#9AA6BD]">
                  Proveedores detectados por descubrimiento EIP-6963 (con respaldo EIP-1193{" "}
                  <code>injected()</code>).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-[#9AA6BD] hover:bg-white/10 hover:text-white"
                aria-label="Cerrar diálogo"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-2xl border border-[#42E8B4]/30 bg-[#0B1020]/70 p-3.5 text-xs text-[#9AA6BD] space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-[#42E8B4]">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Alcance de la solicitud de conexión</span>
              </div>
              <p>
                Al elegir un proveedor EIP-6963, wagmi solicita permiso de cuentas (
                <code className="text-[#F5F7FB]">wallet_requestPermissions</code> sobre{" "}
                <code className="text-[#F5F7FB]">eth_accounts</code>, con respaldo a{" "}
                <code className="text-[#F5F7FB]">eth_requestAccounts</code>) y, si aceptas, consulta{" "}
                <code className="text-[#F5F7FB]">eth_chainId</code>. No se emiten firmas ni
                transacciones al conectar.
              </p>
            </div>

            <div className="space-y-2.5">
              {orderedConnectors.map((connector) => (
                <button
                  key={connector.uid}
                  type="button"
                  disabled={isPending}
                  onClick={() => handleSelectConnector(connector)}
                  className="flex w-full items-center justify-between rounded-2xl border border-[#9AA6BD]/20 bg-[#0B1020] px-4 py-3.5 text-left text-sm font-semibold text-[#F5F7FB] transition hover:border-[#6D4AFF] hover:bg-[#182341] disabled:opacity-50"
                >
                  <span>
                    {connector.id === "injected"
                      ? "Proveedor inyectado (respaldo EIP-1193)"
                      : connector.name}
                  </span>
                  <span className="font-mono text-[11px] font-normal text-[#9AA6BD]">
                    {connector.id === "injected" ? "injected()" : `EIP-6963 · ${connector.id}`}
                  </span>
                </button>
              ))}
            </div>

            {connectError && (
              <p className="rounded-xl border border-rose-400/35 bg-rose-950/40 p-3 text-xs text-rose-200">
                {connectError.message.includes("User rejected") ||
                connectError.message.includes("4001")
                  ? "Conexión cancelada en la wallet."
                  : connectError.message}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
