"use client";

import Image from "next/image";
import Link from "next/link";
import { useAccount, useChainId } from "wagmi";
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
  FileCheck2,
  Building2,
  Users,
} from "lucide-react";
import { DEMO_EVENT, WORK_ROLE_PRESETS } from "@/lib/demoData";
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
  const tx = useTramaTx();

  const wrongNetwork = isConnected && chainId !== FUJI_CHAIN_ID;

  const handleClaimTicket = async (tier: 0 | 1) => {
    if (!isConnected) {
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
      {/* Portada centrada en el negocio principal: Colaboradores, Trayectoria Acreditada y Pagos */}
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
            <strong className="text-[#F5F7FB]">TRAMA</strong> permite a productoras y organizaciones
            gestionar colaboradores profesionales con permisos aislados por organización, emitir{" "}
            <strong className="text-[#F5F7FB]">acreditaciones Soulbound verificables</strong> y{" "}
            <strong className="text-[#F5F7FB]">liberar pagos automáticos al aprobar cada entrega</strong>
            , integrando en el mismo evento entradas coleccionables y experiencias VIP sobre{" "}
            <strong className="text-[#F5F7FB]">Avalanche Fuji C-Chain</strong>.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/organizador"
              className="inline-flex items-center gap-2 rounded-xl bg-[#6D4AFF] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5c37f2]"
            >
              <Coins className="h-4 w-4" />
              <span>Gestionar colaboradores y pagos</span>
            </Link>
            <Link
              href="/trabajo"
              className="inline-flex items-center gap-2 rounded-xl border border-[#42E8B4]/45 bg-[#121A30] px-5 py-3 text-sm font-semibold text-[#F5F7FB] transition hover:bg-[#182341]"
            >
              <Camera className="h-4 w-4 text-[#42E8B4]" />
              <span>Abrir ficha de trabajo y aprobación</span>
            </Link>
            <Link
              href="/perfil"
              className="inline-flex items-center gap-2 rounded-xl border border-[#9AA6BD]/20 px-4 py-3 text-sm font-medium text-[#9AA6BD] transition hover:text-[#F5F7FB]"
            >
              <span>Verificar trayectoria pública (sin wallet)</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] shadow-2xl">
            <div className="relative h-64 w-full sm:h-72">
              <Image
                src={DEMO_EVENT.photographerImage}
                alt="Cobertura profesional en vivo — Caso Fotógrafa Oficial TRAMA"
                fill
                className="object-cover"
                priority
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1020] via-[#0B1020]/35 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
                <StatusPill variant="mint" label="Trabajo aprobado · Pago confirmado" />
                <span className="rounded-lg bg-[#0B1020]/85 px-2.5 py-1 font-mono text-xs text-[#F5F7FB]">
                  {DEMO_EVENT.code}
                </span>
              </div>
            </div>
            <div className="space-y-3 p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#42E8B4]">
                Caso central MVP · Colaboradores de Eventos
              </p>
              <h2 className="font-heading text-xl font-bold text-[#F5F7FB]">
                De acuerdos dispersos a trayectoria verificable y liquidación atómica
              </h2>
              <p className="text-sm text-[#9AA6BD]">
                Fotógrafos, sonidistas, iluminadores, productores y artistas reciben en una sola
                aprobación su acreditación intransferible y el pago reservado en custodia.
              </p>
              <Link
                href="/prueba-guiada"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F4C56A] hover:underline"
              >
                <span>Ir a la guía de prueba manual con 2 billeteras (Organización + Colaborador)</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* BLOQUE PRINCIPAL DE NEGOCIO: Flujo Colaborador + Aislamiento por Organización + Pago Automático */}
      <section className="rounded-3xl border border-[#42E8B4]/25 bg-[#121A30] p-6 sm:p-10 space-y-8">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#42E8B4]">
              Núcleo del Producto · Recorrido Profesional Reutilizable
            </p>
            <h2 className="font-heading text-2xl font-bold text-[#F5F7FB] sm:text-3xl">
              Cómo funciona la acreditación profesional y el pago automático
            </h2>
            <p className="max-w-3xl text-sm text-[#9AA6BD]">
              Cada organización opera en un espacio de permisos aislado en contrato inteligente:
              ninguna productora puede modificar condiciones, aprobar entregas ni revocar
              acreditaciones de otra organización.
            </p>
          </div>
          <Link
            href="/organizador"
            className="inline-flex items-center gap-2 self-start rounded-xl bg-[#6D4AFF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#5c37f2]"
          >
            <Building2 className="h-4 w-4" />
            <span>Registrar organización o acuerdo</span>
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: "1. Acuerdo y Reserva",
              icon: <Building2 className="h-5 w-5 text-[#6D4AFF]" />,
              desc: "La organización registra función, colaborador, monto y activo (AVAX o stablecoin) y reserva los fondos en el contrato.",
            },
            {
              step: "2. Aceptación y Entrega",
              icon: <Camera className="h-5 w-5 text-[#42E8B4]" />,
              desc: "El colaborador acepta la versión vigente de condiciones (cualquier cambio exige nueva firma) y envía su referencia de evidencia.",
            },
            {
              step: "3. Aprobación Atómica",
              icon: <Coins className="h-5 w-5 text-[#F4C56A]" />,
              desc: "Un responsable autorizado por esa organización aprueba el trabajo: el contrato emite la acreditación Soulbound y libera el pago en una sola transacción.",
            },
            {
              step: "4. Trayectoria Pública",
              icon: <FileCheck2 className="h-5 w-5 text-[#42E8B4]" />,
              desc: "Futuros contratantes verifican sin wallet el rol, evento, organización emisora, evidencia e historial (incluso ante revocaciones con motivo).",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-[#9AA6BD]/15 bg-[#0B1020]/75 p-5 space-y-2.5"
            >
              <div className="inline-flex rounded-xl bg-[#121A30] p-2.5">{item.icon}</div>
              <h3 className="font-heading text-base font-bold text-[#F5F7FB]">{item.step}</h3>
              <p className="text-xs leading-relaxed text-[#9AA6BD]">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* Roles profesionales reutilizables */}
        <div className="border-t border-[#9AA6BD]/15 pt-6 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9AA6BD]">
            <Users className="h-4 w-4 text-[#42E8B4]" />
            <span>Roles listos para demostrar sobre el mismo modelo contractual (datos sintéticos)</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {WORK_ROLE_PRESETS.map((role) => (
              <div
                key={role.id}
                className="rounded-2xl border border-[#9AA6BD]/15 bg-[#0B1020]/50 p-4 space-y-1.5"
              >
                <p className="font-heading text-sm font-bold text-[#F5F7FB]">{role.roleName}</p>
                <p className="text-xs text-[#9AA6BD] line-clamp-2">{role.conditionsSummary}</p>
                <p className="pt-1 font-mono text-[11px] text-[#42E8B4]">
                  Ref. demo: {role.suggestedAvax} AVAX / {role.suggestedDemoUsd} tUSD
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* RECORRIDO COMPLEMENTARIO CONSERVADO: Entradas Coleccionables y Experiencias VIP */}
      <section id="entradas" className="space-y-6 scroll-mt-24">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#F4C56A]">
              Experiencia del Asistente en el Mismo Evento · Entradas y Beneficios VIP
            </p>
            <h2 className="font-heading text-2xl font-bold text-[#F5F7FB] sm:text-3xl">
              {DEMO_EVENT.title} — Selección de entrada
            </h2>
            <p className="text-sm text-[#9AA6BD]">
              Emisión gratuita de demostración en Avalanche Fuji Testnet. Conecta accesos únicos,
              alertas de llegada VIP en sala y sellos verificables de experiencias realizadas.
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
                  Estado actual: Contratos implementados y probados localmente (17/17 tests) ·
                  Pendiente despliegue en Fuji
                </p>
                <p className="text-xs text-[#9AA6BD]">
                  Cuando la cuenta de despliegue reciba AVAX de prueba en Fuji y se confirme el
                  flujo seguro de conexión en Core Wallet, las direcciones y evidencias en vivo
                  quedarán activas aquí.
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
                  disabled={tx.isBusy || !IS_FUJI_DEPLOYED || !isConnected}
                  onClick={() => handleClaimTicket(tier.id)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#6D4AFF] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5c37f2] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <Ticket className="h-4 w-4" />
                  <span>
                    {!isConnected
                      ? 'Usa "Conectar wallet" en el encabezado para emitir'
                      : wrongNetwork
                      ? "Cambiar a Avalanche Fuji para continuar"
                      : tx.isBusy
                      ? "Procesando emisión..."
                      : `Obtener ${tier.name} (Demo gratuita Fuji)`}
                  </span>
                </button>
                <p className="text-center text-[11px] text-[#9AA6BD]">
                  Emisión de demostración identificada · NFT ERC-721 dinámico en Fuji
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Estado verificable de contratos */}
      <section className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-lg font-bold text-[#F5F7FB]">
            Estado técnico separado: Implementación, Pruebas Locales y Avalanche Fuji
          </h3>
          <span className="inline-flex items-center gap-1.5 text-xs text-[#42E8B4]">
            <ShieldCheck className="h-4 w-4" />
            <span>Sin datos personales sensibles en blockchain</span>
          </span>
        </div>

        <div className="grid gap-3 text-xs md:grid-cols-3">
          {[
            {
              name: "TramaCredentialsAndEscrow (Multi-Org + EIP-5192 + Escrow)",
              addr: TRAMA_CREDENTIALS_ADDRESS,
            },
            { name: "TramaTickets (ERC-721 + VIP + Sellos)", addr: TRAMA_TICKETS_ADDRESS },
            { name: "TramaDemoUSD (ERC-20 Sintético Testnet)", addr: TRAMA_DEMO_USD_ADDRESS },
          ].map((item) => {
            const deployed = item.addr !== "0x0000000000000000000000000000000000000000";
            return (
              <div
                key={item.name}
                className="flex flex-col justify-between gap-2 rounded-xl border border-[#9AA6BD]/15 bg-[#0B1020]/70 p-4"
              >
                <div>
                  <p className="font-semibold text-[#F5F7FB]">{item.name}</p>
                  <p className="mt-1 font-mono text-[11px] text-[#9AA6BD]">
                    {deployed
                      ? `${item.addr.slice(0, 10)}...${item.addr.slice(-6)}`
                      : "Implementado y probado en Hardhat · Pendiente Fuji"}
                  </p>
                </div>
                {deployed ? (
                  <a
                    href={explorerAddressUrl(item.addr)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#42E8B4] hover:underline"
                  >
                    <span>Ver en Snowtrace</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <span className="self-start rounded-full bg-[#182341] px-2.5 py-1 text-[10px] text-[#9AA6BD]">
                    17/17 tests locales OK
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {DEPLOYMENT_META.demoEvidence && (
          <div className="rounded-xl border border-[#42E8B4]/35 bg-[#42E8B4]/10 p-3 space-y-1.5 text-xs">
            <p className="font-semibold text-[#42E8B4]">
              Evidencia verificada en Avalanche Fuji (Snowtrace)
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
      </section>
    </div>
  );
}
