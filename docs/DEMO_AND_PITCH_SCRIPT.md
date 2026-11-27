# Guion de Demo y Video de Pitch (~3 minutos)

> **Competencia:** Chile Team1 Avalanche Hackathon — *De la prueba de concepto al prototipo funcional*  
> **Track principal:** `01 · Digital Identity & Reputation`  
> **Ponderación publicada del jurado:** *Technical Execution (50%) · Innovation (25%) · Ecosystem Impact (25%)*  
> **Duración objetivo:** 2 min 45 s – 3 min 00 s

---

## Estructura minuto a minuto

### 0:00 – 0:30 · El problema real en eventos (Gancho)
**En pantalla:** Portada de TRAMA (`/`), titular *"Accede a eventos, acredita tu trabajo y construye tu trayectoria"*.
**Voz (Vinicio):**
> "Detrás de cada concierto, festival o encuentro trabajan decenas de personas: fotógrafos, sonidistas, iluminadores, productores y asistentes. Pero cuando se apagan las luces, todo queda disperso: entradas sueltas, carpetas de fotos, acuerdos por WhatsApp y pagos manuales. Un profesional no puede demostrar fácilmente quién acreditó su trabajo, y la organización pierde trazabilidad entre accesos, entregas y pagos.  
> Por eso creamos **TRAMA**: experiencias y trayectoria verificables sobre **Avalanche**."

---

### 0:30 – 1:15 · Recorrido A en vivo: Asistente VIP y control en sala
**En pantalla:**
1. Conectar Core Wallet / MetaMask en **Avalanche Fuji (43113)** y reclamar **Entrada VIP** de demostración. Mostrar confirmación en ~2 segundos y enlace en **Snowtrace**.
2. Abrir **Mi Entrada (`/mi-entrada`)**: mostrar el código QR real y sellos en `0 de 3`.
3. Abrir **Panel del Organizador (`/organizador`)**: validar el ingreso único de la entrada VIP → mostrar cómo un segundo intento de ingreso queda bloqueado por el contrato, cómo aparece al instante en **Llegadas VIP** para atención en sala, y acreditar la experiencia **Soundcheck y Backstage Técnico** → volver a **Mi Entrada** y mostrar *"Experiencia acreditada"* en el coleccionable.

**Voz (Vinicio):**
> "Veamos el primer recorrido en vivo sobre Avalanche Fuji. Como asistente conecto mi wallet y obtengo mi entrada VIP de demostración. En menos de dos segundos mi entrada y su QR están listos.  
> El QR solo identifica la entrada: el contrato inteligente verifica que quien escanea sea un operador autorizado, impide reutilizar el acceso, avisa al equipo anfitrión en el monitor de Llegadas VIP y acredita en mi coleccionable únicamente las experiencias realmente vividas, bloqueando beneficios VIP si la entrada es general."

---

### 1:15 – 2:15 · Recorrido B en vivo: Fotógrafa Oficial + Acreditación Soulbound + Pago Atómico
**En pantalla:**
1. En **Panel del Organizador → Trabajos**, mostrar/registrar el acuerdo de **Fotógrafa Oficial de Escenario**, con monto reservado en custodia del contrato (*Escrow* en AVAX o `tUSD`).
2. Abrir **Ficha de Trabajo (`/trabajo`)**:
   - Paso 1: La colaboradora acepta las condiciones vigentes (`v1`).
   - Paso 2: Presenta el enlace público de evidencia de su cobertura fotográfica (sin datos personales sensibles en blockchain).
   - Paso 3: El responsable autorizado hace clic en **"Aprobar trabajo y ejecutar pago automático"** → confirmar firma → mostrar estados *"Trabajo aprobado"* y *"Pago confirmado"* + link a la transacción en Snowtrace.
3. Abrir **Perfil Público (`/perfil/[address]`)** en una ventana sin wallet conectada: mostrar la **Acreditación Profesional Soulbound (`EIP-5192`)** vigente, organización emisora, responsable aprobador, enlace a la evidencia y su historial inmutable (mencionando que puede revocarse con motivo conservando historial y sin revertir jamás un pago ya liquidado).

**Voz (Vinicio):**
> "Ahora veamos cómo TRAMA transforma el trabajo en eventos. La organización registra el acuerdo de la fotógrafa oficial y reserva los fondos en el contrato inteligente. Ella acepta las condiciones —si la organización cambiara el monto o destinatario, el contrato exige una nueva aceptación— y entrega la referencia pública de su galería.  
> Cuando el responsable autorizado aprueba el trabajo, ocurre una **operación atómica en Avalanche**: en una sola transacción se emite su **Acreditación Profesional Soulbound**, vinculada para siempre a su titular, y se libera automáticamente el pago reservado a su billetera, sin segunda transferencia manual ni riesgo de doble pago.  
> Y cualquier futuro contratante puede abrir su **Perfil Público sin conectar una wallet** y verificar qué rol cumplió, quién lo respalda y la transacción real en Snowtrace."

---

### 2:15 – 2:50 · Por qué Avalanche, Seguridad y Cierre
**En pantalla:** Repositorio público `viniciorm/trama-avalanche`, suite de 13 pruebas pasando y resumen de contratos en Fuji.
**Voz (Vinicio):**
> "Construimos TRAMA sobre **Avalanche C-Chain** porque validar accesos en puerta, sellar experiencias en sala y liquidar pagos por servicio exige finalidad de uno a dos segundos y comisiones sub-centavo, con proyección directa hacia una Avalanche L1 dedicada para redes de festivales y productoras.  
> Nuestro MVP cuenta con contratos auditables con OpenZeppelin v5, 13 pruebas automatizadas cubriendo permisos, intentos de doble cobro, fallos de transferencia y revocaciones auditables, sin datos personales sensibles en blockchain.  
> **TRAMA: Tu participación deja huella.** Muchas gracias."
