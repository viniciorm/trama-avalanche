# Auditoría de Seguridad y Reporte de Falso Positivo (Core Wallet / Blockaid)

## 1. Contexto del Incidente

Al pulsar **"Conectar wallet"** desde la extensión **Core Wallet** en `https://trama-avalanche.vercel.app/`, Core Wallet muestra la advertencia preventiva generada por su motor de reputación (Blockaid / Ava Labs Security):

> *"Aplicación fraudulenta. Esta aplicación es maliciosa."*

De acuerdo con el protocolo de seguridad del proyecto:
- **No se desactivan protecciones**, no se recomienda ignorar alertas y no se cambia de dominio ni de wallet para evadir el control.
- **Las pruebas manuales con wallets reales quedan pausadas** hasta confirmar que Core Wallet permite la conexión sin mostrar la advertencia.

---

## 2. Verificación Forense Realizada

### 2.1 Correspondencia exacta entre despliegue y repositorio (`Item 1`)
- **Commit auditado inicialmente en producción:** `8ded9f6c7b2dae7160e00c403459f1ef4f29a78e` (`main` en `https://github.com/viniciorm/trama-avalanche`).
- **Deployment ID verificado en Vercel y GitHub Commit Status:** `dpl_84mG3eVGRVLpn4s1dPXQseXYzLpw` (`state: success`, construido directamente desde GitHub sin artefactos externos).
- **Lista negra estática comunitaria (`MetaMask/eth-phishing-detect`):** Se verificó contra `src/config.json` oficial (`1.934` entradas `*.vercel.app` listadas); `trama-avalanche.vercel.app` **NO figura en ninguna lista negra estática**. La alerta proviene de la heurística dinámica en tiempo real de Blockaid.

### 2.2 Inspección de solicitudes de conexión, firmas, permisos y transacciones (`Item 2`)
Se descargaron e inspeccionaron los **15 paquetes JavaScript estáticos (`906.830` bytes)** servidos por `https://trama-avalanche.vercel.app/_next/static/chunks/`:
- **Al cargar la página:** `wagmi` disparaba `eip6963:requestProvider` (evento DOM local de solo lectura) y consultaba almacenamiento local de reconexión. **Cero firmas, cero transacciones, cero aprobaciones.**
- **Al pulsar "Conectar wallet":** Únicamente se invocaba `eth_requestAccounts` y `eth_chainId` sobre el proveedor inyectado.
- **Ausencia total de vectores de drenaje:**
  - `0` llamadas a `personal_sign`, `eth_sign` o `eth_signTypedData_v4` en todo el bundle compilado.
  - `0` llamadas a `setApprovalForAll`, `permit` o transferencias silenciosas al conectar.
  - Las únicas escrituras (`claimTicket`, `validateEntry`, `validateExperience`, `createWorkOrder`, `fundWorkEscrow`, `acceptWorkTerms`, `submitWorkEvidence`, `approveWork`, `revokeCredential`, y `approve` puntual sobre ERC-20 cuando la organización fondea una reserva en tokens) ocurren exclusivamente por acción explícita en formularios posteriores.

### 2.3 Revisión de dependencias y recursos de terceros (`Item 3`)
- **Dependencias de cliente en producción (`package.json`):** `next@15.5.29`, `react@19.3.1`, `react-dom@19.3.1`, `viem@2.58.8`, `wagmi@2.19.5`, `@tanstack/react-query@5.108.4`, `lucide-react@0.475.0`, `qrcode.react@4.2.0`.
- **Únicos dominios externos presentes en el bundle:**
  - `https://api.avax-test.network/ext/bc/C/rpc` (RPC público oficial de Avalanche Fuji).
  - `https://testnet.snowtrace.io` y `https://api-testnet.snowtrace.io` (Explorador oficial Fuji).
  - `https://images.unsplash.com` (3 fotografías editoriales estáticas).
- **Cero scripts externos de terceros, cero analítica invasiva y cero código ofuscado.**

### 2.4 Hallazgos corregidos en nuestro propio código (`Item 4`)
Aunque no existía código malicioso, se detectaron y corrigieron tres aspectos técnicos que pueden activar heurísticas estrictas de detección anti-suplantación en wallets modernas:
1. **Conector personalizado con nombre `"Core Wallet"` (`src/lib/wagmi.ts`):** La versión inicial envolvía manualmente `window.avalanche ?? window.ethereum` dentro de un conector `injected()` declarando `id: "core-avalanche"` y `name: "Core Wallet"`, en lugar de usar exclusivamente el anuncio autenticado **EIP-6963** (`rdns: "app.core.extension"`) emitido por la propia extensión Core. **Corregido:** Se eliminó el envoltorio manual y se dejó descubrimiento nativo EIP-6963 puro + `noopStorage` (cero persistencia en `localStorage` y cero sondeo automático al abrir la web).
2. **Diálogo explícito previo a `eth_requestAccounts` (`src/components/Header.tsx`):** Ahora pulsar **"Conectar wallet"** abre primero un cuadro informativo que muestra el proveedor EIP-6963 real detectado y detalla exactamente qué permiso se pedirá (`eth_requestAccounts` + `eth_chainId`, sin firmas ni aprobaciones).
3. **Cabeceras HTTP de seguridad estrictas y `security.txt` (`next.config.ts`, `public/.well-known/security.txt`):** Se añadieron `Content-Security-Policy` restrictiva, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` y `/.well-known/security.txt` apuntando al repositorio público.

### 2.5 Causa raíz del Falso Positivo en Blockaid
Los clasificadores heurísticos en tiempo real de Blockaid marcan preventivamente subdominios gratuitos `*.vercel.app` recién creados (`< 24 h`) cuyo nombre contiene la marca de una red blockchain principal (**`avalanche`** dentro de `trama-avalanche.vercel.app`) y solicitan `eth_requestAccounts`, debido al alto volumen histórico de campañas de phishing del tipo `*-avalanche.vercel.app`.

---

## 3. Plantilla Lista para Enviar a Blockaid y Soporte de Core Wallet (`Item 5`)

### Canal 1 — Portal Oficial de Falsos Positivos de Blockaid
- **URL del formulario:** https://report.blockaid.io/ (seleccionar **"Mistake / Report a false positive"** o **"Project Verification"**)
- **Domain / URL:** `https://trama-avalanche.vercel.app/`
- **Chain:** `Avalanche Fuji Testnet (Chain ID: 43113)`
- **Wallet affected:** `Core Wallet (Ava Labs browser extension)`
- **Commit SHA de código endurecido desplegado:** `0130c19e8d68e1e5af25f52a830726fedb930d32` (Vercel Deployment `dpl_ZbDVgAdFpyQJi32D4PjDxiHYpKPa`)
- **Captura adjunta:** `docs/evidence/trama-vercel-verified-capture.png` (`https://github.com/viniciorm/trama-avalanche/blob/main/docs/evidence/trama-vercel-verified-capture.png`)

**Texto técnico sugerido (en inglés para revisión rápida del equipo de seguridad de Blockaid / Ava Labs):**

```text
Subject: False Positive Report — Legitimate Avalanche Hackathon MVP (https://trama-avalanche.vercel.app)

Hello Blockaid & Ava Labs Security Team,

Our open-source hackathon project "TRAMA", built today for the official Chile Team1 Avalanche Hackathon ("De la prueba de concepto al prototipo funcional", Track: Digital Identity & Reputation), is triggering a false-positive "Deceptive / Malicious application" alert in Core Wallet when requesting wallet connection.

1. Flagged URL: https://trama-avalanche.vercel.app/
2. Public Open-Source Repository: https://github.com/viniciorm/trama-avalanche
3. Security Contact Manifest: https://trama-avalanche.vercel.app/.well-known/security.txt
4. Target Network: Avalanche Fuji Testnet ONLY (Chain ID 43113, RPC https://api.avax-test.network/ext/bc/C/rpc)
5. Exact Wallet Requests Performed:
   - On page load: Zero EIP-1193 RPC calls (noopStorage; passive EIP-6963 provider announcement only).
   - On user click in connection modal: Standard `eth_requestAccounts` and `eth_chainId` via authentic EIP-6963 connector (`app.core.extension`).
   - Zero `personal_sign`, zero `eth_signTypedData_v4`, zero blind signatures, and zero `setApprovalForAll` or `permit` calls anywhere in the codebase.
6. Likely Heuristic Trigger: Newly created `*.vercel.app` subdomain containing the word `avalanche` (`trama-avalanche.vercel.app`) for the Team1 Avalanche Hackathon.

Please review our public repository and whitelist https://trama-avalanche.vercel.app/ so judges and testers using Core Wallet on Avalanche Fuji can evaluate the prototype safely. Thank you!
```

### Canal 2 — Soporte Directo de Core / Team1 Chile (en sala)
- **Soporte Core Wallet (Ava Labs):** https://support.avax.network/ (chat / ticket indicando el mismo texto y adjuntando la captura y commit).
- **Mentores presenciales de Team1 Chile:** Compartir el enlace del repositorio `https://github.com/viniciorm/trama-avalanche` y el ticket de `report.blockaid.io` para escalado directo con el equipo de DevRel de Ava Labs.
