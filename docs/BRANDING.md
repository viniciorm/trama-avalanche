# Guía de Branding e Identidad Visual — TRAMA

## 1. Definición Verbal

- **Nombre:** TRAMA
- **Frase de marca:** *Tu participación deja huella.*
- **Descriptor:** *Experiencias y trayectoria verificables.*
- **Titular principal de portada:** *Accede a eventos, acredita tu trabajo y construye tu trayectoria.*
- **Tono de interfaz:** Directo, claro y cercano:
  - *"Tu entrada está lista"*
  - *"Ingreso acreditado"*
  - *"Experiencia acreditada"*
  - *"Trabajo aprobado"*
  - *"Pago confirmado"*

---

## 2. Paleta de Color y Reglas de Contraste

| Nombre | HEX | Aplicación en la interfaz | Regla de texto / contraste |
|---|---|---|---|
| **Azul noche** | `#0B1020` | Fondo principal de la aplicación y corte negativo del isotipo | Texto sobre fondo: `#F5F7FB` o `#9AA6BD` |
| **Superficie nocturna** | `#121A30` / `#182341` | Tarjetas, paneles y contenedores elevados con bordes discretos | Bordes sutiles `rgba(154,166,189,0.15–0.25)` |
| **Violeta** | `#6D4AFF` | Botones de acción principal y acento institucional de marca | **Texto blanco (`#FFFFFF`)** |
| **Menta** | `#42E8B4` | Etiquetas de acreditaciones vigentes, ingresos y pagos confirmados | **Texto azul noche (`#0B1020`) + icono** |
| **Blanco suave** | `#F5F7FB` | Títulos, datos principales y superficie de contraste para lectura QR | Alto contraste sobre `#0B1020` |
| **Gris azulado** | `#9AA6BD` | Metadatos secundarios, descripciones y etiquetas auxiliares | Legible sobre `#0B1020` y `#121A30` |
| **Dorado** | `#F4C56A` | Etiquetas y destaques de entradas, llegadas y experiencias VIP | **Texto azul noche (`#0B1020`) + icono** |

> **Accesibilidad obligatoria:** Ningún estado depende exclusivamente del color. Todos los componentes `StatusPill`, `RevokedPill` y `TxFeedbackBanner` combinan color, etiqueta textual explícita e iconografía (`CheckCircle2`, `Sparkles`, `Clock`, `AlertTriangle`, `ShieldAlert`, `Lock`).

---

## 3. Tipografía

- **Títulos y encabezados (`--font-space-grotesk`):** `Space Grotesk` (`600`, `700`), geométrica y contemporánea, cargada mediante `next/font/google`.
- **Interfaz, párrafos y datos (`--font-inter`):** `Inter` (`400`, `500`, `600`, `700`), optimizada para lectura móvil de estados, montos y tablas operativas.
- **Direcciones y hashes:** `ui-monospace` para distinguir con claridad direcciones `0x...` e identificadores técnicos.

---

## 4. Logotipo e Isotipo en SVG

El isotipo representa una **T construida mediante dos cintas entrelazadas** (violeta `#6D4AFF` y menta `#42E8B4`) que simbolizan el cruce entre las experiencias vividas en un evento y el trabajo profesional que lo hace posible, acompañado del logotipo **TRAMA** en mayúsculas sólidas geométricas trazadas en vectores puros (`<path>`), garantizando visualización idéntica sin depender de fuentes instaladas en el sistema.

Archivos incluidos en `public/brand/` y `src/app/`:
1. **Principal (`public/brand/trama-logo-primary.svg`)**: Isotipo bicolor (Violeta + Menta) y logotipo en Blanco suave `#F5F7FB` para fondos oscuros `#0B1020`.
2. **Blanca (`public/brand/trama-logo-white.svg`)**: Versión íntegra en blanco con jerarquía de opacidad en el cruce de cintas para fondos oscuros o fotográficos.
3. **Monocromática (`public/brand/trama-logo-mono.svg`)**: Versión sólida en Azul noche `#0B1020` para superficies claras o impresión a una tinta.
4. **Favicon (`public/brand/trama-favicon.svg` y `src/app/icon.svg`)**: Isotipo cuadrado de cintas entrelazadas sobre pastilla `#0B1020`.
