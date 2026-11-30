"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAccount, useChainId, useConnect } from "wagmi";
import {
  formatEther,
  formatUnits,
  isAddress,
  parseEther,
  parseUnits,
  zeroAddress,
  type Address,
} from "viem";
import {
  CheckCircle2,
  Coins,
  ExternalLink,
  FileCheck2,
  ArrowRight,
  RefreshCw,
  ShieldCheck,
  Edit3,
  Send,
} from "lucide-react";
import {
  CIRCLE_USDC_FUJI,
  FUJI_CHAIN_ID,
  IS_FUJI_DEPLOYED,
  TRAMA_CREDENTIALS_ADDRESS,
  explorerTxUrl,
  fujiPublicClient,
  requestSwitchToFuji,
  resolveBlockTxHash,
  shortAddress,
} from "@/lib/contracts/client";
import { TRAMA_CREDENTIALS_ABI, TRAMA_DEMO_USD_ABI } from "@/lib/contracts/abis";
import { WORK_ROLE_PRESETS } from "@/lib/demoData";
import { useTramaTx } from "@/hooks/useTramaTx";
import { TxFeedbackBanner } from "@/components/TxFeedbackBanner";
import { StatusPill } from "@/components/StatusPill";

interface WorkDetailView {
  workId: number;
  orgId: number;
  eventCode: string;
  eventTitle: string;
  issuerOrgName: string;
  roleName: string;
  conditionsSummary: string;
  issuer: string;
  collaborator: string;
  isPaid: boolean;
  paymentToken: Address;
  agreedAmount: bigint;
  escrowedAmount: bigint;
  termsVersion: number;
  acceptedTermsVersion: number;
  evidenceUri: string;
  status: number;
  paymentSettled: boolean;
  credentialId: number;
  approvedBy: string;
  txHashes: {
    created: string | null;
    funded: string | null;
    accepted: string | null;
    submitted: string | null;
    approved: string | null;
  };
}

function TrabajoContent() {
  const searchParams = useSearchParams();
  const queryId = searchParams.get("id");

  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { connect, connectors } = useConnect();
  const tx = useTramaTx();

  const [workIds, setWorkIds] = useState<Array<{ id: number; roleName: string }>>([]);
  const [selectedId, setSelectedId] = useState<number>(queryId ? Number(queryId) : 1);
  const [work, setWork] = useState<WorkDetailView | null>(null);
  const [evidenceInput, setEvidenceInput] = useState("");
  const [showEditTerms, setShowEditTerms] = useState(false);
  const [editCollab, setEditCollab] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editConditions, setEditConditions] = useState("");
  const [loading, setLoading] = useState(false);

  const wrongNetwork = isConnected && chainId !== FUJI_CHAIN_ID;

  const ensureWallet = async () => {
    if (!isConnected) {
      if (connectors[0]) connect({ connector: connectors[0] });
      return false;
    }
    if (wrongNetwork) {
      await requestSwitchToFuji();
      return false;
    }
    return IS_FUJI_DEPLOYED;
  };

  const loadWorks = useCallback(
    async (target = selectedId) => {
      if (!IS_FUJI_DEPLOYED) return;
      setLoading(true);
      try {
        const all = await fujiPublicClient.readContract({
          address: TRAMA_CREDENTIALS_ADDRESS,
          abi: TRAMA_CREDENTIALS_ABI,
          functionName: "getAllWorks",
        });

        const summary = all.map((w) => ({
          id: Number(w.workId),
          roleName: w.roleName,
        }));
        setWorkIds(summary);

        const chosen =
          all.find((w) => Number(w.workId) === target) ??
          all[all.length - 1] ??
          null;

        if (!chosen) {
          setWork(null);
          return;
        }

        const [created, funded, accepted, submitted, approved] = await Promise.all([
          resolveBlockTxHash(TRAMA_CREDENTIALS_ADDRESS, chosen.createdBlock),
          resolveBlockTxHash(TRAMA_CREDENTIALS_ADDRESS, chosen.fundedBlock),
          resolveBlockTxHash(TRAMA_CREDENTIALS_ADDRESS, chosen.acceptedBlock),
          resolveBlockTxHash(TRAMA_CREDENTIALS_ADDRESS, chosen.submittedBlock),
          resolveBlockTxHash(TRAMA_CREDENTIALS_ADDRESS, chosen.approvedBlock),
        ]);

        const mapped: WorkDetailView = {
          workId: Number(chosen.workId),
          orgId: Number(chosen.orgId),
          eventCode: chosen.eventCode,
          eventTitle: chosen.eventTitle,
          issuerOrgName: chosen.issuerOrgName,
          roleName: chosen.roleName,
          conditionsSummary: chosen.conditionsSummary,
          issuer: chosen.issuer,
          collaborator: chosen.collaborator,
          isPaid: chosen.isPaid,
          paymentToken: chosen.paymentToken as Address,
          agreedAmount: chosen.agreedAmount,
          escrowedAmount: chosen.escrowedAmount,
          termsVersion: Number(chosen.termsVersion),
          acceptedTermsVersion: Number(chosen.acceptedTermsVersion),
          evidenceUri: chosen.evidenceUri,
          status: Number(chosen.status),
          paymentSettled: chosen.paymentSettled,
          credentialId: Number(chosen.credentialId),
          approvedBy: chosen.approvedBy,
          txHashes: { created, funded, accepted, submitted, approved },
        };

        setWork(mapped);
        setSelectedId(mapped.workId);
        if (!evidenceInput && mapped.evidenceUri) {
          setEvidenceInput(mapped.evidenceUri);
        }
        setEditCollab(mapped.collaborator);
        setEditConditions(mapped.conditionsSummary);
        setEditAmount(
          mapped.paymentToken === zeroAddress
            ? formatEther(mapped.agreedAmount)
            : formatUnits(mapped.agreedAmount, 6)
        );
      } finally {
        setLoading(false);
      }
    },
    [selectedId, evidenceInput]
  );

  useEffect(() => {
    loadWorks(queryId ? Number(queryId) : selectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryId]);

  const formatAmount = (token: Address, amount: bigint) => {
    if (token === zeroAddress) return `${formatEther(amount)} AVAX`;
    const sym =
      token.toLowerCase() === CIRCLE_USDC_FUJI.toLowerCase() ? "USDC" : "tUSD (Demo)";
    return `${formatUnits(amount, 6)} ${sym}`;
  };

  const handleAcceptTerms = async () => {
    if (!(await ensureWallet()) || !work) return;
    await tx.execute(
      {
        address: TRAMA_CREDENTIALS_ADDRESS,
        abi: TRAMA_CREDENTIALS_ABI,
        functionName: "acceptWorkTerms",
        args: [BigInt(work.workId), work.termsVersion],
        chainId: FUJI_CHAIN_ID,
      },
      `Condiciones v${work.termsVersion} aceptadas por el colaborador. Ya puedes presentar tu entrega.`,
      () => loadWorks(work.workId)
    );
  };

  const handleSubmitEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await ensureWallet()) || !work || !evidenceInput.trim()) return;
    await tx.execute(
      {
        address: TRAMA_CREDENTIALS_ADDRESS,
        abi: TRAMA_CREDENTIALS_ABI,
        functionName: "submitWorkEvidence",
        args: [BigInt(work.workId), evidenceInput.trim()],
        chainId: FUJI_CHAIN_ID,
      },
      "Referencia de evidencia registrada en Fuji. Lista para revisión del responsable autorizado.",
      () => loadWorks(work.workId)
    );
  };

  const handleFundEscrow = async () => {
    if (!(await ensureWallet()) || !work || !address) return;
    const needed = work.agreedAmount - work.escrowedAmount;
    if (needed <= 0n) return;

    if (work.paymentToken !== zeroAddress) {
      const allowance = await fujiPublicClient.readContract({
        address: work.paymentToken,
        abi: TRAMA_DEMO_USD_ABI,
        functionName: "allowance",
        args: [address, TRAMA_CREDENTIALS_ADDRESS],
      });
      if (allowance < needed) {
        const ok = await tx.execute(
          {
            address: work.paymentToken,
            abi: TRAMA_DEMO_USD_ABI,
            functionName: "approve",
            args: [TRAMA_CREDENTIALS_ADDRESS, needed],
            chainId: FUJI_CHAIN_ID,
          },
          "Gasto de token aprobado. Ahora confirma el depósito en reserva."
        );
        if (!ok) return;
      }
    }

    await tx.execute(
      {
        address: TRAMA_CREDENTIALS_ADDRESS,
        abi: TRAMA_CREDENTIALS_ABI,
        functionName: "fundWorkEscrow",
        args: [BigInt(work.workId)],
        value: work.paymentToken === zeroAddress ? needed : 0n,
        chainId: FUJI_CHAIN_ID,
      },
      "Fondos reservados en contrato inteligente para este trabajo.",
      () => loadWorks(work.workId)
    );
  };

  const handleApproveAndPay = async () => {
    if (!(await ensureWallet()) || !work) return;
    await tx.execute(
      {
        address: TRAMA_CREDENTIALS_ADDRESS,
        abi: TRAMA_CREDENTIALS_ABI,
        functionName: "approveWork",
        args: [
          BigInt(work.workId),
          work.collaborator as Address,
          work.agreedAmount,
          work.termsVersion,
        ],
        chainId: FUJI_CHAIN_ID,
      },
      work.isPaid
        ? "Trabajo aprobado · Pago confirmado y Acreditación Profesional Soulbound emitida en una sola operación atómica."
        : "Trabajo aprobado · Acreditación Profesional Soulbound emitida.",
      () => loadWorks(work.workId)
    );
  };

  const handleUpdateTerms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await ensureWallet()) || !work || !isAddress(editCollab)) return;
    const parsedAmount = !work.isPaid
      ? 0n
      : work.paymentToken === zeroAddress
      ? parseEther(editAmount || "0")
      : parseUnits(editAmount || "0", 6);

    await tx.execute(
      {
        address: TRAMA_CREDENTIALS_ADDRESS,
        abi: TRAMA_CREDENTIALS_ABI,
        functionName: "updateWorkTerms",
        args: [
          BigInt(work.workId),
          editCollab as Address,
          work.isPaid,
          work.paymentToken,
          parsedAmount,
          editConditions,
        ],
        chainId: FUJI_CHAIN_ID,
      },
      "Condiciones actualizadas. Por seguridad, la versión anterior quedó invalidada y se requiere nueva aceptación del colaborador.",
      () => {
        setShowEditTerms(false);
        loadWorks(work.workId);
      }
    );
  };

  const termsAcceptedCurrent =
    work !== null &&
    work.acceptedTermsVersion > 0 &&
    work.acceptedTermsVersion === work.termsVersion;

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#42E8B4]">
            Recorrido B · Colaborador Profesional y Liquidación Atómica
          </p>
          <h1 className="font-heading text-3xl font-bold text-[#F5F7FB]">
            Ficha del trabajo, acreditación y pago automático
          </h1>
          <p className="text-sm text-[#9AA6BD]">
            Flujo verificable: condiciones firmadas → referencia de evidencia → aprobación de
            responsable → acreditación Soulbound + liberación de fondos reservados.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {workIds.length > 0 && (
            <select
              value={selectedId}
              onChange={(e) => {
                const next = Number(e.target.value);
                setSelectedId(next);
                loadWorks(next);
              }}
              className="rounded-xl border border-[#9AA6BD]/25 bg-[#121A30] px-3.5 py-2 text-xs font-semibold text-[#F5F7FB]"
            >
              {workIds.map((item) => (
                <option key={item.id} value={item.id}>
                  Trabajo #{item.id} · {item.roleName}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => loadWorks(selectedId)}
            disabled={!IS_FUJI_DEPLOYED || loading}
            className="rounded-xl border border-[#9AA6BD]/20 bg-[#121A30] p-2 text-[#9AA6BD] hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <TxFeedbackBanner
        status={tx.status}
        message={tx.message}
        txHash={tx.txHash}
        onDismiss={tx.reset}
      />

      {!IS_FUJI_DEPLOYED ? (
        <div className="rounded-3xl border border-[#F4C56A]/40 bg-[#121A30] p-8 space-y-4">
          <StatusPill
            variant="gold"
            label="Contratos probados localmente · Pendiente despliegue en Fuji"
          />
          <h2 className="font-heading text-2xl font-bold text-[#F5F7FB]">
            Recorrido de Reserva Atómica (Escrow) + Acreditación Soulbound listo
          </h2>
          <p className="max-w-2xl text-sm text-[#9AA6BD]">
            En cuanto se despliegue <code className="text-[#F5F7FB]">TramaCredentialsAndEscrow</code>{" "}
            en Fuji, esta vista operará en tiempo real sobre acuerdos registrados desde el Panel del
            Organizador.
          </p>
        </div>
      ) : !work ? (
        <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-8 text-center space-y-4">
          <FileCheck2 className="mx-auto h-10 w-10 text-[#42E8B4]" />
          <h2 className="font-heading text-xl font-bold text-[#F5F7FB]">
            Aún no hay acuerdos de trabajo creados en Fuji
          </h2>
          <p className="mx-auto max-w-md text-sm text-[#9AA6BD]">
            Registra el caso de la Fotógrafa Oficial (u otro rol técnico) desde el Panel del
            Organizador para recorrer la aceptación, entrega y pago automático.
          </p>
          <Link
            href="/organizador"
            className="inline-flex items-center gap-2 rounded-xl bg-[#6D4AFF] px-5 py-3 text-sm font-semibold text-white hover:bg-[#5c37f2]"
          >
            <span>Registrar trabajo en Panel del Organizador</span>
          </Link>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Detalle de Condiciones y Estado de Reserva */}
          <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 sm:p-8 lg:col-span-7 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill variant="violet" label={`Trabajo #${work.workId}`} />
                <StatusPill
                  variant={work.status === 3 ? "mint" : "neutral"}
                  label={
                    work.status === 3
                      ? "Trabajo aprobado"
                      : work.status === 2
                      ? "Evidencia presentada"
                      : termsAcceptedCurrent
                      ? `Aceptado (v${work.termsVersion})`
                      : `Esperando aceptación (v${work.termsVersion})`
                  }
                />
                {work.paymentSettled && (
                  <StatusPill variant="mint" label="Pago confirmado" />
                )}
              </div>

              {work.status < 3 && (
                <button
                  type="button"
                  onClick={() => setShowEditTerms((s) => !s)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#9AA6BD] hover:text-white"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Modificar condiciones</span>
                </button>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#42E8B4]">
                Org #{work.orgId} · {work.issuerOrgName} · {work.eventTitle}
              </p>
              <h2 className="mt-1 font-heading text-2xl font-bold text-[#F5F7FB]">
                {work.roleName}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#9AA6BD]">
                {work.conditionsSummary}
              </p>
            </div>

            {showEditTerms && work.status < 3 && (
              <form
                onSubmit={handleUpdateTerms}
                className="rounded-2xl border border-[#F4C56A]/40 bg-[#0B1020] p-4 space-y-3"
              >
                <p className="text-xs font-semibold text-[#F4C56A]">
                  Control de seguridad: cualquier modificación incrementará la versión del acuerdo a
                  v{work.termsVersion + 1} y exigirá una nueva firma de aceptación del colaborador.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={editCollab}
                    onChange={(e) => setEditCollab(e.target.value)}
                    placeholder="Billetera colaborador 0x..."
                    className="rounded-xl border border-[#9AA6BD]/25 bg-[#121A30] px-3 py-2 font-mono text-xs text-[#F5F7FB]"
                  />
                  {work.isPaid && (
                    <input
                      type="number"
                      step="any"
                      value={editAmount}
                      onChange={(e) => setEditAmount(e.target.value)}
                      placeholder="Nuevo monto"
                      className="rounded-xl border border-[#9AA6BD]/25 bg-[#121A30] px-3 py-2 text-xs text-[#F5F7FB]"
                    />
                  )}
                </div>
                <textarea
                  rows={2}
                  value={editConditions}
                  onChange={(e) => setEditConditions(e.target.value)}
                  className="w-full rounded-xl border border-[#9AA6BD]/25 bg-[#121A30] p-2.5 text-xs text-[#F5F7FB]"
                />
                <button
                  type="submit"
                  disabled={tx.isBusy}
                  className="rounded-xl bg-[#6D4AFF] px-4 py-2 text-xs font-semibold text-white"
                >
                  Guardar nueva versión (requerirá re-aceptación)
                </button>
              </form>
            )}

            {/* Flujo financiero de Reserva en Contrato */}
            <div className="rounded-2xl border border-[#9AA6BD]/15 bg-[#0B1020]/70 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F4C56A]">
                  <Coins className="h-4 w-4" />
                  <span>Mecanismo de Pago Automático (Reserva Atómica en Contrato)</span>
                </span>
                <span className="font-heading text-base font-bold text-[#F5F7FB]">
                  {work.isPaid
                    ? formatAmount(work.paymentToken, work.agreedAmount)
                    : "No remunerado"}
                </span>
              </div>

              {work.isPaid && (
                <div className="grid gap-2 text-xs sm:grid-cols-3">
                  <div className="rounded-xl border border-[#9AA6BD]/15 bg-[#121A30] p-3">
                    <p className="text-[#9AA6BD]">1. Organización</p>
                    <p className="mt-0.5 font-mono text-[#F5F7FB]">
                      {shortAddress(work.issuer)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#9AA6BD]/15 bg-[#121A30] p-3">
                    <p className="text-[#9AA6BD]">2. Reserva en contrato</p>
                    <p className="mt-0.5 font-semibold text-[#42E8B4]">
                      {work.paymentSettled
                        ? "Liberada al aprobar"
                        : formatAmount(work.paymentToken, work.escrowedAmount)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#9AA6BD]/15 bg-[#121A30] p-3">
                    <p className="text-[#9AA6BD]">3. Destino colaborador</p>
                    <p className="mt-0.5 font-mono text-[#F5F7FB]">
                      {shortAddress(work.collaborator)}
                    </p>
                  </div>
                </div>
              )}

              {work.isPaid && !work.paymentSettled && work.escrowedAmount < work.agreedAmount && (
                <button
                  type="button"
                  disabled={tx.isBusy}
                  onClick={handleFundEscrow}
                  className="w-full rounded-xl bg-[#F4C56A] px-4 py-2.5 text-xs font-semibold text-[#0B1020] hover:brightness-95"
                >
                  Reservar fondos faltantes en contrato (
                  {formatAmount(work.paymentToken, work.agreedAmount - work.escrowedAmount)})
                </button>
              )}
            </div>

            {/* Evidencia y Trazabilidad de Transacciones Reales */}
            <div className="space-y-2.5 border-t border-[#9AA6BD]/15 pt-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#9AA6BD]">Colaborador titular asignado:</span>
                <Link
                  href={`/perfil/${work.collaborator}`}
                  className="font-mono font-semibold text-[#42E8B4] hover:underline"
                >
                  {work.collaborator} →
                </Link>
              </div>

              {work.evidenceUri && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[#9AA6BD]">Referencia de evidencia entregada:</span>
                  <a
                    href={work.evidenceUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#F5F7FB] hover:text-[#42E8B4]"
                  >
                    <span className="max-w-xs truncate">{work.evidenceUri}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                {work.txHashes.created && (
                  <a
                    href={explorerTxUrl(work.txHashes.created)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0B1020] px-2.5 py-1 text-[11px] text-[#42E8B4] hover:underline"
                  >
                    <span>Tx Registro</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {work.txHashes.accepted && (
                  <a
                    href={explorerTxUrl(work.txHashes.accepted)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0B1020] px-2.5 py-1 text-[11px] text-[#42E8B4] hover:underline"
                  >
                    <span>Tx Aceptación</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {work.txHashes.submitted && (
                  <a
                    href={explorerTxUrl(work.txHashes.submitted)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0B1020] px-2.5 py-1 text-[11px] text-[#42E8B4] hover:underline"
                  >
                    <span>Tx Entrega Evidencia</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {work.txHashes.approved && (
                  <a
                    href={explorerTxUrl(work.txHashes.approved)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#42E8B4] px-2.5 py-1 text-[11px] font-semibold text-[#0B1020]"
                  >
                    <span>Tx Aprobación + Pago Atómico</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Columna de Acciones por Paso */}
          <div className="lg:col-span-5 space-y-5">
            {/* Paso 1: Aceptación del Colaborador */}
            <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-base font-bold text-[#F5F7FB]">
                  Paso 1 · Aceptar condiciones (Colaborador)
                </h3>
                {termsAcceptedCurrent && (
                  <CheckCircle2 className="h-5 w-5 text-[#42E8B4]" />
                )}
              </div>
              <p className="text-xs text-[#9AA6BD]">
                Debe firmarlo la billetera del colaborador asignado ({shortAddress(work.collaborator)}
                ). Versión actual: v{work.termsVersion}.
              </p>
              <button
                type="button"
                disabled={tx.isBusy || work.status >= 3 || termsAcceptedCurrent}
                onClick={handleAcceptTerms}
                className="w-full rounded-xl bg-[#6D4AFF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#5c37f2] disabled:opacity-45"
              >
                {termsAcceptedCurrent
                  ? `Condiciones v${work.termsVersion} ya aceptadas`
                  : `Aceptar condiciones v${work.termsVersion}`}
              </button>
            </div>

            {/* Paso 2: Entrega de Evidencia */}
            <form
              onSubmit={handleSubmitEvidence}
              className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-base font-bold text-[#F5F7FB]">
                  Paso 2 · Presentar referencia de evidencia
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setEvidenceInput(
                      `${typeof window !== "undefined" ? window.location.origin : ""}/evidencia-demo/fotografia-escenario-trabajo-${work.workId}`
                    )
                  }
                  className="text-[11px] font-semibold text-[#42E8B4] hover:underline"
                >
                  Usar entrega sintética demo
                </button>
              </div>
              <input
                type="url"
                required
                placeholder="https://..."
                value={evidenceInput}
                onChange={(e) => setEvidenceInput(e.target.value)}
                className="w-full rounded-xl border border-[#9AA6BD]/25 bg-[#0B1020] px-3.5 py-2 text-xs text-[#F5F7FB]"
              />
              <button
                type="submit"
                disabled={tx.isBusy || work.status >= 3}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#6D4AFF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#5c37f2] disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Registrar entrega en contrato</span>
              </button>
            </form>

            {/* Paso 3: Aprobación + Acreditación + Pago Automático */}
            <div className="rounded-3xl border border-[#42E8B4]/35 bg-[#121A30] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#42E8B4]" />
                <h3 className="font-heading text-base font-bold text-[#F5F7FB]">
                  Paso 3 · Aprobar trabajo y liberar pago
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-[#9AA6BD]">
                Exclusivo para responsables autorizados (<code className="text-[#F5F7FB]">APPROVER_ROLE</code>
                ). En una sola transacción confirma el trabajo, emite la{" "}
                <strong className="text-[#F5F7FB]">Acreditación Profesional Soulbound</strong> y
                transfiere automáticamente los fondos reservados al colaborador sin un segundo paso
                manual.
              </p>

              {work.status === 3 ? (
                <div className="space-y-3 rounded-2xl border border-[#42E8B4]/40 bg-[#42E8B4]/10 p-4">
                  <p className="text-xs font-semibold text-[#42E8B4]">
                    ✓ Acreditación #{work.credentialId} emitida y pago liquidado a{" "}
                    {shortAddress(work.collaborator)}
                  </p>
                  <Link
                    href={`/perfil/${work.collaborator}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5F7FB] hover:text-[#42E8B4]"
                  >
                    <span>Ver en Perfil Público (sin wallet)</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={tx.isBusy}
                  onClick={handleApproveAndPay}
                  className="w-full rounded-xl bg-[#6D4AFF] px-5 py-3 text-sm font-semibold text-white shadow-md hover:bg-[#5c37f2] disabled:opacity-50"
                >
                  Aprobar trabajo y ejecutar pago automático
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TrabajoPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-[#9AA6BD]">
          Cargando ficha de trabajo desde Avalanche Fuji...
        </div>
      }
    >
      <TrabajoContent />
    </Suspense>
  );
}
