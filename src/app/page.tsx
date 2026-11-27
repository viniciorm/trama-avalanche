"use client";

import Image from "next/image";
import Link from "next/link";
import { useAccount, useChainId, useConnect } from "wagmi";
import {
  Ticket,
  Sparkles,
  ShieldCheck,
  Coins,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Camera,
  QrCode,
  FileCheck2,
} from "lucide-react";
import { DEMO_EVENT } from "@/lib/demoData";
import {
  DEPLOYMENT_META,
  FUJI_CHAIN_ID,
  IS_FUJI_DEPLOYED,
  TRAMA_CREDENTIALS_ADDRESS,
  TRAMA_DEMO_USD_ADDRESS,
  TRAMA_TICKETS_ADDRESS,
  explorerAddressUrl,
  explorerTxUrl,
  requestSwitchToFuji,
} from "@/lib/contracts/client";
import { TRAMA_TICKETS_ABI } from "@/lib/contracts/abis";
import { useTramaTx } from "@/hooks/useTramaTx";
import { TxFeedbackBanner } from "@/components/TxFeedbackBanner";
import { StatusPill } from "@/components/StatusPill";

export default function HomePage() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { connect, connectors } = useConnect();
  const tx = useTramaTx();

  const wrongNetwork = isConnected && chainId !== FUJI_CHAIN_ID;

  const handleClaimTicket = async (tier: 0 | 1) => {
    if (!isConnected) {
      if (connectors[0]) connect({ connector: connectors[0] });
      return;
    }
    if (wrongNetwork) {
      await requestSwitchToFuji();
      return;
    }
    if (!IS_FUJI_DEPLOYED) {
      return;
    }

    await tx.execute(
      {
        address: TRAMA_TICKETS_ADDRESS,
        abi: TRAMA_TICKETS_ABI,
        functionName: "claimTicket",
        args: [tier],
        value: 0n,
        chainId: FUJI_CHAIN_ID,
      },
      tier === 1
        ? "Tu entrada VIP está lista. Presenta tu QR en puerta para activar tu recepción preferencial."
        : "Tu entrada está lista. Consulta tu QR y estado verificable en Mi Entrada."
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-16 px-4 py-10 sm:py-14">
      {/* Portada Principal con Branding Aprobado */}
      <section className="grid items-center gap-10 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusPill variant="mint" label="Experiencias y trayectoria verificables" />
            <StatusPill variant="gold" label="Tu participación deja huella." />
          </div>

          <h1 className="font-heading text-4xl font-bold leading-[1.08] text-[#F5F7FB] sm:text-5xl lg:text-[3.35rem]">
            Accede a eventos, acredita tu trabajo y construye tu trayectoria.
          </h1>

          <p className="max-w-2xl text-base leading-relaxed text-[#9AA6BD] sm:text-lg">
            <strong className="text-[#F5F7FB]">TRAMA</strong> conecta entradas coleccionables,
            experiencias acreditadas, contribuciones profesionales y pagos automáticos sobre{" "}
            <strong className="text-[#F5F7FB]">Avalanche Fuji C-Chain</strong>. Sin evidencias
            dispersas: cada acceso, trabajo aprobado y pago liquidado conserva emisor identificable y
            verificación pública.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <a
              href="#entradas"
              className="inline-flex items-center gap-2 rounded-xl bg-[#6D4AFF] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5c37f2]"
            >
              <Ticket className="h-4 w-4" />
              <span>Obtener entrada de demostración</span>
            </a>
            <Link
              href="/trabajo"
              className="inline-flex items-center gap-2 rounded-xl border border-[#9AA6BD]/25 bg-[#121A30] px-5 py-3 text-sm font-semibold text-[#F5F7FB] transition hover:border-[#42E8B4]/50 hover:bg-[#182341]"
            >
              <Camera className="h-4 w-4 text-[#42E8B4]" />
              <span>Recorrido Colaborador y Pago Automático</span>
            </Link>
            <Link
              href="/perfil"
              className="inline-flex items-center gap-2 rounded-xl border border-[#9AA6BD]/20 px-4 py-3 text-sm font-medium text-[#9AA6BD] transition hover:text-[#F5F7FB]"
            >
              <span>Consultar perfil público (sin wallet)</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] shadow-2xl">
            <div className="relative h-64 w-full sm:h-72">
              <Image
                src={DEMO_EVENT.heroImage}
                alt="Escenario en vivo del Encuentro TRAMA"
                fill
                className="object-cover"
                priority
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1020] via-[#0B1020]/35 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
                <StatusPill variant="gold" label="Evento único de demostración" />
                <span className="rounded-lg bg-[#0B1020]/85 px-2.5 py-1 font-mono text-xs text-[#F5F7FB]">
                  {DEMO_EVENT.code}
                </span>
              </div>
            </div>
            <div className="space-y-3 p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#42E8B4]">
                {DEMO_EVENT.organizer}
              </p>
              <h2 className="font-heading text-xl font-bold text-[#F5F7FB]">
                {DEMO_EVENT.title}
              </h2>
              <p className="text-sm text-[#9AA6BD]">
                {DEMO_EVENT.dateLabel} · {DEMO_EVENT.venue}
              </p>
              <p className="rounded-xl border border-[#9AA6BD]/15 bg-[#0B1020]/60 p-3 text-xs text-[#9AA6BD]">
                Datos sintéticos creados para la demostración del MVP. Ningún dato personal sensible
                ni archivo privado se almacena en la blockchain.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Los 4 actores conectados */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            icon: <QrCode className="h-5 w-5 text-[#6D4AFF]" />,
            role: "Asistente",
            desc: "Obtiene su entrada General o VIP, presenta su QR de uso único y colecciona sellos de experiencias vividas.",
          },
          {
            icon: <Camera className="h-5 w-5 text-[#42E8B4]" />,
            role: "Colaborador profesional",
            desc: "Acepta condiciones, entrega referencia de evidencia, recibe pago automático al aprobarse y suma una acreditación Soulbound.",
          },
          {
            icon: <ShieldCheck className="h-5 w-5 text-[#F4C56A]" />,
            role: "Organización",
            desc: "Autoriza operadores y responsables, atiende llegadas VIP, reserva fondos por trabajo y responde por las acreditaciones emitidas.",
          },
          {
            icon: <FileCheck2 className="h-5 w-5 text-[#42E8B4]" />,
            role: "Futuro contratante",
            desc: "Verifica sin conectar wallet qué función cumplió una persona, en qué evento, quién confirmó el trabajo y si sigue vigente.",
          },
        ].map((card) => (
          <div
            key={card.role}
            className="rounded-2xl border border-[#9AA6BD]/15 bg-[#121A30] p-5 space-y-2.5"
          >
            <div className="inline-flex rounded-xl bg-[#0B1020] p-2.5">{card.icon}</div>
            <h3 className="font-heading text-base font-bold text-[#F5F7FB]">{card.role}</h3>
            <p className="text-sm leading-relaxed text-[#9AA6BD]">{card.desc}</p>
          </div>
        ))}
      </section>

      {/* Selección de Entrada — Recorrido A */}
      <section id="entradas" className="space-y-6 scroll-mt-24">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#42E8B4]">
              Recorrido A · Asistente y Experiencias
            </p>
            <h2 className="font-heading text-2xl font-bold text-[#F5F7FB] sm:text-3xl">
              Selecciona tu entrada para el evento de demostración
            </h2>
            <p className="text-sm text-[#9AA6BD]">
              Emisión gratuita de demostración en Avalanche Fuji Testnet (únicamente requiere saldo
              mínimo de gas AVAX de prueba).
            </p>
          </div>
          <Link
            href="/mi-entrada"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#42E8B4] hover:underline"
          >
            <span>Ir a Mi Entrada y QR</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <TxFeedbackBanner
          status={tx.status}
          message={tx.message}
          txHash={tx.txHash}
          onDismiss={tx.reset}
        />

        {tx.status === "confirmed" && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#42E8B4]/45 bg-[#42E8B4]/10 p-4">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-[#42E8B4]" />
              <span className="text-sm font-semibold text-[#F5F7FB]">
                Tu entrada está lista en tu wallet conectada ({address?.slice(0, 6)}...
                {address?.slice(-4)}).
              </span>
            </div>
            <Link
              href="/mi-entrada"
              className="inline-flex items-center gap-2 rounded-xl bg-[#6D4AFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5c37f2]"
            >
              <span>Ver mi entrada y código QR</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        {!IS_FUJI_DEPLOYED && (
          <div className="rounded-2xl border border-[#F4C56A]/45 bg-[#121A30] p-4 text-sm text-[#F5F7FB]">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#F4C56A]" />
              <div className="space-y-1">
                <p className="font-semibold text-[#F4C56A]">
                  Estado actual: Contratos implementados y probados localmente · Pendiente despliegue en Fuji
                </p>
                <p className="text-xs text-[#9AA6BD]">
                  En cuanto se configure una cuenta con AVAX de prueba en{" "}
                  <code className="text-[#F5F7FB]">contracts/.env</code> y se ejecute{" "}
                  <code className="text-[#F5F7FB]">pnpm contracts:deploy:fuji</code>, la emisión
                  interactiva en Fuji quedará habilitada automáticamente.
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          {DEMO_EVENT.tiers.map((tier) => (
            <div
              key={tier.id}
              className={`flex flex-col justify-between rounded-3xl border p-6 sm:p-7 transition ${
                tier.vip
                  ? "border-[#F4C56A]/45 bg-gradient-to-b from-[#182341] to-[#121A30]"
                  : "border-[#9AA6BD]/20 bg-[#121A30]"
              }`}
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusPill
                    variant={tier.vip ? "gold" : "neutral"}
                    label={tier.badge}
                  />
                  <span className="font-heading text-lg font-bold text-[#F5F7FB]">
                    {tier.priceLabel}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h3 className="font-heading text-2xl font-bold text-[#F5F7FB] flex items-center gap-2">
                    <span>{tier.name}</span>
                    {tier.vip && <Sparkles className="h-5 w-5 text-[#F4C56A]" />}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#9AA6BD]">{tier.summary}</p>
                </div>

                <ul className="space-y-2.5 pt-2">
                  {tier.perks.map((perk) => (
                    <li key={perk} className="flex items-start gap-2.5 text-sm text-[#F5F7FB]/90">
                      <CheckCircle2
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          tier.vip ? "text-[#F4C56A]" : "text-[#42E8B4]"
                        }`}
                      />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7 space-y-2.5 border-t border-[#9AA6BD]/15 pt-5">
                <button
                  type="button"
                  disabled={tx.isBusy || !IS_FUJI_DEPLOYED}
                  onClick={() => handleClaimTicket(tier.id)}
                  className="w-full rounded-xl bg-[#6D4AFF] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5c37f2] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {!isConnected
                    ? "Conectar wallet para obtener entrada"
                    : wrongNetwork
                    ? "Cambiar a Avalanche Fuji para continuar"
                    : tx.isBusy
                    ? "Procesando emisión..."
                    : `Obtener ${tier.name} (Demo gratuita Fuji)`}
                </button>
                <p className="text-center text-[11px] text-[#9AA6BD]">
                  Emisión de demostración sin cobro de entrada · Se registra NFT ERC-721 real en Fuji
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Acceso rápido al Recorrido B y Estado de Contratos / Evidencia */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 sm:p-8 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill variant="mint" label="Recorrido B · Trayectoria y Pago Automático" />
          </div>
          <h2 className="font-heading text-2xl font-bold text-[#F5F7FB]">
            Caso Fotógrafa Oficial: trabajo aprobado y liquidación atómica
          </h2>
          <p className="text-sm leading-relaxed text-[#9AA6BD]">
            La organización registra el acuerdo y reserva los fondos en el contrato inteligente. La
            colaboradora acepta condiciones y presenta su referencia de evidencia. Cuando un
            responsable autorizado aprueba la entrega, el contrato ejecuta en{" "}
            <strong className="text-[#F5F7FB]">una sola transacción atómica</strong> la emisión de su{" "}
            <strong className="text-[#F5F7FB]">Acreditación Profesional Soulbound (EIP-5192)</strong>{" "}
            y la liberación del pago acordado, reutilizable para sonidistas, iluminadores, artistas y
            productores.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/organizador"
              className="inline-flex items-center gap-2 rounded-xl bg-[#6D4AFF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5c37f2]"
            >
              <Coins className="h-4 w-4" />
              <span>Registrar trabajo o validar QR</span>
            </Link>
            <Link
              href="/trabajo"
              className="inline-flex items-center gap-2 rounded-xl border border-[#9AA6BD]/25 bg-[#0B1020] px-4 py-2.5 text-sm font-semibold text-[#F5F7FB] hover:border-[#42E8B4]/50"
            >
              <span>Abrir Ficha de Trabajo</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 sm:p-8 lg:col-span-5 space-y-4">
          <h3 className="font-heading text-lg font-bold text-[#F5F7FB]">
            Estado verificable en Avalanche Fuji
          </h3>
          <div className="space-y-3 text-xs">
            {[
              { name: "TramaTickets (ERC-721)", addr: TRAMA_TICKETS_ADDRESS },
              {
                name: "TramaCredentialsAndEscrow (EIP-5192 + Escrow)",
                addr: TRAMA_CREDENTIALS_ADDRESS,
              },
              { name: "TramaDemoUSD (ERC-20 Testnet)", addr: TRAMA_DEMO_USD_ADDRESS },
            ].map((item) => {
              const deployed = item.addr !== "0x0000000000000000000000000000000000000000";
              return (
                <div
                  key={item.name}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#9AA6BD]/15 bg-[#0B1020]/70 p-3"
                >
                  <div>
                    <p className="font-semibold text-[#F5F7FB]">{item.name}</p>
                    <p className="font-mono text-[11px] text-[#9AA6BD]">
                      {deployed ? `${item.addr.slice(0, 10)}...${item.addr.slice(-6)}` : "Pendiente despliegue Fuji"}
                    </p>
                  </div>
                  {deployed ? (
                    <a
                      href={explorerAddressUrl(item.addr)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#42E8B4] hover:underline"
                    >
                      <span>Snowtrace</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <span className="rounded-full bg-[#182341] px-2.5 py-1 text-[10px] text-[#9AA6BD]">
                      Test local OK
                    </span>
                  )}
                </div>
              );
            })}

            {DEPLOYMENT_META.demoEvidence && (
              <div className="rounded-xl border border-[#42E8B4]/35 bg-[#42E8B4]/10 p-3 space-y-1.5">
                <p className="font-semibold text-[#42E8B4]">
                  Transacciones reales de demostración verificadas en Fuji
                </p>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(
                    (DEPLOYMENT_META.demoEvidence as { transactions: Record<string, string> })
                      .transactions
                  ).map(([label, hash]) => (
                    <a
                      key={label}
                      href={explorerTxUrl(hash)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0B1020] px-2 py-1 text-[11px] text-[#F5F7FB] hover:text-[#42E8B4]"
                    >
                      <span>{label}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
