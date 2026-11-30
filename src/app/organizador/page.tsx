"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAccount, useChainId } from "wagmi";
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
  QrCode,
  Sparkles,
  Briefcase,
  ShieldAlert,
  RefreshCw,
  CheckCircle2,
  ArrowRight,
  UserCheck,
  Building2,
} from "lucide-react";
import {
  CIRCLE_USDC_FUJI,
  FUJI_CHAIN_ID,
  IS_FUJI_DEPLOYED,
  TRAMA_CREDENTIALS_ADDRESS,
  TRAMA_DEMO_USD_ADDRESS,
  TRAMA_TICKETS_ADDRESS,
  fujiPublicClient,
  requestSwitchToFuji,
  shortAddress,
} from "@/lib/contracts/client";
import {
  TRAMA_CREDENTIALS_ABI,
  TRAMA_DEMO_USD_ABI,
  TRAMA_TICKETS_ABI,
} from "@/lib/contracts/abis";
import { DEMO_EVENT, WORK_ROLE_PRESETS } from "@/lib/demoData";
import { useTramaTx } from "@/hooks/useTramaTx";
import { TxFeedbackBanner } from "@/components/TxFeedbackBanner";
import { StatusPill } from "@/components/StatusPill";

type TabKey = "trabajos" | "accesos" | "vip";

interface OrgSummary {
  orgId: number;
  name: string;
  owner: string;
  active: boolean;
}

function OrganizadorContent() {
  const searchParams = useSearchParams();
  const scanQuery = searchParams.get("scanTicket");
  const initialScan = scanQuery || "1";

  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const tx = useTramaTx();

  const [tab, setTab] = useState<TabKey>(scanQuery ? "accesos" : "trabajos");
  const [scanInput, setScanInput] = useState(initialScan);
  const [scannedTicketId, setScannedTicketId] = useState<number>(
    Number(initialScan) > 0 ? Number(initialScan) : 1
  );

  // Organizaciones aisladas
  const [organizations, setOrganizations] = useState<OrgSummary[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<number>(1);
  const [newOrgName, setNewOrgName] = useState("");

  const [ticketDetail, setTicketDetail] = useState<{
    ticketId: number;
    owner: string;
    tier: number;
    checkedIn: boolean;
    checkedInBy: string;
    vipAttended: boolean;
    experiencesCount: number;
    stamps: Array<{
      id: number;
      title: string;
      vipOnly: boolean;
      completed: boolean;
    }>;
  } | null>(null);

  const [vipArrivals, setVipArrivals] = useState<
    Array<{
      ticketId: number;
      owner: string;
      checkedInAt: number;
      vipAttended: boolean;
      vipAttentionNote: string;
    }>
  >([]);
  const [vipNoteByTicket, setVipNoteByTicket] = useState<Record<number, string>>({});

  const [works, setWorks] = useState<
    Array<{
      workId: number;
      orgId: number;
      issuerOrgName: string;
      roleName: string;
      collaborator: string;
      isPaid: boolean;
      paymentToken: string;
      agreedAmount: bigint;
      escrowedAmount: bigint;
      status: number;
      paymentSettled: boolean;
      credentialId: number;
    }>
  >([]);

  // Formulario nuevo trabajo
  const [selectedPreset, setSelectedPreset] = useState(WORK_ROLE_PRESETS[0].id);
  const [roleName, setRoleName] = useState(WORK_ROLE_PRESETS[0].roleName);
  const [conditions, setConditions] = useState(WORK_ROLE_PRESETS[0].conditionsSummary);
  const [collaboratorAddr, setCollaboratorAddr] = useState("");
  const [isPaid, setIsPaid] = useState(true);
  const [assetChoice, setAssetChoice] = useState<"AVAX" | "DEMO_USD" | "CIRCLE_USDC">("AVAX");
  const [amountInput, setAmountInput] = useState(WORK_ROLE_PRESETS[0].suggestedAvax);
  const [fundNow, setFundNow] = useState(true);

  // Permisos aislados por organización y revocación
  const [roleTargetAddr, setRoleTargetAddr] = useState("");
  const [revokeCredId, setRevokeCredId] = useState("");
  const [revokeReason, setRevokeReason] = useState("");

  const [loadingData, setLoadingData] = useState(false);

  const wrongNetwork = isConnected && chainId !== FUJI_CHAIN_ID;

  const ensureReadyWallet = async (): Promise<boolean> => {
    if (!isConnected) {
      alert('Conecta primero tu wallet desde el botón "Conectar wallet" del encabezado.');
      return false;
    }
    if (wrongNetwork) {
      await requestSwitchToFuji();
      return false;
    }
    return IS_FUJI_DEPLOYED;
  };

  const parseScanValue = (raw: string): number => {
    const trimmed = raw.trim();
    if (/^\d+$/.test(trimmed)) return Number(trimmed);
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && Number(parsed.ticketId) > 0) return Number(parsed.ticketId);
    } catch {
      // ignore
    }
    return 0;
  };

  const refreshAll = useCallback(
    async (targetTicket = scannedTicketId) => {
      if (!IS_FUJI_DEPLOYED) return;
      setLoadingData(true);
      try {
        const [orgsRaw, exps, arrivalsRaw, worksRaw] = await Promise.all([
          fujiPublicClient.readContract({
            address: TRAMA_CREDENTIALS_ADDRESS,
            abi: TRAMA_CREDENTIALS_ABI,
            functionName: "getAllOrganizations",
          }),
          fujiPublicClient.readContract({
            address: TRAMA_TICKETS_ADDRESS,
            abi: TRAMA_TICKETS_ABI,
            functionName: "getExperiences",
          }),
          fujiPublicClient.readContract({
            address: TRAMA_TICKETS_ADDRESS,
            abi: TRAMA_TICKETS_ABI,
            functionName: "getVipArrivals",
          }),
          fujiPublicClient.readContract({
            address: TRAMA_CREDENTIALS_ADDRESS,
            abi: TRAMA_CREDENTIALS_ABI,
            functionName: "getAllWorks",
          }),
        ]);

        const mappedOrgs = orgsRaw.map((o) => ({
          orgId: Number(o.orgId),
          name: o.name,
          owner: o.owner,
          active: o.active,
        }));
        setOrganizations(mappedOrgs);

        if (address) {
          const ownedOrg = mappedOrgs.find(
            (o) => o.owner.toLowerCase() === address.toLowerCase()
          );
          if (ownedOrg) {
            setSelectedOrgId((prev) =>
              mappedOrgs.some((m) => m.orgId === prev && m.owner.toLowerCase() === address.toLowerCase())
                ? prev
                : ownedOrg.orgId
            );
          }
        }

        setVipArrivals(
          arrivalsRaw.map((a) => ({
            ticketId: Number(a.ticketId),
            owner: a.owner,
            checkedInAt: Number(a.checkedInAt),
            vipAttended: a.vipAttended,
            vipAttentionNote: a.vipAttentionNote,
          }))
        );

        setWorks(
          worksRaw.map((w) => ({
            workId: Number(w.workId),
            orgId: Number(w.orgId),
            issuerOrgName: w.issuerOrgName,
            roleName: w.roleName,
            collaborator: w.collaborator,
            isPaid: w.isPaid,
            paymentToken: w.paymentToken,
            agreedAmount: w.agreedAmount,
            escrowedAmount: w.escrowedAmount,
            status: Number(w.status),
            paymentSettled: w.paymentSettled,
            credentialId: Number(w.credentialId),
          }))
        );

        if (targetTicket > 0) {
          try {
            const [t, stamps] = await fujiPublicClient.readContract({
              address: TRAMA_TICKETS_ADDRESS,
              abi: TRAMA_TICKETS_ABI,
              functionName: "getTicketWithStamps",
              args: [BigInt(targetTicket)],
            });
            setTicketDetail({
              ticketId: Number(t.ticketId),
              owner: t.owner,
              tier: Number(t.tier),
              checkedIn: t.checkedIn,
              checkedInBy: t.checkedInBy,
              vipAttended: t.vipAttended,
              experiencesCount: Number(t.experiencesCount),
              stamps: exps.map((e, i) => ({
                id: Number(e.id),
                title: e.title,
                vipOnly: e.vipOnly,
                completed: Boolean(stamps[i]?.completed),
              })),
            });
          } catch {
            setTicketDetail(null);
          }
        }
      } finally {
        setLoadingData(false);
      }
    },
    [scannedTicketId, address]
  );

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const applyPreset = (presetId: string) => {
    setSelectedPreset(presetId);
    const found = WORK_ROLE_PRESETS.find((p) => p.id === presetId);
    if (found) {
      setRoleName(found.roleName);
      setConditions(found.conditionsSummary);
      setAmountInput(assetChoice === "AVAX" ? found.suggestedAvax : found.suggestedDemoUsd);
    }
  };

  const handleRegisterOrganization = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await ensureReadyWallet()) || !newOrgName.trim()) return;
    await tx.execute(
      {
        address: TRAMA_CREDENTIALS_ADDRESS,
        abi: TRAMA_CREDENTIALS_ABI,
        functionName: "registerOrganization",
        args: [newOrgName.trim()],
        chainId: FUJI_CHAIN_ID,
      },
      `Organización "${newOrgName.trim()}" creada con permisos aislados bajo tu wallet.`,
      async () => {
        setNewOrgName("");
        await refreshAll();
      }
    );
  };

  const handleCreateWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await ensureReadyWallet())) return;
    if (!isAddress(collaboratorAddr)) {
      alert("Ingresa una dirección EVM válida (0x...) para la billetera del colaborador.");
      return;
    }

    const paymentToken: Address = !isPaid
      ? zeroAddress
      : assetChoice === "AVAX"
      ? zeroAddress
      : assetChoice === "DEMO_USD"
      ? TRAMA_DEMO_USD_ADDRESS
      : CIRCLE_USDC_FUJI;

    const parsedAmount = !isPaid
      ? 0n
      : assetChoice === "AVAX"
      ? parseEther(amountInput || "0")
      : parseUnits(amountInput || "0", 6);

    if (isPaid && fundNow && paymentToken !== zeroAddress && address) {
      const allowance = await fujiPublicClient.readContract({
        address: paymentToken,
        abi: TRAMA_DEMO_USD_ABI,
        functionName: "allowance",
        args: [address, TRAMA_CREDENTIALS_ADDRESS],
      });
      if (allowance < parsedAmount) {
        const okApprove = await tx.execute(
          {
            address: paymentToken,
            abi: TRAMA_DEMO_USD_ABI,
            functionName: "approve",
            args: [TRAMA_CREDENTIALS_ADDRESS, parsedAmount],
            chainId: FUJI_CHAIN_ID,
          },
          "Autorización de token confirmada. Ahora firma el registro y reserva del trabajo."
        );
        if (!okApprove) return;
      }
    }

    await tx.execute(
      {
        address: TRAMA_CREDENTIALS_ADDRESS,
        abi: TRAMA_CREDENTIALS_ABI,
        functionName: "createWorkOrder",
        args: [
          {
            orgId: BigInt(selectedOrgId),
            eventCode: DEMO_EVENT.code,
            eventTitle: `${DEMO_EVENT.title} (Demo)`,
            roleName,
            conditionsSummary: conditions,
            collaborator: collaboratorAddr as Address,
            isPaid,
            paymentToken,
            agreedAmount: parsedAmount,
            fundImmediately: isPaid ? fundNow : false,
          },
        ],
        value: isPaid && fundNow && paymentToken === zeroAddress ? parsedAmount : 0n,
        chainId: FUJI_CHAIN_ID,
      },
      isPaid && fundNow
        ? `Trabajo registrado en Org #${selectedOrgId} y fondos reservados en custodia.`
        : `Trabajo registrado en Org #${selectedOrgId}. Pendiente de aceptación del colaborador.`,
      () => refreshAll()
    );
  };

  const handleMintDemoUsd = async () => {
    if (!(await ensureReadyWallet()) || !address) return;
    await tx.execute(
      {
        address: TRAMA_DEMO_USD_ADDRESS,
        abi: TRAMA_DEMO_USD_ABI,
        functionName: "mintDemo",
        args: [address, parseUnits("500", 6)],
        chainId: FUJI_CHAIN_ID,
      },
      "Se emitieron 500 tUSD sintéticos de demostración en tu wallet."
    );
  };

  const handleGrantRole = async (kind: "orgManager" | "orgApprover" | "ticketOperator") => {
    if (!(await ensureReadyWallet()) || !isAddress(roleTargetAddr)) return;
    if (kind === "ticketOperator") {
      await tx.execute(
        {
          address: TRAMA_TICKETS_ADDRESS,
          abi: TRAMA_TICKETS_ABI,
          functionName: "setOperator",
          args: [roleTargetAddr as Address, true],
          chainId: FUJI_CHAIN_ID,
        },
        `Operador de puerta autorizado (${shortAddress(roleTargetAddr)}) en TramaTickets.`
      );
    } else if (kind === "orgManager") {
      await tx.execute(
        {
          address: TRAMA_CREDENTIALS_ADDRESS,
          abi: TRAMA_CREDENTIALS_ABI,
          functionName: "setOrgManager",
          args: [BigInt(selectedOrgId), roleTargetAddr as Address, true],
          chainId: FUJI_CHAIN_ID,
        },
        `Gestor autorizado exclusivamente en Org #${selectedOrgId} (${shortAddress(roleTargetAddr)}).`
      );
    } else {
      await tx.execute(
        {
          address: TRAMA_CREDENTIALS_ADDRESS,
          abi: TRAMA_CREDENTIALS_ABI,
          functionName: "setOrgApprover",
          args: [BigInt(selectedOrgId), roleTargetAddr as Address, true],
          chainId: FUJI_CHAIN_ID,
        },
        `Responsable aprobador autorizado exclusivamente en Org #${selectedOrgId} (${shortAddress(roleTargetAddr)}).`
      );
    }
  };

  const handleRevokeCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await ensureReadyWallet())) return;
    const cid = Number(revokeCredId);
    if (!cid || !revokeReason.trim()) return;
    await tx.execute(
      {
        address: TRAMA_CREDENTIALS_ADDRESS,
        abi: TRAMA_CREDENTIALS_ABI,
        functionName: "revokeCredential",
        args: [BigInt(cid), revokeReason.trim()],
        chainId: FUJI_CHAIN_ID,
      },
      "Acreditación revocada por su organización emisora con motivo auditable. Historial y pagos previos intactos.",
      () => {
        setRevokeReason("");
        refreshAll();
      }
    );
  };

  const handleValidateEntry = async () => {
    if (!(await ensureReadyWallet()) || !ticketDetail) return;
    await tx.execute(
      {
        address: TRAMA_TICKETS_ADDRESS,
        abi: TRAMA_TICKETS_ABI,
        functionName: "validateEntry",
        args: [BigInt(ticketDetail.ticketId)],
        chainId: FUJI_CHAIN_ID,
      },
      ticketDetail.tier === 1
        ? "Ingreso VIP acreditado. Se activó la alerta de llegada VIP en el panel."
        : "Ingreso acreditado. El acceso quedó marcado como utilizado.",
      () => refreshAll(ticketDetail.ticketId)
    );
  };

  const handleValidateExperience = async (expId: number) => {
    if (!(await ensureReadyWallet()) || !ticketDetail) return;
    await tx.execute(
      {
        address: TRAMA_TICKETS_ADDRESS,
        abi: TRAMA_TICKETS_ABI,
        functionName: "validateExperience",
        args: [BigInt(ticketDetail.ticketId), expId],
        chainId: FUJI_CHAIN_ID,
      },
      "Experiencia acreditada en el coleccionable del asistente.",
      () => refreshAll(ticketDetail.ticketId)
    );
  };

  const handleAcknowledgeVip = async (ticketId: number) => {
    if (!(await ensureReadyWallet())) return;
    const note =
      vipNoteByTicket[ticketId]?.trim() ||
      "Bienvenida preferencial completada y acreditación entregada en sala.";
    await tx.execute(
      {
        address: TRAMA_TICKETS_ADDRESS,
        abi: TRAMA_TICKETS_ABI,
        functionName: "acknowledgeVipArrival",
        args: [BigInt(ticketId), note],
        chainId: FUJI_CHAIN_ID,
      },
      "Llegada VIP marcada como atendida.",
      () => refreshAll()
    );
  };

  const formatWorkAmount = (token: string, amount: bigint) => {
    if (token === zeroAddress) return `${formatEther(amount)} AVAX`;
    const sym =
      token.toLowerCase() === CIRCLE_USDC_FUJI.toLowerCase() ? "USDC" : "tUSD (Demo)";
    return `${formatUnits(amount, 6)} ${sym}`;
  };

  const statusLabels = [
    "Pendiente aceptación",
    "Condiciones aceptadas",
    "Evidencia entregada",
    "Trabajo aprobado",
    "Cancelado",
  ];

  const activeOrg = organizations.find((o) => o.orgId === selectedOrgId);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#42E8B4]">
            Gestión Aislada por Organización · Colaboradores, Pagos y Operación
          </p>
          <h1 className="font-heading text-3xl font-bold text-[#F5F7FB]">
            Panel de la organización
          </h1>
          <p className="text-sm text-[#9AA6BD]">
            Registra tu propia organización con permisos aislados, acuerda trabajos con reserva en
            contrato y opera accesos y llegadas VIP.
          </p>
        </div>

        <button
          type="button"
          onClick={() => refreshAll()}
          disabled={!IS_FUJI_DEPLOYED || loadingData}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-[#9AA6BD]/20 bg-[#121A30] px-4 py-2.5 text-xs font-semibold text-[#F5F7FB] hover:bg-[#182341] disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loadingData ? "animate-spin" : ""}`} />
          <span>Sincronizar desde Fuji</span>
        </button>
      </div>

      {/* Pestañas centradas primero en el negocio de Colaboradores y Pagos */}
      <div className="flex flex-wrap gap-2 border-b border-[#9AA6BD]/15 pb-3">
        {[
          {
            id: "trabajos" as const,
            label: `1. Organizaciones, Colaboradores y Pagos (${works.length})`,
            icon: <Briefcase className="h-4 w-4" />,
          },
          {
            id: "accesos" as const,
            label: "2. Accesos y Experiencias (QR)",
            icon: <QrCode className="h-4 w-4" />,
          },
          {
            id: "vip" as const,
            label: `3. Llegadas VIP (${vipArrivals.length})`,
            icon: <Sparkles className="h-4 w-4" />,
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              tab === t.id
                ? "bg-[#6D4AFF] text-white"
                : "bg-[#121A30] text-[#9AA6BD] hover:text-[#F5F7FB]"
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      <TxFeedbackBanner
        status={tx.status}
        message={tx.message}
        txHash={tx.txHash}
        onDismiss={tx.reset}
      />

      {/* PESTAÑA 1: ORGANIZACIONES, COLABORADORES Y PAGOS */}
      {tab === "trabajos" && (
        <div className="space-y-8">
          {/* Barra de Organización Activa y Registro Propio (para prueba de 2 wallets sin claves privadas) */}
          <div className="grid gap-6 rounded-3xl border border-[#42E8B4]/30 bg-[#121A30] p-6 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-6">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#42E8B4]">
                <Building2 className="h-4 w-4" />
                <span>Organización emisora activa (permisos aislados)</span>
              </div>
              {organizations.length > 0 ? (
                <select
                  value={selectedOrgId}
                  onChange={(e) => setSelectedOrgId(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#9AA6BD]/25 bg-[#0B1020] px-3.5 py-2.5 text-sm font-semibold text-[#F5F7FB]"
                >
                  {organizations.map((org) => (
                    <option key={org.orgId} value={org.orgId}>
                      Org #{org.orgId} · {org.name} (Propietario: {shortAddress(org.owner)})
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-xs text-[#9AA6BD]">
                  Cuando el contrato esté desplegado en Fuji, podrás seleccionar o crear tu
                  organización aquí.
                </p>
              )}
              {activeOrg && (
                <p className="text-[11px] text-[#9AA6BD]">
                  Solo el propietario raíz ({shortAddress(activeOrg.owner)}) puede autorizar
                  gestores o aprobadores en Org #{activeOrg.orgId}. Ninguna otra organización puede
                  alterar sus acuerdos ni revocar sus acreditaciones.
                </p>
              )}
            </div>

            <form
              onSubmit={handleRegisterOrganization}
              className="space-y-2 lg:col-span-6"
            >
              <label className="block text-xs font-semibold text-[#F5F7FB]">
                ¿Pruebas con tu propia wallet de Organización? Registra tu productora aislada:
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  required
                  value={newOrgName}
                  onChange={(e) => setNewOrgName(e.target.value)}
                  placeholder="Ej: Productora Andina Demo (Wallet de Vinicio)"
                  className="flex-1 rounded-xl border border-[#9AA6BD]/25 bg-[#0B1020] px-3.5 py-2.5 text-xs text-[#F5F7FB]"
                />
                <button
                  type="submit"
                  disabled={tx.isBusy || !IS_FUJI_DEPLOYED}
                  className="rounded-xl bg-[#6D4AFF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#5c37f2] disabled:opacity-50"
                >
                  Crear mi Organización
                </button>
              </div>
              <p className="text-[11px] text-[#9AA6BD]">
                Tu wallet conectada quedará como única propietaria, gestora y aprobadora de esa
                organización, sin compartir claves privadas.
              </p>
            </form>
          </div>

          <div className="grid gap-8 lg:grid-cols-12">
            {/* Formulario Registro de Trabajo */}
            <form
              onSubmit={handleCreateWork}
              className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 sm:p-8 lg:col-span-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-heading text-xl font-bold text-[#F5F7FB]">
                  Registrar trabajo bajo Org #{selectedOrgId}
                </h2>
                <StatusPill variant="mint" label="Modelo reutilizable" />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#9AA6BD]">
                  Plantilla rápida de rol (datos sintéticos demo)
                </label>
                <div className="flex flex-wrap gap-2">
                  {WORK_ROLE_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        selectedPreset === p.id
                          ? "bg-[#6D4AFF] text-white"
                          : "bg-[#0B1020] text-[#9AA6BD] hover:text-white"
                      }`}
                    >
                      {p.roleName.split(" ")[0]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#9AA6BD]">
                  Función / Rol a acreditar
                </label>
                <input
                  type="text"
                  required
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  className="w-full rounded-xl border border-[#9AA6BD]/25 bg-[#0B1020] px-3.5 py-2.5 text-sm text-[#F5F7FB]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#9AA6BD]">
                  Billetera de destino del colaborador (Fuji)
                </label>
                <input
                  type="text"
                  required
                  placeholder="0x... (billetera del colaborador)"
                  value={collaboratorAddr}
                  onChange={(e) => setCollaboratorAddr(e.target.value)}
                  className="w-full rounded-xl border border-[#9AA6BD]/25 bg-[#0B1020] px-3.5 py-2.5 font-mono text-xs text-[#F5F7FB]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#9AA6BD]">
                  Alcance y condiciones entregables (sin datos sensibles)
                </label>
                <textarea
                  rows={3}
                  required
                  value={conditions}
                  onChange={(e) => setConditions(e.target.value)}
                  className="w-full rounded-xl border border-[#9AA6BD]/25 bg-[#0B1020] p-3 text-xs text-[#F5F7FB]"
                />
              </div>

              <div className="flex items-center gap-3 pt-1">
                <input
                  id="isPaidCheck"
                  type="checkbox"
                  checked={isPaid}
                  onChange={(e) => setIsPaid(e.target.checked)}
                  className="h-4 w-4 accent-[#6D4AFF]"
                />
                <label htmlFor="isPaidCheck" className="text-sm font-medium text-[#F5F7FB]">
                  Trabajo remunerado con pago automático al aprobar
                </label>
              </div>

              {isPaid && (
                <div className="space-y-3 rounded-2xl border border-[#9AA6BD]/15 bg-[#0B1020]/60 p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#9AA6BD]">Activo de pago</label>
                      <select
                        value={assetChoice}
                        onChange={(e) =>
                          setAssetChoice(
                            e.target.value as "AVAX" | "DEMO_USD" | "CIRCLE_USDC"
                          )
                        }
                        className="w-full rounded-xl border border-[#9AA6BD]/25 bg-[#121A30] px-3 py-2 text-xs text-[#F5F7FB]"
                      >
                        <option value="AVAX">AVAX nativo (Fuji)</option>
                        <option value="DEMO_USD">tUSD (TRAMA Demo USD)</option>
                        <option value="CIRCLE_USDC">USDC Oficial Circle (Fuji)</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#9AA6BD]">Monto acordado</label>
                      <input
                        type="number"
                        step="any"
                        min="0.0001"
                        required
                        value={amountInput}
                        onChange={(e) => setAmountInput(e.target.value)}
                        className="w-full rounded-xl border border-[#9AA6BD]/25 bg-[#121A30] px-3 py-2 text-sm text-[#F5F7FB]"
                      />
                    </div>
                  </div>

                  {assetChoice === "DEMO_USD" && (
                    <button
                      type="button"
                      onClick={handleMintDemoUsd}
                      disabled={tx.isBusy || !IS_FUJI_DEPLOYED}
                      className="text-xs font-semibold text-[#42E8B4] hover:underline"
                    >
                      + Emitir 500 tUSD sintéticos de prueba en mi wallet
                    </button>
                  )}

                  <div className="flex items-center gap-2.5">
                    <input
                      id="fundNowCheck"
                      type="checkbox"
                      checked={fundNow}
                      onChange={(e) => setFundNow(e.target.checked)}
                      className="h-4 w-4 accent-[#42E8B4]"
                    />
                    <label htmlFor="fundNowCheck" className="text-xs text-[#F5F7FB]">
                      Reservar fondos en el contrato ahora (Escrow verificable)
                    </label>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={tx.isBusy || !IS_FUJI_DEPLOYED}
                className="w-full rounded-xl bg-[#6D4AFF] px-5 py-3 text-sm font-semibold text-white hover:bg-[#5c37f2] disabled:opacity-50"
              >
                Registrar acuerdo de trabajo en Org #{selectedOrgId}
              </button>
            </form>

            {/* Listado de trabajos y controles aislados por organización */}
            <div className="lg:col-span-6 space-y-6">
              <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 space-y-4">
                <h2 className="font-heading text-xl font-bold text-[#F5F7FB]">
                  Trabajos y pagos en Fuji ({works.length})
                </h2>
                {works.length === 0 ? (
                  <p className="text-sm text-[#9AA6BD]">
                    Aún no hay acuerdos de trabajo registrados en el contrato.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {works.map((w) => (
                      <div
                        key={w.workId}
                        className="rounded-2xl border border-[#9AA6BD]/15 bg-[#0B1020]/70 p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-heading text-base font-bold text-[#F5F7FB]">
                              #{w.workId} · {w.roleName}
                            </span>
                            <p className="text-[11px] text-[#42E8B4]">
                              Org #{w.orgId} · {w.issuerOrgName}
                            </p>
                          </div>
                          <StatusPill
                            variant={w.paymentSettled || w.status === 3 ? "mint" : "neutral"}
                            label={
                              w.paymentSettled
                                ? "Trabajo aprobado · Pago confirmado"
                                : statusLabels[w.status] ?? "En curso"
                            }
                          />
                        </div>
                        <div className="flex flex-wrap justify-between gap-2 text-xs text-[#9AA6BD]">
                          <span>Colaborador: {shortAddress(w.collaborator)}</span>
                          <span>
                            {w.isPaid
                              ? `Monto: ${formatWorkAmount(w.paymentToken, w.agreedAmount)}`
                              : "Acreditación sin pago"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] text-[#9AA6BD]">
                            {w.paymentSettled
                              ? `Acreditación #${w.credentialId} emitida`
                              : w.isPaid
                              ? `Reserva en contrato: ${formatWorkAmount(
                                  w.paymentToken,
                                  w.escrowedAmount
                                )}`
                              : "Sin reserva requerida"}
                          </span>
                          <Link
                            href={`/trabajo?id=${w.workId}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#42E8B4] hover:underline"
                          >
                            <span>Abrir ficha</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Autorización aislada dentro de Org #selectedOrgId */}
              <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 space-y-3">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-[#42E8B4]" />
                  <h3 className="font-heading text-base font-bold text-[#F5F7FB]">
                    Delegar permisos en Org #{selectedOrgId} (solo propietario raíz)
                  </h3>
                </div>
                <input
                  type="text"
                  placeholder="Dirección 0x... a autorizar"
                  value={roleTargetAddr}
                  onChange={(e) => setRoleTargetAddr(e.target.value)}
                  className="w-full rounded-xl border border-[#9AA6BD]/25 bg-[#0B1020] px-3.5 py-2 font-mono text-xs text-[#F5F7FB]"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={tx.isBusy || !IS_FUJI_DEPLOYED}
                    onClick={() => handleGrantRole("orgApprover")}
                    className="rounded-xl bg-[#182341] px-3 py-2 text-xs font-semibold text-[#F5F7FB] hover:bg-[#6D4AFF]"
                  >
                    Autorizar Aprobador en Org #{selectedOrgId}
                  </button>
                  <button
                    type="button"
                    disabled={tx.isBusy || !IS_FUJI_DEPLOYED}
                    onClick={() => handleGrantRole("orgManager")}
                    className="rounded-xl bg-[#182341] px-3 py-2 text-xs font-semibold text-[#F5F7FB] hover:bg-[#6D4AFF]"
                  >
                    Autorizar Gestor en Org #{selectedOrgId}
                  </button>
                  <button
                    type="button"
                    disabled={tx.isBusy || !IS_FUJI_DEPLOYED}
                    onClick={() => handleGrantRole("ticketOperator")}
                    className="rounded-xl bg-[#182341] px-3 py-2 text-xs font-semibold text-[#F5F7FB] hover:bg-[#6D4AFF]"
                  >
                    Autorizar Operador QR Evento
                  </button>
                </div>
              </div>

              {/* Revocación aislada por organización emisora */}
              <form
                onSubmit={handleRevokeCredential}
                className="rounded-3xl border border-rose-400/25 bg-[#121A30] p-6 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-[#F4C56A]" />
                  <h3 className="font-heading text-base font-bold text-[#F5F7FB]">
                    Revocar acreditación propia (bloqueado para otras organizaciones)
                  </h3>
                </div>
                <p className="text-xs text-[#9AA6BD]">
                  Solo un gestor autorizado de la misma organización que emitió la acreditación
                  puede revocarla. Conserva el historial y jamás revierte pagos confirmados.
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    type="number"
                    min={1}
                    required
                    placeholder="ID Acreditación"
                    value={revokeCredId}
                    onChange={(e) => setRevokeCredId(e.target.value)}
                    className="rounded-xl border border-[#9AA6BD]/25 bg-[#0B1020] px-3 py-2 text-xs text-[#F5F7FB]"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Motivo verificable de revocación..."
                    value={revokeReason}
                    onChange={(e) => setRevokeReason(e.target.value)}
                    className="sm:col-span-2 rounded-xl border border-[#9AA6BD]/25 bg-[#0B1020] px-3 py-2 text-xs text-[#F5F7FB]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={tx.isBusy || !IS_FUJI_DEPLOYED}
                  className="rounded-xl border border-rose-400/45 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                >
                  Revocar con motivo auditable
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* PESTAÑA 2: ACCESOS Y EXPERIENCIAS */}
      {tab === "accesos" && (
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 sm:p-8 lg:col-span-5 space-y-5">
            <h2 className="font-heading text-xl font-bold text-[#F5F7FB]">
              Lector de entrada / QR
            </h2>
            <p className="text-sm text-[#9AA6BD]">
              Ingresa el número de entrada o pega el contenido JSON del código QR del asistente.
              Requiere wallet con rol <code className="text-[#F5F7FB]">OPERATOR_ROLE</code>.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = parseScanValue(scanInput);
                if (parsed > 0) {
                  setScannedTicketId(parsed);
                  refreshAll(parsed);
                }
              }}
              className="space-y-3"
            >
              <textarea
                rows={3}
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder='Ej: 1 o {"protocol":"TRAMA-ACCESS-V1","ticketId":1}'
                className="w-full rounded-xl border border-[#9AA6BD]/25 bg-[#0B1020] p-3 font-mono text-xs text-[#F5F7FB] focus:border-[#6D4AFF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!IS_FUJI_DEPLOYED}
                className="w-full rounded-xl bg-[#6D4AFF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5c37f2] disabled:opacity-50"
              >
                Consultar estado en contrato
              </button>
            </form>
          </div>

          <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 sm:p-8 lg:col-span-7 space-y-6">
            {!IS_FUJI_DEPLOYED ? (
              <p className="text-sm text-[#9AA6BD]">
                Despliega <code className="text-[#F5F7FB]">TramaTickets</code> en Fuji para validar
                entradas en vivo.
              </p>
            ) : !ticketDetail ? (
              <p className="text-sm text-[#9AA6BD]">
                No se encontró la entrada #{scannedTicketId} emitida aún en Fuji.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#9AA6BD]/15 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-heading text-2xl font-bold text-[#F5F7FB]">
                        Entrada #{ticketDetail.ticketId}
                      </h3>
                      <StatusPill
                        variant={ticketDetail.tier === 1 ? "gold" : "neutral"}
                        label={ticketDetail.tier === 1 ? "Categoría VIP" : "Categoría General"}
                      />
                      <StatusPill
                        variant={ticketDetail.checkedIn ? "mint" : "warning"}
                        label={
                          ticketDetail.checkedIn ? "Ingreso ya registrado" : "Pendiente ingreso"
                        }
                      />
                    </div>
                    <p className="mt-1 font-mono text-xs text-[#9AA6BD]">
                      Titular: {ticketDetail.owner}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={tx.isBusy}
                    onClick={handleValidateEntry}
                    className="rounded-xl bg-[#6D4AFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5c37f2] disabled:opacity-55"
                  >
                    {ticketDetail.checkedIn
                      ? "Probar re-ingreso (bloqueado on-chain)"
                      : "Validar ingreso único"}
                  </button>
                </div>

                <div className="space-y-3">
                  <h4 className="font-heading text-base font-bold text-[#F5F7FB]">
                    Validar experiencias para esta entrada
                  </h4>
                  <div className="space-y-3">
                    {ticketDetail.stamps.map((st) => (
                      <div
                        key={st.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#9AA6BD]/15 bg-[#0B1020]/60 p-4"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#F5F7FB]">{st.title}</span>
                          {st.vipOnly && <StatusPill variant="gold" label="Solo VIP" />}
                        </div>

                        {st.completed ? (
                          <StatusPill variant="mint" label="Experiencia acreditada" />
                        ) : (
                          <button
                            type="button"
                            disabled={tx.isBusy}
                            onClick={() => handleValidateExperience(st.id)}
                            className="rounded-xl bg-[#6D4AFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5c37f2] disabled:opacity-50"
                          >
                            Acreditar experiencia
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* PESTAÑA 3: LLEGADAS VIP */}
      {tab === "vip" && (
        <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-2xl font-bold text-[#F5F7FB]">
                Monitor de llegadas VIP en tiempo real
              </h2>
              <p className="text-sm text-[#9AA6BD]">
                Cada ingreso VIP validado en puerta registra un evento on-chain para coordinar su
                atención preferencial en sala.
              </p>
            </div>
            <StatusPill variant="gold" label={`${vipArrivals.length} llegadas VIP`} />
          </div>

          {vipArrivals.length === 0 ? (
            <p className="rounded-2xl border border-[#9AA6BD]/15 bg-[#0B1020]/50 p-6 text-sm text-[#9AA6BD]">
              Aún no se han registrado ingresos VIP en puerta.
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {vipArrivals.map((vip) => (
                <div
                  key={vip.ticketId}
                  className="rounded-2xl border border-[#F4C56A]/40 bg-[#0B1020]/70 p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <StatusPill variant="gold" label={`VIP #${vip.ticketId}`} />
                    <StatusPill
                      variant={vip.vipAttended ? "mint" : "warning"}
                      label={vip.vipAttended ? "Atendida en sala" : "Recién llegada · Atender"}
                    />
                  </div>
                  <p className="font-mono text-xs text-[#F5F7FB]">Titular: {vip.owner}</p>
                  <p className="text-xs text-[#9AA6BD]">
                    Hora de ingreso:{" "}
                    {new Date(vip.checkedInAt * 1000).toLocaleString("es-CL")}
                  </p>

                  {vip.vipAttended ? (
                    <div className="rounded-xl border border-[#42E8B4]/30 bg-[#42E8B4]/10 p-3 text-xs text-[#F5F7FB]">
                      <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-[#42E8B4]" />
                      {vip.vipAttentionNote}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                      <input
                        type="text"
                        value={vipNoteByTicket[vip.ticketId] || ""}
                        onChange={(e) =>
                          setVipNoteByTicket((prev) => ({
                            ...prev,
                            [vip.ticketId]: e.target.value,
                          }))
                        }
                        placeholder="Nota de bienvenida / ubicación en lounge..."
                        className="flex-1 rounded-xl border border-[#9AA6BD]/25 bg-[#121A30] px-3 py-2 text-xs text-[#F5F7FB]"
                      />
                      <button
                        type="button"
                        disabled={tx.isBusy}
                        onClick={() => handleAcknowledgeVip(vip.ticketId)}
                        className="rounded-xl bg-[#6D4AFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5c37f2]"
                      >
                        Confirmar atención
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function OrganizadorPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-[#9AA6BD]">
          Cargando panel de la organización...
        </div>
      }
    >
      <OrganizadorContent />
    </Suspense>
  );
}
