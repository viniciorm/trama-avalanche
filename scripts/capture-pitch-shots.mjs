import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.PITCH_BASE_URL || "https://trama-avalanche.vercel.app";
const manifestPath = path.join(process.cwd(), "src", "lib", "contracts", "deployments.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));

const candidates = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
];
const executablePath = candidates.find((p) => fs.existsSync(p));
if (!executablePath) {
  throw new Error("No se encontró Chrome o Edge local.");
}

const outDir = path.join(process.cwd(), "docs", "evidence", "pitch-shots");
fs.mkdirSync(outDir, { recursive: true });

const collabAddr = manifest.demoEvidence?.collaboratorDemoAddress || "";
const workId = manifest.demoEvidence?.workId || 1;
const ticketId = manifest.demoEvidence?.vipTicketId || 1;

const browser = await chromium.launch({ executablePath, headless: true });
const verificationSummary = [];

try {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await context.newPage();

  // Escena 1 (0:00-0:35): Portada centrada en negocio de colaboradores + contratos verificados Fuji
  await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2200);
  await page.screenshot({ path: path.join(outDir, "01-portada-negocio-colaboradores.png") });
  verificationSummary.push({
    shot: "01-portada-negocio-colaboradores.png",
    url: `${BASE_URL}/`,
    showsActiveFujiBanner: await page.locator("text=Contratos activos en Fuji").isVisible(),
  });

  // Escena 2 (0:35-1:00): Panel de Organización -> Org #1 aislada y Trabajo #1 registrado
  await page.goto(`${BASE_URL}/organizador`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2800);
  await page.screenshot({ path: path.join(outDir, "02-panel-organizacion-y-acuerdos.png") });
  verificationSummary.push({
    shot: "02-panel-organizacion-y-acuerdos.png",
    url: `${BASE_URL}/organizador`,
    showsOrg1AndApprovedWork: await page
      .locator("text=Trabajo aprobado · Pago confirmado")
      .first()
      .isVisible(),
  });

  // Escena 3 (1:00-1:25): Ficha de Trabajo #1 -> Reserva -> Aceptación -> Evidencia -> Aprobación + Pago Atómico + Links Snowtrace
  await page.goto(`${BASE_URL}/trabajo?id=${workId}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(3200);
  await page.screenshot({ path: path.join(outDir, "03-ficha-trabajo-aprobacion-pago-atomico.png") });
  verificationSummary.push({
    shot: "03-ficha-trabajo-aprobacion-pago-atomico.png",
    url: `${BASE_URL}/trabajo?id=${workId}`,
    showsTrabajoAprobado: await page.locator("text=Trabajo aprobado").first().isVisible(),
    showsPagoConfirmado: await page.locator("text=Pago confirmado").first().isVisible(),
    showsTxRegistro: await page.locator("text=Tx Registro").isVisible(),
    showsTxAceptacion: await page.locator("text=Tx Aceptación").isVisible(),
    showsTxEvidencia: await page.locator("text=Tx Entrega Evidencia").isVisible(),
    showsTxPagoAtomico: await page.locator("text=Tx Aprobación + Pago Atómico").isVisible(),
  });

  // Escena 4 (1:25-1:45): Perfil Público sin Wallet -> Acreditación Soulbound #1 + Emisor Org #1 + Evidencia + Historial + Snowtrace
  await page.goto(`${BASE_URL}/perfil/${collabAddr}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(3200);
  await page.screenshot({ path: path.join(outDir, "04-perfil-publico-soulbound-sin-wallet.png") });
  verificationSummary.push({
    shot: "04-perfil-publico-soulbound-sin-wallet.png",
    url: `${BASE_URL}/perfil/${collabAddr}`,
    showsAcreditacionVigente: await page.locator("text=Acreditación vigente").first().isVisible(),
    showsSoulbound1: await page.locator("text=Soulbound #1").isVisible(),
    showsPagoConfirmado002: await page.locator("text=Pago confirmado: 0.02 AVAX").isVisible(),
    showsSnowtraceLink: await page.locator("text=Verificar emisión en Snowtrace").isVisible(),
  });

  // Escena 5 (1:45-2:10): Mi Entrada VIP #1 -> QR + Ingreso acreditado + Atención VIP + Sello Soundcheck acreditado
  await page.goto(`${BASE_URL}/mi-entrada?ticket=${ticketId}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(3200);
  await page.screenshot({ path: path.join(outDir, "05-entrada-vip-qr-y-sellos.png") });
  verificationSummary.push({
    shot: "05-entrada-vip-qr-y-sellos.png",
    url: `${BASE_URL}/mi-entrada?ticket=${ticketId}`,
    showsIngresoAcreditado: await page.locator("text=Ingreso acreditado").first().isVisible(),
    showsExperienciaAcreditada: await page
      .locator("text=Experiencia acreditada")
      .first()
      .isVisible(),
  });

  // Escena 6 (2:10-2:25): Monitor de Llegadas VIP en Panel de Organización
  await page.goto(`${BASE_URL}/organizador`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
  await page.locator("button", { hasText: "3. Llegadas VIP" }).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(outDir, "06-monitor-llegadas-vip-atendida.png") });
  verificationSummary.push({
    shot: "06-monitor-llegadas-vip-atendida.png",
    url: `${BASE_URL}/organizador (Llegadas VIP)`,
    showsVipAtendida: await page.locator("text=Atendida en sala").first().isVisible(),
  });

  console.log(JSON.stringify(verificationSummary, null, 2));
} finally {
  await browser.close();
}
