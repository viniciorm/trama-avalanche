import Image from "next/image";
import Link from "next/link";
import { DEMO_EVENT } from "@/lib/demoData";
import { StatusPill } from "@/components/StatusPill";
import { ArrowLeft, Camera, CheckCircle2 } from "lucide-react";

export default async function EvidenciaDemoPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-12">
      <Link
        href="/trabajo"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#9AA6BD] hover:text-[#F5F7FB]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Volver a Ficha de Trabajo</span>
      </Link>

      <div className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] overflow-hidden">
        <div className="relative h-72 w-full">
          <Image
            src={DEMO_EVENT.photographerImage}
            alt="Evidencia sintética de entrega profesional"
            fill
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1020] via-[#0B1020]/30 to-transparent" />
          <div className="absolute bottom-4 left-6 flex flex-wrap gap-2">
            <StatusPill variant="mint" label="Referencia de evidencia pública" />
            <StatusPill variant="gold" label="Datos sintéticos de demostración" />
          </div>
        </div>

        <div className="space-y-4 p-6 sm:p-8">
          <div className="flex items-center gap-2 text-xs font-mono text-[#9AA6BD]">
            <Camera className="h-4 w-4 text-[#42E8B4]" />
            <span>Identificador de entrega: {slug}</span>
          </div>

          <h1 className="font-heading text-2xl font-bold text-[#F5F7FB] sm:text-3xl">
            Entrega verificable — {DEMO_EVENT.title}
          </h1>

          <p className="text-sm leading-relaxed text-[#9AA6BD]">
            Esta página representa el repositorio o portafolio externo público al que apunta el
            campo <code className="text-[#F5F7FB]">evidenceUri</code> registrado en el contrato{" "}
            <code className="text-[#F5F7FB]">TramaCredentialsAndEscrow</code>. En producción, el
            colaborador enlaza aquí su galería pública, repositorio técnico o acta firmada sin
            exponer archivos privados ni información personal sensible en la cadena de bloques.
          </p>

          <div className="grid gap-3 pt-2 sm:grid-cols-2">
            {[
              "40 fotografías editoriales de escenario y prueba de sonido (muestra sintética)",
              "Metadatos de fecha, evento y autoría consistentes con el acuerdo registrado",
              "Sin datos personales sensibles (RUT, teléfono, domicilio) expuestos on-chain",
              "Referencia inmutable vinculada a la Acreditación Profesional Soulbound",
            ].map((item) => (
              <div
                key={item}
                className="flex items-start gap-2.5 rounded-xl border border-[#9AA6BD]/15 bg-[#0B1020]/60 p-3.5 text-xs text-[#F5F7FB]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#42E8B4]" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
