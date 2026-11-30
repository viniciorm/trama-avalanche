"use client";

import Link from "next/link";
import { useState } from "react";
import { isAddress, type Address } from "viem";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  Coins,
  FileCheck2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  IS_FUJI_DEPLOYED,
  TRAMA_CREDENTIALS_ADDRESS,
  fujiPublicClient,
  shortAddress,
} from "@/lib/contracts/client";
import { TRAMA_CREDENTIALS_ABI } from "@/lib/contracts/abis";
import { StatusPill } from "@/components/StatusPill";

export default function PruebaGuiadaDosWalletsPage() {
  const [orgWallet, setOrgWallet] = useState("");
  const [collabWallet, setCollabWallet] = useState("");
  const [checking, setChecking] = useState(false);
  const [liveState, setLiveState] = useState<{
    orgIds: number[];
    matchingWorks: Array<{
      workId: number;
      orgId: number;
      roleName: string;
      status: number;
      paymentSettled: boolean;
      credentialId: number;
    }>;
  } | null>(null);

  const handleCheckLiveProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!IS_FUJI_DEPLOYED || !isAddress(orgWallet) || !isAddress(collabWallet)) return;
    setChecking(true);
    try {
      const [orgs, collabWorks] = await Promise.all([
        fujiPublicClient.readContract({
          address: TRAMA_CREDENTIALS_ADDRESS,
          abi: TRAMA_CREDENTIALS_ABI,
          functionName: "getOrganizationsForAccount",
          args: [orgWallet as Address],
        }),
        fujiPublicClient.readContract({
          address: TRAMA_CREDENTIALS_ADDRESS,
          abi: TRAMA_CREDENTIALS_ABI,
          functionName: "getWorksByCollaborator",
          args: [collabWallet as Address],
        }),
      ]);

      const orgIdSet = new Set(orgs.map((o) => Number(o.orgId)));
      setLiveState({
        orgIds: Array.from(orgIdSet),
        matchingWorks: collabWorks
          .filter((w) => orgIdSet.has(Number(w.orgId)))
          .map((w) => ({
            workId: Number(w.workId),
            orgId: Number(w.orgId),
            roleName: w.roleName,
            status: Number(w.status),
            paymentSettled: w.paymentSettled,
            credentialId: Number(w.credentialId),
          })),
      });
    } finally {
      setChecking(false);
    }
  };

  const steps = [
    {
      num: "Paso 1 · Billetera Organización",
      title: "Crear tu Organización aislada en Fuji",
      icon: <Building2 className="h-5 w-5 text-[#6D4AFF]" />,
      body: "Conecta tu Billetera 1 (Organización) en Avalanche Fuji, abre Panel de Organización y pulsa «Crear mi Organización». Tu wallet quedará como única propietaria, gestora y aprobadora de ese Org #ID.",
      href: "/organizador",
      cta: "Abrir Panel Organización",
    },
    {
      num: "Paso 2 · Billetera Organización",
      title: "Registrar trabajo y reservar pago en custodia",
      icon: <Coins className="h-5 w-5 text-[#F4C56A]" />,
      body: "En el mismo panel, elige tu Org #ID, ingresa la dirección pública 0x... de tu Billetera 2 (Colaborador), define rol (ej. Fotógrafa Oficial) y monto (ej. 0.01 AVAX o tUSD demo) con reserva inmediata.",
      href: "/organizador",
      cta: "Registrar acuerdo y reserva",
    },
    {
      num: "Paso 3 · Billetera Colaborador",
      title: "Aceptar condiciones y presentar evidencia",
      icon: <Camera className="h-5 w-5 text-[#42E8B4]" />,
      body: "Cambia de cuenta activa en tu extensión hacia tu Billetera 2 (Colaborador). Abre Ficha de Trabajo, pulsa «Aceptar condiciones v1» y registra un enlace público de evidencia.",
      href: "/trabajo",
      cta: "Abrir Ficha de Trabajo",
    },
    {
      num: "Paso 4 · Billetera Organización",
      title: "Aprobar entrega: acreditación Soulbound + pago atómico",
      icon: <ShieldCheck className="h-5 w-5 text-[#42E8B4]" />,
      body: "Vuelve en tu extensión a la Billetera 1 (Organización / Aprobador autorizado de tu Org #ID) y pulsa «Aprobar trabajo y ejecutar pago automático». En una sola transacción se emite el NFT Soulbound EIP-5192 y se liberan los fondos a Billetera 2.",
      href: "/trabajo",
      cta: "Aprobar y liquidar",
    },
    {
      num: "Paso 5 · Sin conectar wallet",
      title: "Verificar trayectoria pública e inmutabilidad",
      icon: <FileCheck2 className="h-5 w-5 text-[#42E8B4]" />,
      body: "Abre Perfil Público (incluso desde otro navegador o en incógnito sin wallet) e ingresa la dirección pública de Billetera 2 para comprobar la acreditación vigente, la organización emisora y los enlaces a Snowtrace.",
      href: "/perfil",
      cta: "Consultar Perfil Público",
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 py-12">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill variant="mint" label="Flujo No Custodial · Cero claves privadas solicitadas" />
        </div>
        <h1 className="font-heading text-3xl font-bold text-[#F5F7FB] sm:text-4xl">
          Prueba manual desde la interfaz con dos billeteras
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-[#9AA6BD] sm:text-base">
          Recorrido preparado para que operes directamente desde tu navegador alternando entre{" "}
          <strong className="text-[#F5F7FB]">Billetera 1 (Organización)</strong> y{" "}
          <strong className="text-[#F5F7FB]">Billetera 2 (Colaborador)</strong> en Avalanche Fuji
          (`43113`), sin compartir jamás claves privadas ni semillas.
        </p>
      </div>

      {/* Advertencia de seguridad obligatoria mientras el incidente de Core permanezca abierto */}
      <div className="rounded-3xl border border-[#F4C56A]/50 bg-[#121A30] p-6 space-y-2">
        <div className="flex items-center gap-2 font-heading text-base font-bold text-[#F4C56A]">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>Aviso de seguridad activo sobre Core Wallet</span>
        </div>
        <p className="text-xs leading-relaxed text-[#F5F7FB]/90">
          El incidente por la alerta mostrada en Core Wallet sobre el subdominio de despliegue se
          mantiene <strong>ABIERTO</strong> hasta confirmar que Core permite conectar sin mostrar esa
          advertencia. <strong>No desactives protecciones ni ignores alertas de seguridad</strong>{" "}
          para forzar esta prueba en producción.
        </p>
      </div>

      {/* Pasos guiados */}
      <div className="grid gap-4 md:grid-cols-2">
        {steps.map((s) => (
          <div
            key={s.num}
            className="flex flex-col justify-between rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 space-y-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#42E8B4]">
                  {s.num}
                </span>
                <div className="rounded-xl bg-[#0B1020] p-2">{s.icon}</div>
              </div>
              <h2 className="font-heading text-lg font-bold text-[#F5F7FB]">{s.title}</h2>
              <p className="text-xs leading-relaxed text-[#9AA6BD]">{s.body}</p>
            </div>
            <Link
              href={s.href}
              className="inline-flex items-center gap-1.5 pt-2 text-xs font-semibold text-[#F5F7FB] hover:text-[#42E8B4]"
            >
              <span>{s.cta}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ))}
      </div>

      {/* Verificador de sólo lectura (sin firma) usando únicamente direcciones públicas */}
      <form
        onSubmit={handleCheckLiveProgress}
        className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 sm:p-8 space-y-4"
      >
        <h2 className="font-heading text-xl font-bold text-[#F5F7FB]">
          Verificador de avance en Fuji (solo lectura · direcciones públicas)
        </h2>
        <p className="text-xs text-[#9AA6BD]">
          Opcionalmente pega aquí únicamente las direcciones públicas <code>0x...</code> de ambas
          billeteras para consultar en qué paso va su acuerdo en Avalanche Fuji sin conectar wallet.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={orgWallet}
            onChange={(e) => setOrgWallet(e.target.value)}
            placeholder="0x... Dirección pública Billetera Organización"
            className="rounded-xl border border-[#9AA6BD]/25 bg-[#0B1020] px-3.5 py-2.5 font-mono text-xs text-[#F5F7FB]"
          />
          <input
            type="text"
            value={collabWallet}
            onChange={(e) => setCollabWallet(e.target.value)}
            placeholder="0x... Dirección pública Billetera Colaborador"
            className="rounded-xl border border-[#9AA6BD]/25 bg-[#0B1020] px-3.5 py-2.5 font-mono text-xs text-[#F5F7FB]"
          />
        </div>
        <button
          type="submit"
          disabled={!IS_FUJI_DEPLOYED || checking}
          className="inline-flex items-center gap-2 rounded-xl bg-[#6D4AFF] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#5c37f2] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
          <span>
            {IS_FUJI_DEPLOYED
              ? "Consultar estado entre ambas direcciones en Fuji"
              : "Disponible tras despliegue en Fuji"}
          </span>
        </button>

        {liveState && (
          <div className="rounded-2xl border border-[#42E8B4]/30 bg-[#0B1020]/70 p-4 text-xs space-y-2">
            <p className="text-[#F5F7FB]">
              Organizaciones controladas por {shortAddress(orgWallet)}:{" "}
              <strong>
                {liveState.orgIds.length > 0
                  ? liveState.orgIds.map((id) => `Org #${id}`).join(", ")
                  : "Ninguna registrada aún"}
              </strong>
            </p>
            {liveState.matchingWorks.map((mw) => (
              <div key={mw.workId} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-[#42E8B4]" />
                  Trabajo #{mw.workId} ({mw.roleName}) bajo Org #{mw.orgId}
                </span>
                <Link
                  href={`/trabajo?id=${mw.workId}`}
                  className="font-semibold text-[#42E8B4] hover:underline"
                >
                  {mw.paymentSettled
                    ? `Aprobado y pagado (Credencial #${mw.credentialId})`
                    : "Abrir ficha →"}
                </Link>
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  );
}
