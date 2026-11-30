import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const TARGET_URL = process.env.AUDIT_URL || "http://localhost:3099/";

const candidates = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
];

const executablePath = candidates.find((p) => fs.existsSync(p));
if (!executablePath) {
  throw new Error("No se encontró binario local de Chrome o Edge para ejecutar playwright-core.");
}

async function runScenario(browser, supportWalletRequestPermissions, saveScreenshot) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 840 } });
  const page = await context.newPage();

  await page.addInitScript((supportsPermissions) => {
    let seq = 0;
    let pendingReject = null;

    window.__tramaEip1193Audit = {
      phase: "1_CARGA_INICIAL",
      userAgent: navigator.userAgent,
      domEvents: [],
      listenerEvents: [],
      eip1193Requests: [],
      triggerCancel4001: () => {
        if (pendingReject) {
          const err = new Error("User rejected the request.");
          err.code = 4001;
          pendingReject(err);
          pendingReject = null;
          return true;
        }
        return false;
      },
    };

    function createInstrumentedProvider(label) {
      const listeners = new Map();
      return {
        isAvalanche: label.includes("Core"),
        request(args) {
          const method = args?.method ?? "UNKNOWN";
          const params = args?.params ?? null;
          const entry = {
            seq: ++seq,
            phase: window.__tramaEip1193Audit.phase,
            provider: label,
            method,
            params,
            outcome: "pending",
          };
          window.__tramaEip1193Audit.eip1193Requests.push(entry);

          if (method === "wallet_requestPermissions") {
            if (supportsPermissions) {
              return new Promise((_resolve, reject) => {
                pendingReject = (err) => {
                  entry.outcome = `rejected_${err.code}: ${err.message}`;
                  reject(err);
                };
              });
            }
            const unsupported = new Error("Method wallet_requestPermissions not supported");
            unsupported.code = 4200;
            entry.outcome = `rejected_4200: ${unsupported.message}`;
            return Promise.reject(unsupported);
          }

          if (method === "eth_requestAccounts") {
            return new Promise((_resolve, reject) => {
              pendingReject = (err) => {
                entry.outcome = `rejected_${err.code}: ${err.message}`;
                reject(err);
              };
            });
          }

          if (method === "eth_chainId") {
            entry.outcome = "resolved: 0xa869";
            return Promise.resolve("0xa869");
          }

          if (method === "eth_accounts") {
            entry.outcome = "resolved: []";
            return Promise.resolve([]);
          }

          const unsupported = new Error(`Unsupported method in audit harness: ${method}`);
          unsupported.code = 4200;
          entry.outcome = `rejected_4200: ${unsupported.message}`;
          return Promise.reject(unsupported);
        },
        on(eventName, cb) {
          window.__tramaEip1193Audit.listenerEvents.push({
            phase: window.__tramaEip1193Audit.phase,
            provider: label,
            action: "on",
            eventName,
          });
          listeners.set(eventName, cb);
        },
        removeListener(eventName) {
          window.__tramaEip1193Audit.listenerEvents.push({
            phase: window.__tramaEip1193Audit.phase,
            provider: label,
            action: "removeListener",
            eventName,
          });
          listeners.delete(eventName);
        },
      };
    }

    const coreProvider = createInstrumentedProvider("Core EIP-6963 (app.core.extension)");
    const fallbackInjectedProvider = createInstrumentedProvider(
      "window.ethereum (respaldo EIP-1193)"
    );

    window.ethereum = fallbackInjectedProvider;
    window.avalanche = coreProvider;

    window.addEventListener("eip6963:requestProvider", () => {
      window.__tramaEip1193Audit.domEvents.push({
        phase: window.__tramaEip1193Audit.phase,
        event: "eip6963:requestProvider recibido desde la dApp",
      });
      window.__tramaEip1193Audit.domEvents.push({
        phase: window.__tramaEip1193Audit.phase,
        event: "eip6963:announceProvider emitido -> Core (app.core.extension)",
      });
      window.dispatchEvent(
        new CustomEvent("eip6963:announceProvider", {
          detail: Object.freeze({
            info: {
              uuid: "eab0c100-0000-4000-8000-00000000c0ae",
              name: "Core",
              icon: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIzMiIgaGVpZ2h0PSIzMiI+PHJlY3Qgd2lkdGg9IjMyIiBoZWlnaHQ9IjMyIiByeD0iOCIgZmlsbD0iI0U4NDE0MiIvPjwvc3ZnPg==",
              rdns: "app.core.extension",
            },
            provider: coreProvider,
          }),
        })
      );
    });
  }, supportWalletRequestPermissions);

  // 1. Carga inicial
  await page.goto(TARGET_URL, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  const countAfterLoad = await page.evaluate(
    () => window.__tramaEip1193Audit.eip1193Requests.length
  );

  // 2. Apertura del selector
  await page.evaluate(() => {
    window.__tramaEip1193Audit.phase = "2_APERTURA_SELECTOR";
  });
  await page.getByRole("button", { name: "Conectar wallet", exact: true }).click();
  await page.waitForTimeout(450);

  const modalConnectors = await page.evaluate(() => {
    const dlg = document.querySelector('[role="dialog"]');
    if (!dlg) return [];
    return Array.from(dlg.querySelectorAll("button"))
      .map((b) => b.textContent?.trim() || "")
      .filter((t) => t.length > 0);
  });
  const countAfterSelector = await page.evaluate(
    () => window.__tramaEip1193Audit.eip1193Requests.length
  );

  // 3. Elección de Core
  await page.evaluate(() => {
    window.__tramaEip1193Audit.phase = "3_ELECCION_CORE";
  });
  await page.locator('[role="dialog"] button', { hasText: "Core" }).first().click();
  await page.waitForTimeout(350);
  const countAfterChooseCore = await page.evaluate(
    () => window.__tramaEip1193Audit.eip1193Requests.length
  );

  // 4. Cancelación (4001)
  const cancelTriggered = await page.evaluate(() => {
    window.__tramaEip1193Audit.phase = "4_CANCELACION_4001";
    return window.__tramaEip1193Audit.triggerCancel4001();
  });
  await page.waitForTimeout(600);

  if (saveScreenshot) {
    const outDir = path.join(process.cwd(), "docs", "evidence");
    fs.mkdirSync(outDir, { recursive: true });
    await page.screenshot({
      path: path.join(outDir, "trama-eip1193-cancel-capture.png"),
      fullPage: false,
    });
  }

  const finalAudit = await page.evaluate(() => ({
    userAgent: window.__tramaEip1193Audit.userAgent,
    domEvents: window.__tramaEip1193Audit.domEvents,
    listenerEvents: window.__tramaEip1193Audit.listenerEvents,
    eip1193Requests: window.__tramaEip1193Audit.eip1193Requests,
    dialogTextAfterCancel:
      document.querySelector('[role="dialog"]')?.textContent?.replace(/\s+/g, " ").trim() ?? "",
  }));

  await context.close();

  return {
    mode: supportWalletRequestPermissions
      ? "EIP-2255 habilitado (wallet_requestPermissions soportado, igual a Core/MetaMask de escritorio)"
      : "EIP-1193 básico (sin wallet_requestPermissions -> fallback automático a eth_requestAccounts)",
    phaseRequestCounts: {
      "1_CARGA_INICIAL": countAfterLoad,
      "2_APERTURA_SELECTOR": countAfterSelector - countAfterLoad,
      "3_ELECCION_CORE": countAfterChooseCore - countAfterSelector,
      "4_CANCELACION_4001_ADICIONALES":
        finalAudit.eip1193Requests.length - countAfterChooseCore,
    },
    cancelTriggered4001: cancelTriggered,
    modalConnectorsRendered: modalConnectors,
    domDiscoveryEvents: finalAudit.domEvents,
    listenerEvents: finalAudit.listenerEvents,
    eip1193Requests: finalAudit.eip1193Requests,
    dialogTextAfterCancel: finalAudit.dialogTextAfterCancel,
  };
}

const browser = await chromium.launch({ executablePath, headless: true });
try {
  const scenarioEip2255 = await runScenario(browser, true, true);
  const scenarioFallback = await runScenario(browser, false, false);

  const fullReport = {
    verifiedAt: new Date().toISOString(),
    targetUrl: TARGET_URL,
    browserBinary: path.basename(executablePath),
    browserVersion: browser.version(),
    userAgent: scenarioEip2255.eip1193Requests ? undefined : "",
    environmentAndCoreVersion: {
      browser: `Google Chrome / Chromium ${browser.version()} (Windows 10/11 x64)`,
      coreExtensionInAutomatedProfile:
        "No instalada en el perfil aislado de pruebas automatizadas (se instrumentó proveedor EIP-6963 con rdns 'app.core.extension', ID oficial Chrome Web Store 'agoakfejjabomempkjlepdflaleeobhb').",
      actionRequiredOnRealDevice:
        "Registrar la versión exacta instalada de Core Extension en el navegador de Vinicio (chrome://extensions -> Core) al validar el flujo real.",
    },
    scenarios: {
      eip2255StandardCoreBehavior: scenarioEip2255,
      eip1193FallbackBehavior: scenarioFallback,
    },
    screenshotSaved: "docs/evidence/trama-eip1193-cancel-capture.png",
  };

  console.log(JSON.stringify(fullReport, null, 2));
} finally {
  await browser.close();
}
