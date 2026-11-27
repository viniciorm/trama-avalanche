"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { isAddress } from "viem";
import { Search, ShieldCheck, ArrowRight, Globe } from "lucide-react";
import {
  DEPLOYMENT_META,
  IS_FUJI_DEPLOYED,
  TRAMA_CREDENTIALS_ADDRESS,
  fujiPublicClient,
  shortAddress,
} from "@/lib/contracts/client";
import { TRAMA_CREDENTIALS_ABI } from "@/lib/contracts/abis";
import { StatusPill } from "@/components/StatusPill";

export default function PerfilIndexPage() {
  const router = useRouter();
  const [searchAddr, setSearchAddr] = useState("");
  const [searchErr, setSearchErr] = useState<string | null>(null);
  const [collaborators, setCollaborators] = useState<
    Array<{ address: string; roles: string[]; count: number }>
  >([]);

  useEffect(() => {
    if (!IS_FUJI_DEPLOYED) return;
    (async () => {
      try {
        const works = await fujiPublicClient.readContract({
          address: TRAMA_CREDENTIALS_ADDRESS,
          abi: TRAMA_CREDENTIALS_ABI,
          functionName: "getAllWorks",
        });

        const grouped = new Map<string, { address: string; roles: Set<string>; count: number }>();
        for (const w of works) {
          const key = w.collaborator.toLowerCase();
          const entry = grouped.get(key) ?? {
            address: w.collaborator,
            roles: new Set<string>(),
            count: 0,
          };
          entry.roles.add(w.roleName);
          entry.count += 1;
          grouped.set(key, entry);
        }
        setCollaborators(
          Array.from(grouped.values()).map((g) => ({
            address: g.address,
            roles: Array.from(g.roles),
            count: g.count,
          }))
        );
      } catch {
        // ignore
      }
    })();
  }, []);

  const demoCollab = (
    DEPLOYMENT_META.demoEvidence as { collaboratorDemoAddress?: string } | null
  )?.collaboratorDemoAddress;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = searchAddr.trim();
    if (!isAddress(clean)) {
      setSearchErr("Ingresa una dirección EVM válida (0x...) para consultar su trayectoria.");
      return;
    }
    setSearchErr(null);
    router.push(`/perfil/${clean}`);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 py-12">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill variant="mint" label="Consulta abierta · No requiere conectar wallet" />
        </div>
        <h1 className="font-heading text-3xl font-bold text-[#F5F7FB] sm:text-4xl">
          Verificación pública de trayectoria profesional
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[#9AA6BD] sm:text-base">
          Cualquier productor, agencia o futuro contratante puede verificar las participaciones
          acreditadas de un colaborador directamente contra{" "}
          <strong className="text-[#F5F7FB]">Avalanche Fuji C-Chain</strong>, identificando qué
          organización emitió cada acreditación, quién aprobó la entrega y si permanece vigente.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-3xl border border-[#9AA6BD]/20 bg-[#121A30] p-6 sm:p-8 space-y-4"
      >
        <label className="block text-xs font-semibold uppercase tracking-wider text-[#9AA6BD]">
          Consultar billetera de colaborador profesional
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={searchAddr}
            onChange={(e) => setSearchAddr(e.target.value)}
            placeholder="0x... dirección del colaborador"
            className="flex-1 rounded-xl border border-[#9AA6BD]/25 bg-[#0B1020] px-4 py-3 font-mono text-sm text-[#F5F7FB] focus:border-[#6D4AFF] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#6D4AFF] px-6 py-3 text-sm font-semibold text-white hover:bg-[#5c37f2]"
          >
            <Search className="h-4 w-4" />
            <span>Consultar trayectoria</span>
          </button>
        </div>
        {searchErr && <p className="text-xs text-rose-300">{searchErr}</p>}

        {demoCollab && (
          <div className="pt-2">
            <Link
              href={`/perfil/${demoCollab}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#42E8B4] hover:underline"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>
                Abrir perfil de demostración con evidencia real en Fuji ({shortAddress(demoCollab)})
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </form>

      {/* Colaboradores detectados on-chain */}
      <div className="space-y-4">
        <h2 className="font-heading text-xl font-bold text-[#F5F7FB]">
          Colaboradores con registros en el contrato
        </h2>
        {collaborators.length === 0 ? (
          <div className="rounded-2xl border border-[#9AA6BD]/15 bg-[#121A30] p-6 text-sm text-[#9AA6BD]">
            {IS_FUJI_DEPLOYED
              ? "Aún no hay colaboradores registrados o ingresa cualquier dirección 0x... arriba."
              : "Una vez desplegado en Fuji, aquí se listarán automáticamente los colaboradores con trabajos y acreditaciones registradas."}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {collaborators.map((c) => (
              <Link
                key={c.address}
                href={`/perfil/${c.address}`}
                className="group rounded-2xl border border-[#9AA6BD]/20 bg-[#121A30] p-5 transition hover:border-[#42E8B4]/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-[#F5F7FB] group-hover:text-[#42E8B4]">
                    <ShieldCheck className="h-4 w-4 text-[#42E8B4]" />
                    <span>{shortAddress(c.address)}</span>
                  </span>
                  <span className="text-xs text-[#9AA6BD]">
                    {c.count} {c.count === 1 ? "participación" : "participaciones"}
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#9AA6BD]">
                  Funciones: <strong className="text-[#F5F7FB]">{c.roles.join(" · ")}</strong>
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
