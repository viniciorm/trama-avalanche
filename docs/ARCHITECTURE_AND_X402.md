# Arquitectura, Evaluación de x402, Fuentes Oficiales y Privacidad

## 1. Fuentes Consultadas y Verificación de Versiones Vigentes

Antes de definir la arquitectura y escribir código se consultaron:
- Índice raíz y guías técnicas de `https://avaxskills.com/SKILL.md` (`nft-basics`, `core-wallet`, `viem`, `wagmi`, `evm-hardhat`, `scaffold-avax`, `contract-verification`, `security`, `testing`, `frontend-ux`, `x402-integration`, `explorer-guide`, `hackathon-bounties`) y el repositorio alternativo `https://github.com/Ayomisco/avaxskills`.
- Documentación vigente de **OpenZeppelin Contracts v5 (`5.6.1`)**, **Avalanche C-Chain / Fuji (`Chain ID 43113`)**, **viem v2**, **wagmi v2** y **Next.js 15 (`15.5.29`)**.

### Ajustes verificados frente a ejemplos antiguos en guías
1. **Target EVM `cancun` en lugar de `paris`**: `@openzeppelin/contracts@5.6.1` utiliza la instrucción `mcopy` (EIP-5656) en `@openzeppelin/contracts/utils/Bytes.sol` (invocada por `Strings` y `Base64`). Compilar con `evmVersion: "paris"` falla en `solc 0.8.24`. Avalanche C-Chain y Fuji soportan `cancun` nativamente desde las actualizaciones Fortuna/Etna, por lo que `hardhat.config.ts` fija `evmVersion: "cancun"`.
2. **Rutas y hooks de OpenZeppelin v5**:
   - `ReentrancyGuard` se importa desde `@openzeppelin/contracts/utils/ReentrancyGuard.sol` (en v4 estaba en `security/`).
   - La restricción Soulbound sobre `ERC721` se implementa sobreescribiendo `_update(address to, uint256 tokenId, address auth)` junto con la interfaz estándar **EIP-5192 (`0xb45a3c0e`)** (`locked(tokenId)` + evento `Locked`), en lugar del obsoleto `_beforeTokenTransfer`.
   - `AccessControl` en v5 utiliza `_grantRole` y emite el error tipado `AccessControlUnauthorizedAccount(address, bytes32)`.
3. **Evaluación de `scaffold-avax`**: Se descartó usar `create-eth` (`scaffold-avax`) como plantilla base porque introduce monorepo Yarn con dependencias desactualizadas, clave de Alchemy obligatoria en configuración y componentes genéricos de depuración que entorpecen el despliegue limpio en Vercel y la aplicación fiel del branding de TRAMA. En su lugar se implementó **Next.js 15.5.29** en la raíz (despliegue directo cero-configuración en Vercel, parchado contra `CVE-2025-66478`) + subproyecto aislado `/contracts` con Hardhat y TypeChain.

---

## 2. Evaluación Técnica: Contrato de Reserva Atómica (Escrow) vs Protocolo `x402`

### Distinción de las tres etapas del pago profesional
1. **Verificación del trabajo**: Acto deliberado de un responsable humano autorizado (`APPROVER_ROLE`) que revisa la referencia de evidencia entregada por el colaborador (`evidenceUri`) y confirma su cumplimiento.
2. **Autorización del pago**: Definición previa de colaborador, función, activo (`AVAX` nativo o `ERC-20`), monto exacto, aceptación explícita firmada por el colaborador sobre la versión vigente (`termsVersion == acceptedTermsVersion`) y depósito de fondos en custodia del contrato.
3. **Liquidación del pago**: Transferencia efectiva e irreversible de los fondos reservados a la billetera pactada del colaborador en el mismo acto de aprobación.

### Evaluación real de `x402` en Avalanche Fuji
- **Qué es `x402`**: Protocolo sobre HTTP (`402 Payment Required`) orientado a **micropagos API petición-por-petición y agentes autónomos**, donde un cliente firma off-chain una autorización `EIP-3009` (`transferWithAuthorization` sobre USDC) y un servidor facilitador la liquida on-chain al servir un recurso HTTP.
- **Compatibilidad confirmada en Fuji**:
  - **Token oficial Circle USDC en Fuji**: `0x5425890298aed601595a70AB815c96711a31Bc65` (verificado activo en `Chain ID 43113`, responde `"USD Coin"` con 6 decimales y soporta `EIP-3009`).
  - **Esquema y facilitador**: Esquema `"exact"` sobre red `"avalanche-fuji"` / `"avalanche-testnet"`, operable mediante facilitadores como Thirdweb x402 o middleware propio con wallet servidora con gas AVAX.
- **Por qué el MVP de TRAMA resuelve el pago mediante Reserva Atómica en Contrato Inteligente (y NO disfraza este flujo como `x402`)**:
  1. **Sin agentes autónomos ni claves privadas en backend**: El alcance aprobado de TRAMA establece que el pago lo activa la aprobación humana autorizada en la aplicación y prohíbe claves privadas expuestas en frontend/servidor sin necesidad. Un servidor facilitador `x402` exige custodiar una clave privada en backend para liquidar `transferWithAuthorization`.
  2. **Garantía real de fondos reservados**: Una firma `EIP-3009` off-chain en `x402` no bloquea saldo; si la organización gasta sus USDC antes de aprobar el trabajo de la fotógrafa, el cobro falla al final. El contrato `TramaCredentialsAndEscrow` custodia (`escrowedAmount`) los fondos reales antes de la aprobación.
  3. **Atomicidad entre Acreditación Soulbound y Pago**: Con `approveWork(...)`, una única firma del responsable autorizado emite el NFT Soulbound `EIP-5192` y liquida el pago en la misma transacción EVM. Si la transferencia al colaborador falla, toda la transacción revierte atómicamente y jamás queda marcado como pagado por error.
  4. **Dónde sí encajaría `x402` en una fase futura de TRAMA**: Si reclutadores automatizados o agentes externos consultaran masivamente una API analítica de reputación agregada (`/api/v1/talent-verification`), dicho endpoint HTTP podría monetizarse por consulta con `402 Payment Required` en USDC sobre Avalanche C-Chain.

### Recorrido exacto y Aislamiento Multi-Organización (`TramaCredentialsAndEscrow.sol`)
0. **Aislamiento de permisos por organización (`orgId`)**: Cada organización posee un `owner` raíz exclusivo (creado en despliegue para `Org #1` o mediante `registerOrganization` por cualquier productora). No existe `DEFAULT_ADMIN_ROLE` global sobre `TramaCredentialsAndEscrow`: solo `organizations[orgId].owner` puede delegar o revocar `setOrgManager` y `setOrgApprover` dentro de su `orgId`. Cualquier intento de modificación, fondeo, aprobación o revocación desde otra organización revierte en contrato (`NotOrganizationOwner`, `UnauthorizedOrgManager`, `UnauthorizedOrgApprover`).
1. **Billetera de la Organización (`onlyOrgManager(orgId)`)**: Registra el acuerdo (`createWorkOrder`) indicando `orgId`, rol, colaborador, activo (`AVAX` nativo `address(0)`, `USDC` oficial de Circle en Fuji `0x5425890298aed601595a70AB815c96711a31Bc65`, o `tUSD` de demostración) y monto.
2. **Reserva en Contrato (Escrow)**: En el mismo registro o mediante `fundWorkEscrow(workId)`, los fondos salen de la billetera de la organización y quedan bloqueados en `TramaCredentialsAndEscrow` asociados exclusivamente a ese `workId`. Si la organización cambia condiciones antes de aprobar (`updateWorkTerms`), el contrato devuelve la reserva previa, incrementa `termsVersion` e invalida cualquier aceptación anterior.
3. **Liberación Atómica al Colaborador**: Tras `acceptWorkTerms` y `submitWorkEvidence` firmados por el colaborador, un `APPROVER_ROLE` ejecuta `approveWork`. El contrato aplica *Checks-Effects-Interactions* (`nonReentrant`), pone `escrowedAmount = 0`, marca `paymentSettled = true`, acuña la acreditación Soulbound y transfiere el monto exacto a `collaborator`. Una revocación posterior (`revokeCredential`) marca la credencial con motivo e historial, pero **nunca revierte ni altera el pago ya liquidado**.

---

## 3. Sincronización entre Dispositivos y Privacidad de Datos

### Estado compartido sin base de datos externa ni `localStorage`
- **Fuente única de verdad**: Los contratos en Avalanche Fuji C-Chain almacenan el estado completo de entradas, llegadas VIP, sellos, acuerdos, reservas y acreditaciones, además del número de bloque exacto (`uint64`) de cada transición.
- **Resolución directa de hashes en Snowtrace**: Cualquier navegador o teléfono resuelve el `transactionHash` real de cada hito consultando `eth_getLogs` únicamente sobre el bloque exacto almacenado en el struct (`fromBlock == toBlock`), evitando límites de rango RPC y sin requerir indexadores externos ni `localStorage`.

### Qué información es pública en Blockchain vs Fuera de Blockchain

| Dato | Ubicación | Carácter |
|---|---|---|
| Direcciones de billetera (asistente, colaborador, emisor, operador, aprobador) | Pública en Avalanche Fuji C-Chain | Seudónima (pública on-chain) |
| Categoría de entrada (`General` / `VIP`), estado de ingreso y sellos realizados | Pública en `TramaTickets` | Pública y auditable |
| Evento, organización emisora, rol profesional, estado del acuerdo y monto/activo | Pública en `TramaCredentialsAndEscrow` | Pública y auditable |
| Enlace/referencia pública de evidencia (`evidenceUri`) y motivo de revocación | Pública en `TramaCredentialsAndEscrow` | Pública (solo URLs/referencias públicas) |
| Hashes de transacción, marcas de tiempo de bloque y transferencias de valor | Pública en explorador Snowtrace | Pública por diseño EVM |
| Nombre civil real, RUT/DNI, correo, teléfono, dirección física, contratos PDF privados o fotografías crudas privadas | **Fuera de blockchain** | **Nunca se escriben en contratos ni repositorios** |
