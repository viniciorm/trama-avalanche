export const DEMO_EVENT = {
  code: "TRAMA-SANTIAGO-2026",
  title: "Encuentro TRAMA: Escena, Luz y Sonido 2026",
  subtitle: "Edición de Demostración · Datos sintéticos en Avalanche Fuji",
  organizer: "Colectivo Producción Austral (Organización Demo)",
  dateLabel: "Sábado 28 Nov 2026 · 19:30 hrs",
  venue: "Centro Cultural Nave Sur · Santiago (Escenario Sintético Demo)",
  heroImage:
    "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1600&q=80",
  photographerImage:
    "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1200&q=80",
  vipLoungeImage:
    "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1200&q=80",
  tiers: [
    {
      id: 0 as const,
      name: "Entrada General",
      badge: "Emisión gratuita de demostración · Fuji",
      priceLabel: "0 AVAX (Demo Testnet)",
      summary:
        "Acceso acreditado al escenario principal y foro sonoro. Incluye QR verificable de un solo ingreso y sello de participación general.",
      perks: [
        "Ingreso único validado en contrato inteligente",
        "Coleccionable digital dinámico con estado de acceso",
        "Sello acreditable: Escenario Principal y Foro Sonoro",
      ],
      vip: false,
    },
    {
      id: 1 as const,
      name: "Entrada VIP",
      badge: "Beneficios y experiencias VIP · Demo Fuji",
      priceLabel: "0 AVAX (Demo Testnet)",
      summary:
        "Acceso preferencial con alerta automática de llegada en el panel del organizador y sellos exclusivos de experiencias VIP.",
      perks: [
        "Aviso inmediato de llegada VIP al equipo anfitrión",
        "Experiencia exclusiva: Soundcheck y Backstage Técnico",
        "Experiencia exclusiva: Lounge Dorado y Encuentro con Artistas",
      ],
      vip: true,
    },
  ],
};

export interface WorkRolePreset {
  id: string;
  roleName: string;
  collaboratorAlias: string;
  conditionsSummary: string;
  suggestedAvax: string;
  suggestedDemoUsd: string;
  sampleEvidenceUri: string;
}

export const WORK_ROLE_PRESETS: WorkRolePreset[] = [
  {
    id: "fotografa",
    roleName: "Fotógrafa Oficial de Escenario",
    collaboratorAlias: "Camila Vega (Perfil Sintético Demo)",
    conditionsSummary:
      "Cobertura documental de prueba de sonido, escenario principal y retrato editorial en backstage (40 fotografías en alta resolución, licencia de difusión acreditada).",
    suggestedAvax: "0.05",
    suggestedDemoUsd: "180",
    sampleEvidenceUri:
      "https://trama-avalanche.vercel.app/evidencia-demo/fotografia-escenario-camila-vega",
  },
  {
    id: "sonidista",
    roleName: "Sonidista Principal FOH",
    collaboratorAlias: "Mateo Riquelme (Perfil Sintético Demo)",
    conditionsSummary:
      "Calibración de sistema lineal, mezcla en vivo FOH para 3 actos y entrega de grabación multipista estéreo.",
    suggestedAvax: "0.08",
    suggestedDemoUsd: "250",
    sampleEvidenceUri:
      "https://trama-avalanche.vercel.app/evidencia-demo/mezcla-foh-multipista",
  },
  {
    id: "iluminacion",
    roleName: "Diseñadora de Iluminación Escénica",
    collaboratorAlias: "Valentina Mora (Perfil Sintético Demo)",
    conditionsSummary:
      "Programación de timecode DMX, operación en vivo y memoria técnica de parches lumínicos.",
    suggestedAvax: "0.06",
    suggestedDemoUsd: "210",
    sampleEvidenceUri:
      "https://trama-avalanche.vercel.app/evidencia-demo/timecode-iluminacion-2026",
  },
  {
    id: "produccion",
    roleName: "Productor Técnico de Piso",
    collaboratorAlias: "Diego Alarcón (Perfil Sintético Demo)",
    conditionsSummary:
      "Coordinación de cambios de escenario, hospitalidad de artistas y cierre de acta operativa.",
    suggestedAvax: "0.07",
    suggestedDemoUsd: "220",
    sampleEvidenceUri:
      "https://trama-avalanche.vercel.app/evidencia-demo/acta-produccion-piso",
  },
];
