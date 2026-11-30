import type { Metadata } from "next";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/space-grotesk/700.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Header } from "@/components/Header";
import Link from "next/link";
import Image from "next/image";

export const metadata: Metadata = {
  title: "TRAMA — Experiencias y trayectoria verificables en Avalanche",
  description:
    "Accede a eventos, acredita tu trabajo y construye tu trayectoria. Plataforma sobre Avalanche Fuji C-Chain para gestión de colaboradores, trayectoria profesional acreditada, pagos automáticos y accesos VIP.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="min-h-screen flex flex-col bg-[#0B1020] text-[#F5F7FB]">
        <Providers>
          <Header />
          <main className="flex-1">{children}</main>
          <footer className="mt-16 border-t border-[#9AA6BD]/15 bg-[#121A30]/60 py-10">
            <div className="mx-auto flex max-w-6xl flex-col justify-between gap-6 px-4 sm:flex-row sm:items-center">
              <div className="space-y-2">
                <Image
                  src="/brand/trama-logo-white.svg"
                  alt="TRAMA"
                  width={132}
                  height={34}
                />
                <p className="text-sm font-medium text-[#F5F7FB]">
                  Tu participación deja huella.
                </p>
                <p className="text-xs text-[#9AA6BD]">
                  Experiencias y trayectoria verificables · Avalanche Fuji C-Chain (43113) · Sin información personal sensible en blockchain.
                </p>
              </div>
              <div className="flex flex-wrap gap-4 text-xs text-[#9AA6BD]">
                <Link href="/" className="hover:text-[#F5F7FB]">
                  Inicio y Negocio
                </Link>
                <Link href="/organizador" className="hover:text-[#F5F7FB]">
                  Organización y Pagos
                </Link>
                <Link href="/trabajo" className="hover:text-[#F5F7FB]">
                  Ficha de Trabajo
                </Link>
                <Link href="/perfil" className="hover:text-[#F5F7FB]">
                  Perfiles Públicos
                </Link>
                <Link href="/mi-entrada" className="hover:text-[#F5F7FB]">
                  Entradas y VIP
                </Link>
                <Link href="/prueba-guiada" className="hover:text-[#F5F7FB]">
                  Prueba 2 Wallets
                </Link>
              </div>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
