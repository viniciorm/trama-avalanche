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

const shots = [
  { file: "01-portada-negocio-colaboradores.png", url: `${BASE_URL}/` },
  { file: "02-panel-organizacion-y-reservas.png", url: `${BASE_URL}/organizador` },
  { file: "03-ficha-trabajo-aprobacion-pago.png", url: `${BASE_URL}/trabajo?id=${workId}` },
  ...(collabAddr
    ? [
        {
          file: "04-perfil-publico-sin-wallet.png",
          url: `${BASE_URL}/perfil/${collabAddr}`,
        },
      ]
    : [{ file: "04-directorio-perfiles-publicos.png", url: `${BASE_URL}/perfil` }]),
  { file: "05-entrada-vip-qr-sellos.png", url: `${BASE_URL}/mi-entrada?ticket=${ticketId}` },
  { file: "06-guia-dos-billeteras.png", url: `${BASE_URL}/prueba-guiada` },
];

const browser = await chromium.launch({ executablePath, headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  for (const s of shots) {
    await page.goto(s.url, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    const fullOut = path.join(outDir, s.file);
    await page.screenshot({ path: fullOut, fullPage: false });
    console.log("Captured:", fullOut);
  }
} finally {
  await browser.close();
}
