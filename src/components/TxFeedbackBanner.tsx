"use client";

import {
  CheckCircle2,
  Loader2,
  KeyRound,
  XCircle,
  AlertOctagon,
  ExternalLink,
} from "lucide-react";
import type { TramaTxLifecycle } from "@/hooks/useTramaTx";
import { explorerTxUrl } from "@/lib/contracts/client";

export function TxFeedbackBanner({
  status,
  message,
  txHash,
  onDismiss,
}: {
  status: TramaTxLifecycle;
  message: string | null;
  txHash: string | null;
  onDismiss?: () => void;
}) {
  if (status === "idle" || !message) return null;

  const config: Record<
    Exclude<TramaTxLifecycle, "idle">,
    { border: string; badge: string; title: string; icon: React.ReactNode }
  > = {
    signing: {
      border: "border-[#6D4AFF]/60 bg-[#121A30]",
      badge: "Esperando firma",
      title: "Revisa tu wallet",
      icon: <KeyRound className="h-5 w-5 text-[#6D4AFF] animate-pulse" />,
    },
    processing: {
      border: "border-[#6D4AFF]/60 bg-[#121A30]",
      badge: "Procesando en Fuji",
      title: "Confirmando bloque en Avalanche",
      icon: <Loader2 className="h-5 w-5 text-[#42E8B4] animate-spin" />,
    },
    confirmed: {
      border: "border-[#42E8B4]/60 bg-[#121A30]",
      badge: "Confirmado en Fuji",
      title: "Operación verificada en blockchain",
      icon: <CheckCircle2 className="h-5 w-5 text-[#42E8B4]" />,
    },
    rejected: {
      border: "border-[#F4C56A]/55 bg-[#121A30]",
      badge: "Firma rechazada",
      title: "Operación cancelada por el usuario",
      icon: <XCircle className="h-5 w-5 text-[#F4C56A]" />,
    },
    error: {
      border: "border-rose-400/55 bg-[#121A30]",
      badge: "Error / Rechazo de contrato",
      title: "No se pudo completar la operación",
      icon: <AlertOctagon className="h-5 w-5 text-rose-400" />,
    },
  };

  const current = config[status];

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-2xl border p-4 shadow-lg transition-all ${current.border}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 shrink-0">{current.icon}</div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#9AA6BD]">
                {current.badge}
              </span>
              <span className="text-sm font-semibold text-[#F5F7FB]">{current.title}</span>
            </div>
            <p className="text-sm text-[#F5F7FB]/90">{message}</p>
            {txHash && (
              <a
                href={explorerTxUrl(txHash)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-[#42E8B4] hover:underline"
              >
                <span>Ver transacción real en Snowtrace ({txHash.slice(0, 10)}...)</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>
        {onDismiss && status !== "signing" && status !== "processing" && (
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg px-2 py-1 text-xs text-[#9AA6BD] hover:bg-white/5 hover:text-white"
          >
            Cerrar
          </button>
        )}
      </div>
    </div>
  );
}
