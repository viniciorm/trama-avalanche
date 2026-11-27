# Pruebas Reproducibles, Resultados y Limitaciones del MVP

## 1. Ejecución Reproducible de la Suite Automatizada

```bash
pnpm --dir contracts compile
pnpm --dir contracts test
```

Archivo de pruebas: `contracts/test/TramaSystem.test.ts` (13 pruebas automatizadas sobre Hardhat EVM con target `cancun`, ejecutadas en ~2 segundos).

---

## 2. Matriz de Cobertura y Resultados Obtenidos

| # | Escenario / Control Evaluado | Contrato | Resultado Esperado | Estado |
|---|---|---|---|---|
| R-A | Recorrido completo Asistente VIP (emisión, ingreso, alerta VIP, atención en sala, 2 sellos VIP y `tokenURI` SVG) | `TramaTickets` | Completa flujo y actualiza estado compartido | **PASS** |
| R-B1 | Recorrido completo Fotógrafa Oficial con reserva en AVAX, aceptación, evidencia, aprobación atómica, pago y perfil público Soulbound | `TramaCredentialsAndEscrow` | Transfiere `1.5 AVAX` exactos y acuña credencial `EIP-5192` no transferible | **PASS** |
| R-B2 | Modelo reutilizable para otro rol (`Sonidista Principal FOH`) con reserva y liquidación atómica en token ERC-20 (`tUSD`) | `TramaCredentialsAndEscrow` + `TramaDemoUSD` | Liquida `250 tUSD` atómicamente al aprobar | **PASS** |
| 1 | **Operador no autorizado** intenta validar ingreso o experiencia | `TramaTickets` | Revierte `AccessControlUnauthorizedAccount` | **PASS** |
| 2 | **Acceso repetido** con la misma entrada ya ingresada | `TramaTickets` | Revierte `TicketAlreadyUsed` | **PASS** |
| 3 | **Entrada General intentando usar beneficio VIP** | `TramaTickets` | Permite experiencia general y revierte `VipTierRequired` en experiencia VIP | **PASS** |
| 4 | **Trabajo aprobado por alguien sin permisos** | `TramaCredentialsAndEscrow` | Revierte `AccessControlUnauthorizedAccount` | **PASS** |
| 5 | **Trabajo sin aceptación previa** intenta entregar evidencia o ser aprobado | `TramaCredentialsAndEscrow` | Revierte `TermsNotAccepted` | **PASS** |
| 6 | **Fondos insuficientes** al depositar en reserva o al aprobar sin cobertura | `TramaCredentialsAndEscrow` | Revierte `InsufficientEscrowDeposit` / `InsufficientEscrowFunds` | **PASS** |
| 7 | **Pago duplicado o intentos concurrentes (reentrancy)** | `TramaCredentialsAndEscrow` + `RevertingOrReentrantCollaborator` | Segundo cobro revierte `WorkAlreadyApprovedOrPaid`; reentrada revierte por `nonReentrant` + CEI | **PASS** |
| 8 | **Cambio indebido de monto o destinatario** | `TramaCredentialsAndEscrow` | Parámetros distintos revierten `AgreementParametersMismatch`; `updateWorkTerms` incrementa versión y exige nueva aceptación del colaborador | **PASS** |
| 9 | **Fallo de transferencia** hacia wallet receptora que rechaza fondos | `TramaCredentialsAndEscrow` | Revierte atómicamente `NativePaymentTransferFailed`; `paymentSettled` permanece `false` y el escrow no se pierde | **PASS** |
| 10 | **Revocación de acreditación y conservación del historial** | `TramaCredentialsAndEscrow` | Exige motivo no vacío, marca `revoked = true`, conserva token e historial (`ISSUED` + `REVOKED`) y **no revierte el pago confirmado** | **PASS** |

---

## 3. Limitaciones Conocidas del MVP

1. **Lectura directa sin subgrafo externo**: Las vistas `getAllTickets()` y `getAllWorks()` iteran arreglos en memoria dentro de llamadas `eth_call` gratuitas, ideal y sin dependencias externas para un MVP de decenas o cientos de registros por evento, pero para escalar a decenas de miles de entradas se recomienda desplegar un contrato por evento (Factory) o indexar eventos con un subgrafo / AvaCloud Webhook.
2. **Escaneo óptico de cámara vs payload QR**: El asistente genera un código QR estándar real (`qrcode.react`) y el operador valida por ID o pegando el payload JSON leído por cualquier lector móvil nativo; en una iteración siguiente puede integrarse lectura directa `getUserMedia` dentro de la pestaña del operador.
3. **Verificación de identidad legal de la organización emisora**: En el MVP la organización se identifica mediante su dirección administradora y nombre declarado en contrato; en producción se vinculará a dominios verificados (DNS/ENS) o credenciales institucionales firmadas.
4. **Gas del colaborador para aceptar y entregar**: En testnet el colaborador firma su aceptación y entrega en Fuji pagando menos de `0.001 AVAX` de gas; en producción puede abstraerse mediante meta-transacciones (`ERC-2771` / Account Abstraction) patrocinadas por la organización.
