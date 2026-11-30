# Guion de Demo y Video de Pitch (~3 minutos)

> **Competencia:** Chile Team1 Avalanche Hackathon — *De la prueba de concepto al prototipo funcional*  
> **Track principal:** `01 · Digital Identity & Reputation`  
> **Ponderación publicada del jurado:** *Technical Execution (50%) · Innovation (25%) · Ecosystem Impact (25%)*  
> **Enfoque de negocio:** Gestión de colaboradores de eventos, trayectoria profesional acreditada con aislamiento por organización y pagos automáticos tras aprobación, conectada al acceso y experiencias del evento.

---

## Estructura minuto a minuto (2 min 50 s)

### 0:00 – 0:35 · El problema de negocio en la industria de eventos
**En pantalla:** Portada de TRAMA (`/`), titular *"Accede a eventos, acredita tu trabajo y construye tu trayectoria"*.
**Voz (Vinicio):**
> "Cada concierto, festival o encuentro existe gracias a decenas de profesionales independientes: fotógrafos, sonidistas, iluminadores, productores y artistas. Pero cuando termina el evento, sus evidencias quedan rotas: acuerdos por chat, entregas en carpetas sueltas, pagos tardíos por transferencia manual y portafolios donde ningún nuevo contratante puede verificar qué productora respalda realmente ese trabajo.  
> **TRAMA** convierte cada participación en **trayectoria profesional verificable y pagos automáticos tras aprobación** sobre **Avalanche**."

---

### 0:35 – 1:45 · Núcleo del MVP: Aislamiento por Organización, Acreditación Soulbound y Pago Atómico
**En pantalla:**
1. **Panel de Organización (`/organizador`):** Mostrar una productora creando su espacio aislado (`Org #ID`), registrando el trabajo de **Fotógrafa Oficial de Escenario** y reservando los fondos acordados en custodia del contrato (*Escrow* en AVAX o stablecoin).
2. **Ficha de Trabajo (`/trabajo`):**
   - La colaboradora firma la aceptación de la versión vigente de condiciones (`v1`; si cambian monto o destinatario, el contrato invalida la firma previa).
   - Registra el enlace público de evidencia de su cobertura sin exponer archivos privados ni datos personales sensibles en blockchain.
   - El responsable autorizado específicamente para esa organización aprueba el trabajo: en **una sola operación atómica** se emite la **Acreditación Profesional Soulbound (`EIP-5192`)** y se libera el pago reservado a su billetera.
3. **Perfil Público (`/perfil/[address]` sin wallet):** Mostrar la acreditación vigente con organización emisora, responsable aprobador, evidencia y enlace en **Snowtrace** (explicando que cada organización solo puede gestionar o revocar sus propias acreditaciones con motivo auditable, sin revertir jamás un pago confirmado).

**Voz (Vinicio):**
> "Veamos el núcleo del negocio en acción. Primero, cada productora opera con **permisos estrictamente aislados por organización**: ninguna organización puede alterar acuerdos, aprobar entregas ni revocar acreditaciones ajenas.  
> La organización registra el trabajo de la fotógrafa oficial —con un modelo reutilizable para sonidistas, iluminadores o productores— y deja los fondos reservados en el contrato inteligente. Ella acepta las condiciones y entrega la referencia pública de su trabajo.  
> Cuando el responsable autorizado de esa misma organización aprueba la entrega, ocurre una **liquidación atómica en Avalanche**: con esa única firma se acuña su **Acreditación Profesional Soulbound**, vinculada para siempre a su titular, y se transfiere automáticamente el pago acordado sin una segunda transferencia manual.  
> Y cualquier futuro contratante consulta su **Perfil Público sin necesidad de conectar una wallet**, verificando qué rol cumplió, qué organización responde por esa acreditación y el hash real en Snowtrace."

---

### 1:45 – 2:20 · El ecosistema completo del evento: Entradas, QR y Experiencias VIP
**En pantalla:** **Mi Entrada (`/mi-entrada`)** y pestañas **Accesos QR / Llegadas VIP** en `/organizador`.
**Voz (Vinicio):**
> "Además, TRAMA conecta a quienes asisten al mismo evento: entradas coleccionables General y VIP con QR verificable de ingreso único, aviso inmediato en el monitor de Llegadas VIP para atención en sala y sellos on-chain de las experiencias efectivamente vividas, impidiendo por contrato usar beneficios VIP con entradas generales."

---

### 2:20 – 2:50 · Por qué Avalanche, Rigor Técnico y Cierre
**En pantalla:** Suite de 17 pruebas pasando (incluyendo aislamiento entre organizaciones) y arquitectura en Fuji C-Chain.
**Voz (Vinicio):**
> "Construimos TRAMA sobre **Avalanche C-Chain** porque aprobar entregas en terreno, liquidar pagos por servicio y validar accesos exige finalidad de uno a dos segundos y costos sub-centavo, con camino natural hacia una Avalanche L1 para redes de festivales y productoras.  
> Respaldado por 17 pruebas automatizadas que validan seguridad, atomicidad de pagos y rechazo de intervenciones cruzadas entre organizaciones.  
> **TRAMA: Tu participación deja huella.**"
