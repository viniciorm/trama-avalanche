import {
  CheckCircle2,
  Sparkles,
  Clock,
  AlertTriangle,
  ShieldAlert,
  Lock,
} from "lucide-react";
import type { ReactNode } from "react";

type Variant = "mint" | "gold" | "violet" | "neutral" | "warning";

export function StatusPill({
  variant,
  label,
  icon,
}: {
  variant: Variant;
  label: string;
  icon?: ReactNode;
}) {
  const styles: Record<Variant, string> = {
    // Regla de branding aprobada: Etiquetas menta y doradas con texto azul noche (#0B1020)
    mint: "bg-[#42E8B4] text-[#0B1020] font-semibold",
    gold: "bg-[#F4C56A] text-[#0B1020] font-semibold",
    violet: "bg-[#6D4AFF] text-white font-semibold",
    neutral: "bg-[#182341] text-[#F5F7FB] border border-[#9AA6BD]/25 font-medium",
    warning: "bg-amber-400/15 text-[#F4C56A] border border-[#F4C56A]/40 font-medium",
  };

  const defaultIcons: Record<Variant, ReactNode> = {
    mint: <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
    gold: <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
    violet: <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
    neutral: <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
    warning: <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs leading-none tracking-wide ${styles[variant]}`}
    >
      {icon ?? defaultIcons[variant]}
      <span>{label}</span>
    </span>
  );
}

export function RevokedPill() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/45 bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-200">
      <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Acreditación revocada · Historial conservado</span>
    </span>
  );
}
