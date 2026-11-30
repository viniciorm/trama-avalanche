# Informe Técnico de Auditoría y Solicitud de Revisión (Core Wallet / Blockaid)

- **Estado del incidente:** **ABIERTO (NO RESUELTO)**
- **URL evaluada:** `https://trama-avalanche.vercel.app/`
- **Repositorio público:** `https://github.com/viniciorm/trama-avalanche`
- **Criterio de cierre:** Este incidente **no se marcará como resuelto** hasta comprobar directamente en Core Wallet (con todas sus protecciones activas, sin ignorar advertencias ni cambiar de dominio o wallet) que el flujo de conexión procede sin mostrar la alerta *"Aplicación fraudulenta. Esta aplicación es maliciosa."*

---

## 1. Diagnóstico Actual: Causa No Determinada e Hipótesis

- **Estado de la causa:** **Causa no determinada.** Dado que las reglas exactas de puntuación y telemetría de Blockaid / Core Wallet operan fuera del cliente en infraestructura propietaria de terceros, no es posible confirmar de forma concluyente desde nuestro entorno qué señal disparó la advertencia.
- **Comprobación en listas estáticas públicas:** Al consultar `MetaMask/eth-phishing-detect` (`src/config.json`, con `1.934` entradas `*.vercel.app`), la cadena `trama-avalanche` no aparece listada.
- **Hipótesis principal de trabajo (no confirmada):** Es plausible que heurísticas automáticas sobre subdominios compartidos recién creados (`*.vercel.app`) que contienen el nombre de una red principal (`avalanche` en `trama-avalanche.vercel.app`) y solicitan acceso a cuentas activen una alerta preventiva como **posible falso positivo**. Otras hipótesis no descartables incluyen reputación compartida de IP/subdominio en hosting gratuito o sensibilidad heurística frente al conector personalizado que existía en el primer despliegue (`8ded9f6`).

---

## 2. Correcciones Técnicas sobre EIP-6963, Respaldo `injected()` y `reconnectOnMount={false}`

1. **Naturaleza real de EIP-6963:** Se corrige cualquier formulación previa imprecisa: **EIP-6963 es únicamente un estándar de descubrimiento de múltiples proveedores inyectados en la ventana del navegador** (`eip6963:requestProvider` / `eip6963:announceProvider`); **no autentica criptográficamente** que una extensión sea legítima ni valida el dominio ante la wallet.
2. **Conector de respaldo conservado:** En `src/lib/wagmi.ts` se eliminó el envoltorio manual que renombraba `window.avalanche ?? window.ethereum` como `"Core Wallet"`, dejando `multiInjectedProviderDiscovery: true` para listar los proveedores anunciados por EIP-6963 y **conservando explícitamente `injected({ shimDisconnect: false })` como conector EIP-1193 de respaldo** para navegadores donde no exista anuncio EIP-6963.
3. **Cero reconexión automática al montar:** En `src/components/Providers.tsx` se configuró `<WagmiProvider config={wagmiConfig} reconnectOnMount={false}>` junto con `storage: createStorage({ storage: noopStorage })` en `src/lib/wagmi.ts`.

---

## 3. Verificación Dinámica Mediante Registro de Solicitudes EIP-1193

En lugar de limitarse a buscar cadenas dentro de los bundles compilados, se implementó y ejecutó un arnés reproducible con `playwright-core` (`scripts/verify-eip1193-flow.mjs`) contra el servidor de producción local (`next start`), registrando en tiempo de ejecución cada invocación a `provider.request(...)`, suscripción de eventos y eventos DOM en las cuatro fases solicitadas.

### 3.1 Entorno de ejecución y versión de navegador / Core
- **Navegador verificado en la traza automatizada:** `Google Chrome / Chromium 157.0.8103.52` (`Windows 10/11 x64`, binario local `chrome.exe`).
- **Versión de Core Wallet:**
  - En el perfil aislado de pruebas automatizadas **no se encuentra preinstalada la extensión propietaria Core** (`ID Chrome Web Store: agoakfejjabomempkjlepdflaleeobhb`); el script instrumentó un proveedor EIP-6963 (`rdns: "app.core.extension"`, `name: "Core"`) y `window.ethereum` para interceptar cada llamada emitida por `wagmi@2.19.5` / `@wagmi/core@2.22.1`.
  - **Campo pendiente de consignar antes de enviar el reporte externo:** Versión exacta de **Core Extension** instalada en el navegador de Vinicio donde apareció la alerta (consultable en `chrome://extensions` → detalle de **Core**): **`[PENDIENTE COMPLETAR EN EQUIPO DE VINICIO: Core vX.Y.Z / Navegador vX.Y.Z]`**.

### 3.2 Resultados observados por fase (`docs/evidence/eip1193-runtime-trace.json`)

| Fase evaluada | Llamadas `provider.request(...)` | Otros eventos observados en el proveedor / DOM |
|---|---|---|
| **1. Carga inicial (`/` con `reconnectOnMount={false}`)** | **`0` llamadas** | Eventos DOM `eip6963:requestProvider` y `eip6963:announceProvider`. `@wagmi/core` registra dos listeners pasivos: `provider.on("connect")` y `provider.on("accountsChanged")`. |
| **2. Apertura del selector (`clic en "Conectar wallet"`)** | **`0` llamadas** | El modal renderiza ambos conectores: `Core (EIP-6963 · app.core.extension)` y `Proveedor inyectado (respaldo EIP-1193) injected()`. |
| **3. Elección de Core (`clic en "Core"`)** | **`1` llamada** en modo EIP-2255 (`2` si el proveedor devuelve `4200`) | **Hallazgo relevante detectado por la traza dinámica:** `@wagmi/core@2.22.1` crea internamente los conectores EIP-6963 con `shimDisconnect: true` por defecto, por lo que al elegir `Core` invoca primero **`wallet_requestPermissions` con `params: [{ "eth_accounts": {} }]`**. Solo si el proveedor responde `4200` (método no soportado), cae en respaldo a **`eth_requestAccounts`**. No se observan llamadas de firma (`personal_sign`, `eth_signTypedData_v4`) ni transacciones. |
| **4. Cancelación por el usuario (`error EIP-1193 4001`)** | **`0` llamadas adicionales** tras el rechazo | El rechazo `4001 ("User rejected the request.")` detiene el flujo sin reintentos automáticos ni llamadas a `eth_chainId`, mostrando `"Conexión cancelada en la wallet."` en el modal. |

> **Nota sobre las capturas de evidencia:** Tanto `docs/evidence/trama-vercel-verified-capture.png` como `docs/evidence/trama-eip1193-cancel-capture.png` demuestran únicamente el comportamiento de la nueva interfaz del selector y el manejo local de la cancelación `4001`; **no demuestran que Core haya retirado la alerta sobre el dominio**.

---

## 4. Hallazgos Verificables vs. Limitaciones del Análisis

### Lo que sí está verificado empíricamente
1. **Compilación y tipado limpios:** `next build` (`Next.js 15.5.29`) genera las 10 rutas de producción con código de salida `0` (ver salida literal en Sección 5.1).
2. **Aislamiento de permisos multi-organización y controles contractuales:** `hardhat test` aprueba `17/17` pruebas locales sobre EVM `cancun` (ver Sección 5.2), incluyendo el rechazo de concesión de permisos, modificaciones, fondeo, aprobaciones y revocaciones cruzadas entre dos organizaciones independientes.
3. **Comportamiento de red y proveedor en cliente:** Con `reconnectOnMount={false}` y `noopStorage`, la carga inicial y la apertura del modal producen `0` llamadas RPC EIP-1193 hacia la wallet; al elegir `Core` solo se emite `wallet_requestPermissions({ eth_accounts: {} })` (con fallback a `eth_requestAccounts`).
4. **Cabeceras HTTP servidas:** `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` y `Referrer-Policy` verificadas en respuesta HTTP.

### Limitaciones explícitas (por qué no se hacen afirmaciones absolutas)
1. **Opacidad del clasificador externo:** No tenemos visibilidad sobre el motor heurístico interno de Blockaid / Ava Labs ni sobre historiales previos de reputación compartida en `*.vercel.app`.
2. **Dependencias npm de terceros:** Aunque `pnpm list --prod` muestra paquetes estándar del ecosistema (`next`, `react`, `viem`, `wagmi`, `@tanstack/react-query`, `lucide-react`, `qrcode.react`) y no se observaron llamadas inesperadas en la traza dinámica, una auditoría de aplicación no equivale a una auditoría formal línea por línea de todas las subdependencias de `node_modules`.
3. **Diferencia entre proveedor instrumentado y extensión real:** La traza dinámica local modela respuestas estándar EIP-6963 / EIP-2255 / EIP-1193 (`4001`), pero la verificación definitiva debe efectuarse con la extensión real **Core Wallet** instalada cuando el proveedor de seguridad revise el dominio, sin desactivar protecciones.

---

## 5. Salidas Literales de Compilación y Comprobaciones

### 5.1 Salida exitosa final de `pnpm build` (`Next.js 15.5.29`)
```text
> trama-avalanche@0.1.0 build C:\Users\marco\Documents\GitHub\Proyecto Avalanche
> next build

   ▲ Next.js 15.5.29
   - Environments: .env.local

   Creating an optimized production build ...
 ✓ Compiled successfully in 20.7s
   Linting and checking validity of types ...
   Collecting page data ...
   Generating static pages (0/10) ...
 ✓ Generating static pages (10/10)
   Finalizing page optimization ...
   Collecting build traces ...

Route (app)                                 Size  First Load JS
┌ ○ /                                    7.76 kB         231 kB
├ ○ /_not-found                            994 B         103 kB
├ ƒ /evidencia-demo/[slug]                 174 B         111 kB
├ ○ /icon.svg                                0 B            0 B
├ ○ /mi-entrada                          12.2 kB         221 kB
├ ○ /organizador                         9.99 kB         228 kB
├ ○ /perfil                              2.83 kB         209 kB
├ ƒ /perfil/[address]                     4.3 kB         210 kB
├ ○ /prueba-guiada                       4.16 kB         210 kB
└ ○ /trabajo                             7.54 kB         225 kB
+ First Load JS shared by all             102 kB
```

### 5.2 Salida exitosa final de `pnpm --dir contracts test` (`17 passing`)
```text
  TRAMA — Recorridos Completos, Controles y Aislamiento Multi-Organizacion
    Recorrido A: Asistente VIP y General
      √ Completa el recorrido VIP de extremo a extremo: emision, ingreso, alerta VIP, atencion y sellos (1502ms)
      √ [Prueba 1] Bloquea operador no autorizado al validar ingreso o experiencia
      √ [Prueba 2] Impide reutilizar el mismo acceso (acceso repetido)
      √ [Prueba 3] Impide que una entrada General utilice un beneficio exclusivo VIP
    Recorrido B: Colaborador Profesional, Pago Automatico y Acreditacion Soulbound
      √ Completa el caso de la fotografa con reserva en AVAX, aprobacion atomica, pago y perfil publico (112ms)
      √ Soporta otros roles reutilizables (Sonidista) y liquidacion atomica en ERC-20 (tUSD)
      √ [Prueba 4] Bloquea aprobacion de trabajo por alguien sin permisos en la organizacion
      √ [Prueba 5] Bloquea entrega o aprobacion de un trabajo sin aceptacion previa
      √ [Prueba 6] Bloquea deposito incompleto y aprobacion con fondos insuficientes en reserva
      √ [Prueba 7] Impide pago duplicado e intentos concurrentes (reentrancy) (90ms)
      √ [Prueba 8] Exige nueva aceptacion ante cambio de monto o destinatario y bloquea parametros alterados
      √ [Prueba 9] Revierte atomicamente ante fallo de transferencia sin marcar Pagado
      √ [Prueba 10] Permite revocar acreditacion con motivo, conserva historial y NO revierte el pago confirmado (58ms)
    Aislamiento Estricto de Permisos entre Dos Organizaciones Diferentes
      √ [Aislamiento 1] Solo el propietario raiz de una organizacion puede conceder permisos en ella (ni otra org ni gestores delegados ni el deployer)
      √ [Aislamiento 2] Rechaza creacion, fondeo y modificacion cruzada de condiciones entre Organizacion A y Organizacion B
      √ [Aislamiento 3] Rechaza aprobaciones cruzadas: aprobadores de Org B (y gestores sin rol aprobador) no pueden aprobar trabajos de Org A
      √ [Aislamiento 4] Rechaza revocaciones cruzadas y mantiene independientes las acreditaciones de Org A y Org B para la misma colaboradora (45ms)

  17 passing (2s)
```

### 5.3 Resumen JSON de la traza EIP-1193 (`scripts/verify-eip1193-flow.mjs`)
Archivo completo disponible en `docs/evidence/eip1193-runtime-trace.json`:
```json
{
  "browserBinary": "chrome.exe",
  "browserVersion": "157.0.8103.52",
  "eip2255StandardCoreBehavior": {
    "phaseRequestCounts": {
      "1_CARGA_INICIAL": 0,
      "2_APERTURA_SELECTOR": 0,
      "3_ELECCION_CORE": 1,
      "4_CANCELACION_4001_ADICIONALES": 0
    },
    "eip1193Requests": [
      {
        "seq": 1,
        "phase": "3_ELECCION_CORE",
        "provider": "Core EIP-6963 (app.core.extension)",
        "method": "wallet_requestPermissions",
        "params": [{ "eth_accounts": {} }],
        "outcome": "rejected_4001: User rejected the request."
      }
    ]
  }
}
```

---

## 6. Borrador de Solicitud de Revisión / Posible Falso Positivo (NO ENVIADO — Para Revisión de Vinicio y ChatGPT)

- **Destinos sugeridos tras aprobación interna:** `https://report.blockaid.io/` y soporte de Core (`https://support.avax.network/`).
- **Archivos sugeridos para adjuntar:**
  1. Captura de la alerta real mostrada por Core Wallet en el navegador de Vinicio.
  2. Captura de la interfaz actual y manejo de cancelación: `docs/evidence/trama-eip1193-cancel-capture.png`.

```text
Subject: Review Request / Possible False Positive — https://trama-avalanche.vercel.app/ (Chile Team1 Avalanche Hackathon MVP)

Hello Blockaid & Core Wallet Security Team,

We respectfully request a security review of https://trama-avalanche.vercel.app/, which currently displays a "Deceptive / Malicious application" ("Aplicación fraudulenta. Esta aplicación es maliciosa") warning in Core Wallet when initiating a wallet connection. We believe this may be a false positive, though we cannot determine the exact external trigger on our side.

1. Application & Context:
   - Project: TRAMA (Open-source MVP for Chile Team1 Avalanche Hackathon — Track: Digital Identity & Reputation)
   - URL: https://trama-avalanche.vercel.app/
   - Public Repository: https://github.com/viniciorm/trama-avalanche
   - Deployed Code Commit SHA: c8541be90b63d884def8ee49bf8a886dc17c86b7 (Vercel Deployment dpl_DsK9T534XNSyRowEnc1TB6eYRk9x)
   - Environment Tested by Reporter: Core Wallet Extension v[COMPLETAR_VERSION_CORE] on [COMPLETAR_NAVEGADOR_Y_VERSION]
   - Target Chain: Avalanche Fuji Testnet (Chain ID: 43113, RPC: https://api.avax-test.network/ext/bc/C/rpc)

2. Verified Runtime EIP-1193 / EIP-6963 Behavior (wagmi v2.19.5 / @wagmi/core v2.22.1):
   - Provider discovery: Uses standard EIP-6963 discovery (`eip6963:requestProvider` / `eip6963:announceProvider`) with standard `injected()` (`window.ethereum`) kept only as a fallback.
   - Page load (`/` with `reconnectOnMount={false}` and `noopStorage`): 0 `provider.request(...)` calls (only passive EIP-6963 discovery event and `connect` / `accountsChanged` listeners).
   - Opening the connection modal: 0 `provider.request(...)` calls.
   - Selecting Core in the modal: `@wagmi/core` calls `wallet_requestPermissions` with `params: [{ "eth_accounts": {} }]` (falling back to `eth_requestAccounts` only if code 4200 is returned), followed by `eth_chainId` only if approved. Upon user rejection (code 4001), 0 additional requests are made.
   - No `personal_sign`, `eth_signTypedData_v4`, token approvals, or transactions are requested during connection.

3. Hypothesis (unconfirmed):
   - Newly deployed `*.vercel.app` subdomain containing the `avalanche` keyword (`trama-avalanche.vercel.app`).

Could you please review our repository and deployed build, and let us know if the domain can be cleared or if any change is required on our side? Thank you.
```
