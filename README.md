# TRAMA — Tu participación deja huella

**Experiencias y trayectoria verificables sobre Avalanche Fuji C-Chain.**

- **Demo pública en vivo (Vercel):** https://trama-avalanche.vercel.app
- **Repositorio público:** https://github.com/viniciorm/trama-avalanche
- **Track:** Digital Identity & Reputation — *Chile Team1 Avalanche Hackathon*

> **TRAMA** es una plataforma de eventos que conecta entradas coleccionables, experiencias acreditadas, contribuciones profesionales verificables y pagos automáticos aprobados en una sola infraestructura auditable sobre Avalanche.

---

## 1. Problema y Propuesta de Valor

En festivales, conciertos, ferias y encuentros culturales o técnicos, las evidencias de participación, trabajo profesional y pagos quedan dispersas entre entradas sueltas, fotografías, mensajes informales y transferencias aisladas:
- **Asistentes** pierden registro verificable de lo que vivieron y las organizaciones carecen de visibilidad inmediata cuando ingresa un asistente VIP.
- **Colaboradores profesionales** (fotógrafos, sonidistas, iluminadores, productores, artistas) acumulan portafolios informales donde un tercero no puede comprobar quién confirmó realmente su rol ni si el acuerdo fue cumplido.
- **Organizaciones y futuros contratantes** enfrentan fricción entre aprobar una entrega, emitir un certificado confiable y liberar el pago acordado.

**TRAMA** resuelve el ciclo completo sobre **Avalanche Fuji C-Chain (Chain ID `43113`)**, centrado en el negocio de colaboradores y conectado a la experiencia del evento:
1. **Núcleo de Negocio — Gestión de Colaboradores, Aislamiento por Organización y Pago Automático (`TramaCredentialsAndEscrow.sol`)**:
   - **Aislamiento estricto por organización (`orgId`):** Cada organización registra su propio espacio soberano (`registerOrganization`); únicamente su propietario raíz (`owner`) concede permisos de gestor (`orgManager`) o aprobador (`orgApprover`) en esa organización. Ninguna productora ni el desplegador del contrato puede modificar acuerdos, aprobar trabajos ni revocar acreditaciones de otra organización.
   - **Liquidación atómica tras aprobación:** Tras la aceptación firmada de condiciones versionadas y la entrega de referencia de evidencia (`evidenceUri`), un responsable autorizado de esa misma organización ejecuta `approveWork`: en **una sola transacción** se emite la **Acreditación Profesional Soulbound (`EIP-5192`, intransferible)** y se liberan los fondos previamente reservados en custodia (*escrow* en AVAX nativo o ERC-20).
   - **Perfil Público sin Wallet (`/perfil/[address]`):** Cualquier contratante verifica la trayectoria de un colaborador sin instalar ni conectar wallet, consultando organización emisora, aprobador, evidencia e historial auditable (incluyendo revocaciones con motivo que conservan historial sin revertir pagos confirmados).
2. **Recorrido Conectado — Entradas Coleccionables y Experiencias VIP (`TramaTickets.sol`)**: Emisión de entradas ERC-721 General y VIP, código QR identificatorio, ingreso único validado por `OPERATOR_ROLE`, alerta en vivo de llegada VIP en sala y sellos de experiencias realizadas (impidiendo por contrato beneficios VIP en entradas generales).

---

## 2. Por qué Avalanche

- **Finalidad irreversible en ~1–2 segundos**: Imprescindible en puerta de eventos, validación de experiencias VIP en vivo y aviso instantáneo de llegada VIP al equipo anfitrión.
- **Costos de transacción sub-centavo en C-Chain**: Hace económicamente viable registrar sellos individuales por experiencia vivida, versiones de acuerdos laborales y liquidaciones atómicas sin que el gas erosione el pago del colaborador.
- **Compatibilidad nativa con Core Wallet (`window.avalanche`) y estándar EVM (`Cancun`)**: Integración directa para usuarios móviles y de escritorio, con metadatos SVG dinámicos 100% on-chain.
- **Escalabilidad futura hacia L1 dedicada**: La arquitectura modular de roles (`AccessControl`) permite migrar a una Avalanche L1 dedicada de consorcios de productoras y recintos manteniendo exactamente los mismos contratos.

---

## 3. Estado Real de Entregables (Transparencia Técnica)

| Componente | Implementado | Probado Localmente | Desplegado en Fuji | Verificado en Snowtrace |
|---|---|---|---|---|
| `TramaTickets.sol` (ERC-721 + Accesos + VIP + Sellos) | Sí | Sí (Hardhat) | Pendiente gas Fuji* | Pendiente gas Fuji* |
| `TramaCredentialsAndEscrow.sol` (Multi-Org Aislado + Soulbound EIP-5192 + Escrow Atómico) | Sí | Sí (17/17 tests OK) | Pendiente gas Fuji* | Pendiente gas Fuji* |
| `TramaDemoUSD.sol` (ERC-20 sintético `tUSD` Testnet) | Sí | Sí (Hardhat) | Pendiente gas Fuji* | Pendiente gas Fuji* |
| Identidad visual SVG (4 variantes) + UI 5 vistas | Sí | Sí (`next build` OK) | Demo pública Vercel | N/A |

*\*Actualizable automáticamente en `src/lib/contracts/deployments.json` ejecutando `pnpm contracts:deploy:fuji`, `pnpm contracts:verify:fuji` y `pnpm contracts:seed:fuji` con una wallet con AVAX de prueba en Fuji.*

> **Nota sobre datos sintéticos**: Todos los textos de evento, roles sugeridos, montos de demostración y emisiones gratuitas de entradas en testnet corresponden a **datos sintéticos claramente identificados** para demostración del MVP. TRAMA se mantiene **100% independiente de CulturaGo** en código, contratos, repositorio y credenciales.

---

## 4. Arquitectura y Estructura del Repositorio

```text
trama-avalanche/
├── contracts/                          # Entorno Hardhat + OpenZeppelin Contracts v5.6.1 (Solidity 0.8.24, Cancun)
│   ├── contracts/
│   │   ├── TramaTickets.sol            # Entradas General/VIP, ingreso único, llegadas VIP y sellos on-chain
│   │   ├── TramaCredentialsAndEscrow.sol # Acuerdos, reserva por trabajo, pago atómico y Soulbound EIP-5192
│   │   ├── TramaDemoUSD.sol            # Token ERC-20 de demostración claramente identificado (tUSD)
│   │   └── mocks/RevertingReceiver.sol # Contrato auxiliar para pruebas de fallo de pago y reentrancy
│   ├── scripts/
│   │   ├── deploy.ts                   # Despliega contratos en Fuji y escribe deployments.json
│   │   ├── verify.ts                   # Verifica código fuente en Snowtrace / Routescan Fuji
│   │   └── seed-demo.ts                # Ejecuta transacciones reales de ambos recorridos en Fuji
│   └── test/TramaSystem.test.ts        # 13 pruebas automatizadas (2 recorridos + 10 controles de borde)
├── public/brand/                       # Logotipo e isotipo SVG en versiones principal, blanca, mono y favicon
├── src/
│   ├── app/                            # Next.js 15 App Router (5 vistas responsive móvil-first)
│   │   ├── page.tsx                    # 1. Portada de evento y selección de entrada
│   │   ├── mi-entrada/page.tsx         # 2. Mi entrada, QR verificable y sellos de experiencias
│   │   ├── organizador/page.tsx        # 3. Panel del organizador: accesos, llegadas VIP, trabajos y permisos
│   │   ├── trabajo/page.tsx            # 4. Ficha del trabajo: condiciones, entrega, aprobación y pago atómico
│   │   ├── perfil/                     # 5. Buscador y perfil público sin wallet (/perfil/[address])
│   │   └── evidencia-demo/[slug]/      # Vista pública sintética para referencias de entrega
│   ├── components/                     # Header con detección Core/MetaMask, TxFeedbackBanner, StatusPill
│   ├── hooks/useTramaTx.ts             # Ciclo de vida de firma, procesamiento, confirmación, rechazo y error
│   └── lib/contracts/                  # ABIs tipados, cliente público Fuji (sin localStorage) y deployments.json
└── docs/
    ├── ARCHITECTURE_AND_X402.md        # Decisiones técnicas, evaluación x402 vs Escrow y privacidad on-chain
    ├── BRANDING.md                     # Sistema visual aprobado, paleta, contraste y activos SVG
    ├── TESTING_AND_LIMITATIONS.md      # Pruebas reproducibles, resultados y limitaciones del MVP
    └── DEMO_AND_PITCH_SCRIPT.md        # Guion de demo y pitch de 3 minutos para jurado Team1 Chile
```

**Sin `localStorage` como fuente de verdad**: Entradas, llegadas VIP, acuerdos de trabajo, reservas, pagos y acreditaciones se leen directamente desde **Avalanche Fuji C-Chain** mediante `viem`, garantizando estado compartido inmediato entre el teléfono del asistente, el operador de puerta, el organizador y cualquier contratante externo.

---

## 5. Instalación, Pruebas y Despliegue en Fuji

### Requisitos previos
- Node.js `>= 20` (probado en `v24.11.0`) y `pnpm` `>= 10`.
- Wallet compatible con Avalanche Fuji C-Chain (`Chain ID: 43113`, ej. [Core Wallet](https://core.app) o MetaMask).

### 1) Instalar dependencias
```bash
pnpm install
pnpm --dir contracts install
```

### 2) Compilar contratos y ejecutar las 13 pruebas de seguridad
```bash
pnpm contracts:compile
pnpm contracts:test
```

### 3) Ejecutar el frontend localmente
```bash
cp .env.example .env.local
pnpm dev
```
Abrir `http://localhost:3000`.

### 4) Desplegar, verificar y generar evidencia real en Avalanche Fuji
1. Copiar `contracts/.env.example` a `contracts/.env` (archivo ignorado en git) y definir `DEPLOYER_PRIVATE_KEY` de una billetera de prueba con al menos `0.15 AVAX` en Fuji (faucet oficial: `https://core.app/tools/testnet-faucet/`).
2. Ejecutar:
```bash
pnpm contracts:deploy:fuji
pnpm contracts:verify:fuji
pnpm contracts:seed:fuji
```
Estos comandos actualizan automáticamente `src/lib/contracts/deployments.json` con las direcciones desplegadas y los hashes reales de emisión, ingreso, experiencia VIP, acuerdo, entrega, aprobación, acreditación Soulbound y pago liquidado en Snowtrace.

---

## 6. Documentación Complementaria

- [Arquitectura, Decisiones Técnicas, Evaluación de x402 y Privacidad](./docs/ARCHITECTURE_AND_X402.md)
- [Guía de Branding e Identidad Visual SVG](./docs/BRANDING.md)
- [Pruebas Reproducibles, Controles y Limitaciones](./docs/TESTING_AND_LIMITATIONS.md)
- [Guion de Demo y Pitch (3 minutos)](./docs/DEMO_AND_PITCH_SCRIPT.md)
