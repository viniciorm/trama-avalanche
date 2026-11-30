# Pruebas Reproducibles, Resultados y Limitaciones del MVP

## 1. Ejecución Reproducible de la Suite Automatizada

```bash
pnpm --dir contracts compile
pnpm --dir contracts test
```

Archivo de pruebas: `contracts/test/TramaSystem.test.ts` (**17 pruebas automatizadas** sobre Hardhat EVM con target `cancun`).

---

## 2. Matriz de Cobertura y Resultados Obtenidos

| # | Escenario / Control Evaluado | Contrato | Resultado Esperado | Estado |
|---|---|---|---|---|
| R-A | Recorrido completo Asistente VIP (emisión, ingreso, alerta VIP, atención en sala, 2 sellos VIP y `tokenURI` SVG) | `TramaTickets` | Completa flujo y actualiza estado compartido | **PASS** |
| R-B1 | Recorrido completo Fotógrafa Oficial bajo `Org #1` con reserva en AVAX, aceptación, evidencia, aprobación atómica, pago y perfil público Soulbound | `TramaCredentialsAndEscrow` | Transfiere `1.5 AVAX` exactos y acuña credencial `EIP-5192` no transferible | **PASS** |
| R-B2 | Modelo reutilizable (`Sonidista Principal FOH`) con reserva y liquidación atómica en token ERC-20 (`tUSD`) | `TramaCredentialsAndEscrow` + `TramaDemoUSD` | Liquida `250 tUSD` atómicamente al aprobar | **PASS** |
| 1 | **Operador no autorizado** intenta validar ingreso o experiencia | `TramaTickets` | Revierte `AccessControlUnauthorizedAccount` | **PASS** |
| 2 | **Acceso repetido** con la misma entrada ya ingresada | `TramaTickets` | Revierte `TicketAlreadyUsed` | **PASS** |
| 3 | **Entrada General intentando usar beneficio VIP** | `TramaTickets` | Permite experiencia general y revierte `VipTierRequired` en experiencia VIP | **PASS** |
| 4 | **Trabajo aprobado por alguien sin permisos en la organización** | `TramaCredentialsAndEscrow` | Revierte `UnauthorizedOrgApprover` | **PASS** |
| 5 | **Trabajo sin aceptación previa** intenta entregar evidencia o ser aprobado | `TramaCredentialsAndEscrow` | Revierte `TermsNotAccepted` | **PASS** |
| 6 | **Fondos insuficientes** al depositar en reserva o al aprobar sin cobertura | `TramaCredentialsAndEscrow` | Revierte `InsufficientEscrowDeposit` / `InsufficientEscrowFunds` | **PASS** |
| 7 | **Pago duplicado o intentos concurrentes (reentrancy)** | `TramaCredentialsAndEscrow` + `RevertingOrReentrantCollaborator` | Segundo cobro revierte `WorkAlreadyApprovedOrPaid`; reentrada revierte por `nonReentrant` + CEI | **PASS** |
| 8 | **Cambio indebido de monto o destinatario** | `TramaCredentialsAndEscrow` | Parámetros distintos revierten `AgreementParametersMismatch`; `updateWorkTerms` incrementa versión y exige nueva aceptación del colaborador | **PASS** |
| 9 | **Fallo de transferencia** hacia wallet receptora que rechaza fondos | `TramaCredentialsAndEscrow` | Revierte atómicamente `NativePaymentTransferFailed`; `paymentSettled` permanece `false` y el escrow no se pierde | **PASS** |
| 10 | **Revocación de acreditación y conservación del historial** | `TramaCredentialsAndEscrow` | Exige motivo no vacío, marca `revoked = true`, conserva token e historial (`ISSUED` + `REVOKED`) y **no revierte el pago confirmado** | **PASS** |
| A-1 | **Aislamiento en concesión de permisos (`Org #1` vs `Org #2`)** | `TramaCredentialsAndEscrow` | Ni `Org #2`, ni el `deployer`, ni un gestor delegado (`managerA`) pueden conceder permisos donde no son propietarios raíz (`NotOrganizationOwner`) | **PASS** |
| A-2 | **Rechazo de creación, fondeo y modificación cruzada (`Org #2` sobre trabajo de `Org #1`)** | `TramaCredentialsAndEscrow` | Revierte `UnauthorizedOrgManager` tanto para `orgBOwner` como para `managerB` | **PASS** |
| A-3 | **Rechazo de aprobación cruzada (`approverB`, `orgBOwner` y `managerA` sin rol aprobador sobre `Org #1`)** | `TramaCredentialsAndEscrow` | Revierte `UnauthorizedOrgApprover`; solo `approverA` (autorizado en `Org #1`) logra aprobar | **PASS** |
| A-4 | **Rechazo de revocación cruzada e independencia de credenciales multi-organización** | `TramaCredentialsAndEscrow` | `Org #2` no puede revocar credenciales de `Org #1` y viceversa (`UnauthorizedOrgManager`); al revocar `Org #1` su credencial `#1`, la credencial `#2` de `Org #2` permanece vigente | **PASS** |

---

## 3. Limitaciones Conocidas del MVP

1. **Incidente abierto con alerta en Core Wallet sobre subdominio `vercel.app`:** Aunque se auditó el código, se configuró `reconnectOnMount={false}` + `noopStorage` y se verificó mediante traza EIP-1193 en tiempo de ejecución la ausencia de llamadas automáticas al montar, la causa exacta de la clasificación externa en Core/Blockaid no puede determinarse unilateralmente desde el cliente y requiere validación directa en Core tras revisión del proveedor de seguridad.
2. **Lectura directa sin indexador externo:** `getAllWorks()`, `getAllOrganizations()` y `getAllTickets()` iteran arreglos en llamadas `eth_call` gratuitas, adecuado para volúmenes de MVP; a gran escala conviene paginar o indexar eventos.
3. **Verificación institucional off-chain:** Cualquier billetera puede registrar una organización (`registerOrganization`) con permisos aislados bajo su propio `owner`; una versión productiva vinculará el nombre de la organización a verificación de dominio DNS o firma institucional verificada.
