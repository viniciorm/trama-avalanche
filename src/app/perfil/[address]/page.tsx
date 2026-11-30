"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { formatEther, formatUnits, isAddress, zeroAddress, type Address } from "viem";
import {
  ShieldCheck,
  ExternalLink,
  ArrowLeft,
  RefreshCw,
  Lock,
  Calendar,
  Building2,
  UserCheck,
  History,
} from "lucide-react";
import {
  CIRCLE_USDC_FUJI,
  IS_FUJI_DEPLOYED,
  TRAMA_CREDENTIALS_ADDRESS,
  explorerAddressUrl,
  explorerTxUrl,
  fujiPublicClient,
  resolveBlockTxHash,
  shortAddress,
} from "@/lib/contracts/client";
import { TRAMA_CREDENTIALS_ABI } from "@/lib/contracts/abis";
import { RevokedPill, StatusPill } from "@/components/StatusPill";

interface PublicCredentialView {
  credentialId: number;
  workId: number;
  orgId: number;
  eventTitle: string;
  issuerOrgName: string;
  roleName: string;
  issuer: string;
  approvedBy: string;
  holder: string;
  evidenceUri: string;
  issuedAt: number;
  revoked: boolean;
  revokedAt: number;
  revokedBy: string;
  revocationReason: string;
  issuedTxHash: string | null;
  revokedTxHash: string | null;
  paymentSummary: string | null;
  history: Array<{
    action: string;
    actor: string;
    detail: string;
    timestamp: number;
  }>;
}

export default function PerfilColaboradorPage({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const { address: rawAddress } = use(params);
  const validAddr = isAddress(rawAddress);

  const [credentials, setCredentials] = useState<PublicCredentialView[]>([]);
  const [loading, setLoading] = useState(false);

  const loadPublicProfile = useCallback(async () => {
    if (!validAddr || !IS_FUJI_DEPLOYED) return;
    setLoading(true);
    try {
      const [credsRaw, worksRaw] = await Promise.all([
        fujiPublicClient.readContract({
          address: TRAMA_CREDENTIALS_ADDRESS,
          abi: TRAMA_CREDENTIALS_ABI,
          functionName: "getCredentialsOfHolder",
          args: [rawAddress as Address],
        }),
        fujiPublicClient.readContract({
          address: TRAMA_CREDENTIALS_ADDRESS,
          abi: TRAMA_CREDENTIALS_ABI,
          functionName: "getWorksByCollaborator",
          args: [rawAddress as Address],
        }),
      ]);

      const worksById = new Map(worksRaw.map((w) => [Number(w.workId), w]));

      const enriched: PublicCredentialView[] = await Promise.all(
        credsRaw.map(async (c) => {
          const [historyRaw, issuedTxHash, revokedTxHash] = await Promise.all([
            fujiPublicClient.readContract({
              address: TRAMA_CREDENTIALS_ADDRESS,
              abi: TRAMA_CREDENTIALS_ABI,
              functionName: "getCredentialHistory",
              args: [c.credentialId],
            }),
            resolveBlockTxHash(TRAMA_CREDENTIALS_ADDRESS, c.issuedBlock),
            c.revoked
              ? resolveBlockTxHash(TRAMA_CREDENTIALS_ADDRESS, c.revokedBlock)
              : Promise.resolve(null),
          ]);

          const linkedWork = worksById.get(Number(c.workId));
          let paymentSummary: string | null = null;
          if (linkedWork && linkedWork.isPaid && linkedWork.paymentSettled) {
            if (linkedWork.paymentToken === zeroAddress) {
              paymentSummary = `Pago confirmado: ${formatEther(linkedWork.agreedAmount)} AVAX`;
            } else {
              const sym =
                linkedWork.paymentToken.toLowerCase() === CIRCLE_USDC_FUJI.toLowerCase()
                  ? "USDC"
                  : "tUSD (Demo)";
              paymentSummary = `Pago confirmado: ${formatUnits(
                linkedWork.agreedAmount,
                6
              )} ${sym}`;
            }
          }

          return {
            credentialId: Number(c.credentialId),
            workId: Number(c.workId),
            orgId: Number(c.orgId),
            eventTitle: c.eventTitle,
            issuerOrgName: c.issuerOrgName,
            roleName: c.roleName,
            issuer: c.issuer,
            approvedBy: c.approvedBy,
            holder: c.holder,
            evidenceUri: c.evidenceUri,
            issuedAt: Number(c.issuedAt),
            revoked: c.revoked,
            revokedAt: Number(c.revokedAt),
            revokedBy: c.revokedBy,
            revocationReason: c.revocationReason,
            issuedTxHash,
            revokedTxHash,
            paymentSummary,
            history: historyRaw.map((h) => ({
              action: h.action,
              actor: h.actor,
              detail: h.detail,
              timestamp: Number(h.timestamp),
            })),
          };
        })
      );

      setCredentials(enriched.reverse());
    } finally {
      setLoading(false);
    }
  }, [rawAddress, validAddr]);

  useEffect(() => {
    loadPublicProfile();
  }, [loadPublicProfile]);

  const activeCount = credentials.filter((c) => !c.revoked).length;

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/perfil"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#9AA6BD] hover:text-[#F5F7FB]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Buscar otro colaborador</span>
        </Link>

        <div className="flex items-center gap-2">
          <StatusPill variant="mint" label="Verificación pública sin wallet" />
          <button
            type="button"
            onClick={loadPublicProfile}
            disabled={!IS_FUJI_DEPLOYED || loading}
            className="rounded-xl border border-[#9AA6BD]/20 bg-[#121A30] p-2 text-[#9AA6BD] hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Cabecera de Identidad Portátil */}
      <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#42E8B4]">
              Trayectoria Profesional Verificable en Avalanche Fuji
            </p>
            <h1 className="font-heading text-2xl font-bold text-[#F5F7FB] sm:text-3xl break-all">
              {validAddr ? shortAddress(rawAddress) : "Dirección inválida"}
            </h1>
            {validAddr && (
              <a
                href={explorerAddressUrl(rawAddress)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-xs text-[#9AA6BD] hover:text-[#42E8B4]"
              >
                <span>{rawAddress}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <StatusPill
              variant="mint"
              label={`${activeCount} ${
                activeCount === 1 ? "acreditación vigente" : "acreditaciones vigentes"
              }`}
            />
            {credentials.length > activeCount && (
              <StatusPill
                variant="warning"
                label={`${credentials.length - activeCount} revocada en historial`}
              />
            )}
          </div>
        </div>

        <p className="text-xs leading-relaxed text-[#9AA6BD]">
          La reputación en TRAMA se construye mediante participaciones acreditadas y organizaciones
          emisoras identificables, sin reducir la trayectoria de una persona a un puntaje opaco.
          Todas las acreditaciones son tokens <strong className="text-[#F5F7FB]">Soulbound (EIP-5192)</strong>{" "}
          vinculados permanentemente a su titular.
        </p>
      </div>

      {!validAddr ? (
        <div className="rounded-2xl border border-rose-400/40 bg-[#121A30] p-6 text-sm text-rose-200">
          La dirección ingresada ({rawAddress}) no es una dirección EVM válida.
        </div>
      ) : !IS_FUJI_DEPLOYED ? (
        <div className="rounded-2xl border border-[#F4C56A]/40 bg-[#121A30] p-6 text-sm text-[#9AA6BD]">
          Pendiente despliegue de <code className="text-[#F5F7FB]">TramaCredentialsAndEscrow</code>{" "}
          en Avalanche Fuji para consultar acreditaciones reales.
        </div>
      ) : credentials.length === 0 ? (
        <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-8 text-center space-y-3">
          <ShieldCheck className="mx-auto h-10 w-10 text-[#9AA6BD]" />
          <h2 className="font-heading text-lg font-bold text-[#F5F7FB]">
            Esta billetera aún no registra acreditaciones aprobadas en Fuji
          </h2>
          <p className="mx-auto max-w-md text-xs text-[#9AA6BD]">
            Las acreditaciones aparecen automáticamente en cuanto un responsable autorizado aprueba
            el trabajo entregado en la Ficha de Trabajo.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {credentials.map((cred) => (
            <article
              key={cred.credentialId}
              className={`rounded-3xl border p-6 sm:p-8 space-y-5 ${
                cred.revoked
                  ? "border-rose-400/35 bg-[#121A30]/85"
                  : "border-[#42E8B4]/35 bg-[#121A30]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {cred.revoked ? (
                    <RevokedPill />
                  ) : (
                    <StatusPill variant="mint" label="Acreditación vigente" />
                  )}
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#0B1020] px-3 py-1 text-xs text-[#9AA6BD]">
                    <Lock className="h-3 w-3 text-[#6D4AFF]" />
                    <span>Soulbound #{cred.credentialId}</span>
                  </span>
                  {cred.paymentSummary && (
                    <StatusPill variant="mint" label={cred.paymentSummary} />
                  )}
                </div>

                <span className="inline-flex items-center gap-1.5 text-xs text-[#9AA6BD]">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>{new Date(cred.issuedAt * 1000).toLocaleString("es-CL")}</span>
                </span>
              </div>

              <div className="space-y-1">
                <h2 className="font-heading text-2xl font-bold text-[#F5F7FB]">
                  {cred.roleName}
                </h2>
                <p className="text-base font-medium text-[#F5F7FB]/90">{cred.eventTitle}</p>
              </div>

              <div className="grid gap-3 rounded-2xl border border-[#9AA6BD]/15 bg-[#0B1020]/65 p-4 text-xs sm:grid-cols-2">
                <div className="flex items-start gap-2.5">
                  <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F4C56A]" />
                  <div>
                    <p className="text-[#9AA6BD]">
                      Organización emisora responsable (Org #{cred.orgId})
                    </p>
                    <p className="font-semibold text-[#F5F7FB]">{cred.issuerOrgName}</p>
                    <p className="font-mono text-[11px] text-[#9AA6BD]">
                      {shortAddress(cred.issuer)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#42E8B4]" />
                  <div>
                    <p className="text-[#9AA6BD]">Aprobado y verificado por</p>
                    <p className="font-mono font-semibold text-[#F5F7FB]">
                      {shortAddress(cred.approvedBy)}
                    </p>
                    <p className="text-[11px] text-[#9AA6BD]">Acuerdo de trabajo #{cred.workId}</p>
                  </div>
                </div>
              </div>

              {cred.revoked && (
                <div className="rounded-2xl border border-rose-400/40 bg-rose-950/30 p-4 space-y-1 text-xs">
                  <p className="font-semibold text-rose-200">
                    Motivo registrado de revocación ({new Date(cred.revokedAt * 1000).toLocaleString("es-CL")}):
                  </p>
                  <p className="text-[#F5F7FB]">{cred.revocationReason}</p>
                  <p className="text-[11px] text-[#9AA6BD]">
                    Revocada por {shortAddress(cred.revokedBy)} · El historial auditable y cualquier
                    pago confirmado previo permanecen intactos.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#9AA6BD]/15 pt-4 text-xs">
                <a
                  href={cred.evidenceUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#F5F7FB] hover:text-[#42E8B4]"
                >
                  <span>Consultar referencia de evidencia entregada</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>

                <div className="flex flex-wrap gap-3">
                  {cred.issuedTxHash && (
                    <a
                      href={explorerTxUrl(cred.issuedTxHash)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#42E8B4] hover:underline"
                    >
                      <span>Verificar emisión en Snowtrace</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {cred.revokedTxHash && (
                    <a
                      href={explorerTxUrl(cred.revokedTxHash)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-rose-300 hover:underline"
                    >
                      <span>Tx de revocación</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>

              {/* Historial auditable on-chain */}
              <div className="rounded-2xl bg-[#0B1020]/45 p-3.5 space-y-2 text-[11px] text-[#9AA6BD]">
                <div className="flex items-center gap-1.5 font-semibold text-[#F5F7FB]">
                  <History className="h-3.5 w-3.5 text-[#6D4AFF]" />
                  <span>Historial inmutable de la acreditación</span>
                </div>
                {cred.history.map((h, i) => (
                  <div key={i} className="flex flex-wrap justify-between gap-2">
                    <span>
                      <strong>{h.action === "ISSUED" ? "EMITIDA" : "REVOCADA"}</strong> por{" "}
                      <span className="font-mono">{shortAddress(h.actor)}</span> — {h.detail}
                    </span>
                    <span>{new Date(h.timestamp * 1000).toLocaleString("es-CL")}</span>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
