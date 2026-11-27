"use client";

import { Suspense, useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAccount } from "wagmi";
import { QRCodeSVG } from "qrcode.react";
import {
  Ticket,
  Sparkles,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Search,
  Lock,
} from "lucide-react";
import {
  FUJI_CHAIN_ID,
  IS_FUJI_DEPLOYED,
  TRAMA_TICKETS_ADDRESS,
  explorerTxUrl,
  fujiPublicClient,
  resolveBlockTxHash,
  shortAddress,
} from "@/lib/contracts/client";
import { TRAMA_TICKETS_ABI } from "@/lib/contracts/abis";
import { StatusPill } from "@/components/StatusPill";
import { DEMO_EVENT } from "@/lib/demoData";

interface TicketViewItem {
  ticketId: number;
  owner: string;
  tier: number;
  isDemoFreeEmission: boolean;
  checkedIn: boolean;
  mintedAt: number;
  mintBlock: bigint;
  checkedInAt: number;
  checkInBlock: bigint;
  checkedInBy: string;
  vipAttended: boolean;
  vipAttentionNote: string;
  experiencesCount: number;
  mintTxHash: string | null;
  checkInTxHash: string | null;
  stamps: Array<{
    experienceId: number;
    title: string;
    description: string;
    vipOnly: boolean;
    completed: boolean;
    completedAt: number;
    operator: string;
    txHash: string | null;
  }>;
}

function MiEntradaContent() {
  const searchParams = useSearchParams();
  const queryTicketId = searchParams.get("ticket");
  const { address, isConnected } = useAccount();

  const [tickets, setTickets] = useState<TicketViewItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(
    queryTicketId ? Number(queryTicketId) : null
  );
  const [lookupInput, setLookupInput] = useState(queryTicketId || "");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTickets = useCallback(
    async (explicitTicketId?: number) => {
      if (!IS_FUJI_DEPLOYED) return;
      setLoading(true);
      setErrorMsg(null);

      try {
        const experiences = await fujiPublicClient.readContract({
          address: TRAMA_TICKETS_ADDRESS,
          abi: TRAMA_TICKETS_ABI,
          functionName: "getExperiences",
        });

        let ticketIds: bigint[] = [];
        if (explicitTicketId && explicitTicketId > 0) {
          ticketIds = [BigInt(explicitTicketId)];
        } else if (address) {
          const owned = await fujiPublicClient.readContract({
            address: TRAMA_TICKETS_ADDRESS,
            abi: TRAMA_TICKETS_ABI,
            functionName: "getTicketsOfOwner",
            args: [address],
          });
          ticketIds = owned.map((t) => t.ticketId);
        }

        const detailed: TicketViewItem[] = await Promise.all(
          ticketIds.map(async (id) => {
            const [t, rawStamps] = await fujiPublicClient.readContract({
              address: TRAMA_TICKETS_ADDRESS,
              abi: TRAMA_TICKETS_ABI,
              functionName: "getTicketWithStamps",
              args: [id],
            });

            const [mintTxHash, checkInTxHash] = await Promise.all([
              resolveBlockTxHash(TRAMA_TICKETS_ADDRESS, t.mintBlock),
              t.checkedIn
                ? resolveBlockTxHash(TRAMA_TICKETS_ADDRESS, t.checkInBlock)
                : Promise.resolve(null),
            ]);

            const stamps = await Promise.all(
              experiences.map(async (exp, idx) => {
                const st = rawStamps[idx];
                const txHash =
                  st?.completed && st.txBlock > 0n
                    ? await resolveBlockTxHash(TRAMA_TICKETS_ADDRESS, st.txBlock)
                    : null;
                return {
                  experienceId: Number(exp.id),
                  title: exp.title,
                  description: exp.description,
                  vipOnly: exp.vipOnly,
                  completed: Boolean(st?.completed),
                  completedAt: Number(st?.completedAt ?? 0n),
                  operator: st?.operator ?? "",
                  txHash,
                };
              })
            );

            return {
              ticketId: Number(t.ticketId),
              owner: t.owner,
              tier: Number(t.tier),
              isDemoFreeEmission: t.isDemoFreeEmission,
              checkedIn: t.checkedIn,
              mintedAt: Number(t.mintedAt),
              mintBlock: t.mintBlock,
              checkedInAt: Number(t.checkedInAt),
              checkInBlock: t.checkInBlock,
              checkedInBy: t.checkedInBy,
              vipAttended: t.vipAttended,
              vipAttentionNote: t.vipAttentionNote,
              experiencesCount: Number(t.experiencesCount),
              mintTxHash,
              checkInTxHash,
              stamps,
            };
          })
        );

        setTickets(detailed);
        if (detailed.length > 0 && !selectedId) {
          setSelectedId(detailed[detailed.length - 1].ticketId);
        } else if (explicitTicketId) {
          setSelectedId(explicitTicketId);
        }
      } catch {
        setErrorMsg(
          "No se encontró esa entrada en Avalanche Fuji o aún no ha sido emitida."
        );
      } finally {
        setLoading(false);
      }
    },
    [address, selectedId]
  );

  useEffect(() => {
    if (queryTicketId && Number(queryTicketId) > 0) {
      loadTickets(Number(queryTicketId));
    } else {
      loadTickets();
    }
  }, [address, queryTicketId, loadTickets]);

  const activeTicket =
    tickets.find((t) => t.ticketId === selectedId) ?? tickets[0] ?? null;

  const qrPayload = activeTicket
    ? JSON.stringify({
        protocol: "TRAMA-ACCESS-V1",
        chainId: FUJI_CHAIN_ID,
        contract: TRAMA_TICKETS_ADDRESS,
        ticketId: activeTicket.ticketId,
        tier: activeTicket.tier === 1 ? "VIP" : "GENERAL",
      })
    : "";

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#42E8B4]">
            Recorrido A · Entrada Coleccionable y Sellos
          </p>
          <h1 className="font-heading text-3xl font-bold text-[#F5F7FB]">
            Mi entrada y experiencias acreditadas
          </h1>
          <p className="text-sm text-[#9AA6BD]">
            Estado leído directamente desde Avalanche Fuji C-Chain, sincronizado entre dispositivos.
          </p>
        </div>

        {/* Consulta directa por número de entrada desde cualquier dispositivo */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const num = Number(lookupInput);
            if (num > 0) loadTickets(num);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="number"
            min={1}
            value={lookupInput}
            onChange={(e) => setLookupInput(e.target.value)}
            placeholder="Consultar entrada #ID"
            className="w-44 rounded-xl border border-[#9AA6BD]/25 bg-[#121A30] px-3.5 py-2 text-sm text-[#F5F7FB] placeholder:text-[#9AA6BD]/60 focus:border-[#6D4AFF] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!IS_FUJI_DEPLOYED || loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#182341] px-3.5 py-2 text-sm font-medium text-[#F5F7FB] hover:bg-[#6D4AFF] disabled:opacity-50"
          >
            <Search className="h-4 w-4" />
            <span>Ver</span>
          </button>
          <button
            type="button"
            onClick={() => loadTickets(selectedId ?? undefined)}
            disabled={!IS_FUJI_DEPLOYED || loading}
            title="Actualizar estado desde Fuji"
            className="rounded-xl border border-[#9AA6BD]/20 bg-[#121A30] p-2 text-[#9AA6BD] hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </form>
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-rose-400/40 bg-[#121A30] p-4 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {!IS_FUJI_DEPLOYED ? (
        <div className="rounded-3xl border border-[#F4C56A]/40 bg-[#121A30] p-8 space-y-4">
          <StatusPill
            variant="gold"
            label="Vista previa sintética · Pendiente despliegue en Fuji"
          />
          <h2 className="font-heading text-2xl font-bold text-[#F5F7FB]">
            Estructura lista para mostrar QR verificable y sellos on-chain
          </h2>
          <p className="max-w-2xl text-sm text-[#9AA6BD]">
            Una vez desplegado <code className="text-[#F5F7FB]">TramaTickets</code> en Avalanche Fuji
            C-Chain, aquí verás tus entradas emitidas, el código QR verificable por el operador y los
            sellos de experiencias realizadas con enlace directo a Snowtrace.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-[#6D4AFF] px-4 py-2.5 text-sm font-semibold text-white"
          >
            <span>Volver al Evento</span>
          </Link>
        </div>
      ) : tickets.length === 0 ? (
        <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-8 text-center space-y-4">
          <Ticket className="mx-auto h-10 w-10 text-[#6D4AFF]" />
          <h2 className="font-heading text-xl font-bold text-[#F5F7FB]">
            {isConnected
              ? "Aún no tienes entradas emitidas en esta wallet"
              : "Conecta tu wallet o consulta un número de entrada"}
          </h2>
          <p className="mx-auto max-w-md text-sm text-[#9AA6BD]">
            Obtén una entrada General o VIP gratuita de demostración en la portada del evento para
            generar tu coleccionable verificable y tu código QR.
          </p>
          <Link
            href="/#entradas"
            className="inline-flex items-center gap-2 rounded-xl bg-[#6D4AFF] px-5 py-3 text-sm font-semibold text-white hover:bg-[#5c37f2]"
          >
            <span>Obtener entrada en Fuji</span>
          </Link>
        </div>
      ) : (
        <>
          {/* Selector si el usuario tiene más de una entrada */}
          {tickets.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {tickets.map((t) => (
                <button
                  key={t.ticketId}
                  type="button"
                  onClick={() => setSelectedId(t.ticketId)}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                    activeTicket?.ticketId === t.ticketId
                      ? "bg-[#6D4AFF] text-white"
                      : "border border-[#9AA6BD]/20 bg-[#121A30] text-[#9AA6BD] hover:text-white"
                  }`}
                >
                  Entrada #{t.ticketId} · {t.tier === 1 ? "VIP" : "General"}
                </button>
              ))}
            </div>
          )}

          {activeTicket && (
            <div className="grid gap-8 lg:grid-cols-12">
              {/* Tarjeta principal con QR e identificación de entrada */}
              <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 sm:p-8 lg:col-span-5 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusPill
                    variant={activeTicket.tier === 1 ? "gold" : "violet"}
                    label={
                      activeTicket.tier === 1
                        ? `Entrada VIP #${activeTicket.ticketId}`
                        : `Entrada General #${activeTicket.ticketId}`
                    }
                  />
                  <StatusPill
                    variant={activeTicket.checkedIn ? "mint" : "neutral"}
                    label={
                      activeTicket.checkedIn
                        ? "Ingreso acreditado"
                        : "Tu entrada está lista"
                    }
                  />
                </div>

                <div>
                  <h2 className="font-heading text-xl font-bold text-[#F5F7FB]">
                    {DEMO_EVENT.title}
                  </h2>
                  <p className="mt-1 text-xs text-[#9AA6BD]">
                    Emisor: {DEMO_EVENT.organizer}
                  </p>
                </div>

                {/* Código QR real */}
                <div className="flex flex-col items-center rounded-2xl bg-[#F5F7FB] p-5 text-[#0B1020]">
                  <QRCodeSVG
                    value={qrPayload}
                    size={196}
                    bgColor="#F5F7FB"
                    fgColor="#0B1020"
                    level="M"
                  />
                  <p className="mt-3 font-mono text-xs font-semibold">
                    TRMPASS #{activeTicket.ticketId} ·{" "}
                    {activeTicket.tier === 1 ? "VIP" : "GENERAL"}
                  </p>
                  <p className="mt-1 text-center text-[11px] text-[#0B1020]/75">
                    El QR únicamente identifica la entrada. Los permisos del operador y el estado del
                    contrato en Fuji determinan si el acceso procede.
                  </p>
                </div>

                {activeTicket.isDemoFreeEmission && (
                  <div className="rounded-xl border border-[#F4C56A]/35 bg-[#F4C56A]/10 px-3.5 py-2.5 text-xs text-[#F4C56A]">
                    Modalidad identificada: Emisión gratuita de demostración en Avalanche Fuji Testnet.
                  </div>
                )}

                <div className="space-y-2 border-t border-[#9AA6BD]/15 pt-4 text-xs text-[#9AA6BD]">
                  <div className="flex justify-between">
                    <span>Titular actual:</span>
                    <span className="font-mono text-[#F5F7FB]">
                      {shortAddress(activeTicket.owner)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Operador validador de ingreso:</span>
                    <span className="font-mono text-[#F5F7FB]">
                      {activeTicket.checkedIn
                        ? shortAddress(activeTicket.checkedInBy)
                        : "Pendiente en puerta"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 pt-2">
                    {activeTicket.mintTxHash && (
                      <a
                        href={explorerTxUrl(activeTicket.mintTxHash)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#42E8B4] hover:underline"
                      >
                        <span>Tx de emisión</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {activeTicket.checkInTxHash && (
                      <a
                        href={explorerTxUrl(activeTicket.checkInTxHash)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#42E8B4] hover:underline"
                      >
                        <span>Tx de ingreso</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <Link
                      href={`/organizador?scanTicket=${activeTicket.ticketId}`}
                      className="inline-flex items-center gap-1 font-semibold text-[#F4C56A] hover:underline"
                    >
                      <span>Abrir en lector del operador →</span>
                    </Link>
                  </div>
                </div>
              </div>

              {/* Coleccionable y Sellos de Experiencias */}
              <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 sm:p-8 lg:col-span-7 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-heading text-2xl font-bold text-[#F5F7FB]">
                      Sellos de experiencias en tu coleccionable
                    </h2>
                    <p className="text-sm text-[#9AA6BD]">
                      Solo aparecen acreditadas las experiencias efectivamente validadas por un
                      operador autorizado.
                    </p>
                  </div>
                  <StatusPill
                    variant="mint"
                    label={`${activeTicket.experiencesCount} de ${activeTicket.stamps.length} acreditadas`}
                  />
                </div>

                {activeTicket.vipAttended && (
                  <div className="rounded-2xl border border-[#F4C56A]/45 bg-[#F4C56A]/10 p-4 text-sm">
                    <div className="flex items-center gap-2 font-semibold text-[#F4C56A]">
                      <Sparkles className="h-4 w-4" />
                      <span>Llegada VIP atendida por el equipo anfitrión</span>
                    </div>
                    {activeTicket.vipAttentionNote && (
                      <p className="mt-1 text-xs text-[#F5F7FB]/90">
                        Nota de recepción: {activeTicket.vipAttentionNote}
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-4">
                  {activeTicket.stamps.map((stamp) => {
                    const lockedForGeneral = stamp.vipOnly && activeTicket.tier !== 1;
                    return (
                      <div
                        key={stamp.experienceId}
                        className={`rounded-2xl border p-5 transition ${
                          stamp.completed
                            ? "border-[#42E8B4]/50 bg-[#0B1020]/75"
                            : "border-[#9AA6BD]/15 bg-[#0B1020]/40"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-heading text-base font-bold text-[#F5F7FB]">
                                {stamp.title}
                              </h3>
                              {stamp.vipOnly ? (
                                <StatusPill variant="gold" label="Exclusiva VIP" />
                              ) : (
                                <StatusPill variant="neutral" label="Acceso General y VIP" />
                              )}
                            </div>
                            <p className="text-sm text-[#9AA6BD]">{stamp.description}</p>
                          </div>

                          <div>
                            {stamp.completed ? (
                              <StatusPill variant="mint" label="Experiencia acreditada" />
                            ) : lockedForGeneral ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#9AA6BD]/25 px-3 py-1 text-xs text-[#9AA6BD]">
                                <Lock className="h-3.5 w-3.5" />
                                <span>Requiere VIP</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#9AA6BD]/25 px-3 py-1 text-xs text-[#9AA6BD]">
                                <Clock className="h-3.5 w-3.5" />
                                <span>Sin realizar aún</span>
                              </span>
                            )}
                          </div>
                        </div>

                        {stamp.completed && (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#9AA6BD]/15 pt-3 text-xs text-[#9AA6BD]">
                            <span className="inline-flex items-center gap-1.5 text-[#42E8B4]">
                              <ShieldCheck className="h-4 w-4" />
                              Confirmado por operador {shortAddress(stamp.operator)} ·{" "}
                              {new Date(stamp.completedAt * 1000).toLocaleString("es-CL")}
                            </span>
                            {stamp.txHash && (
                              <a
                                href={explorerTxUrl(stamp.txHash)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-[#42E8B4] hover:underline"
                              >
                                <span>Ver sello en Snowtrace</span>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function MiEntradaPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-[#9AA6BD]">
          Cargando estado de tu entrada en Avalanche Fuji...
        </div>
      }
    >
      <MiEntradaContent />
    </Suspense>
  );
}
