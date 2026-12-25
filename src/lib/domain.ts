export type TipoProceso = "licitacion" | "convenio_marco" | "compra_agil";

export type EtapaRadarId =
  | "interes"
  | "tdr"
  | "preparando"
  | "enviada"
  | "adjudicada"
  | "desestimada";

export const ETAPAS_RADAR: {
  id: EtapaRadarId;
  label: string;
  descripcion: string;
  color: string;
  badgeBg: string;
}[] = [
  {
    id: "interes",
    label: "Interés",
    descripcion: "Señal detectada en Mercado Público para evaluación inicial.",
    color: "#facc15",
    badgeBg: "bg-amber-400/20 text-amber-200 border-amber-400/50",
  },
  {
    id: "tdr",
    label: "TDR",
    descripcion: "Revisión de Bases Administrativas, TDR y consultas al foro.",
    color: "#38bdf8",
    badgeBg: "bg-sky-400/20 text-sky-200 border-sky-400/50",
  },
  {
    id: "preparando",
    label: "Preparando",
    descripcion: "Armado de anexos, propuesta técnica, económica y boleta de garantía.",
    color: "#ca8a04", // Amarillo mostaza
    badgeBg: "bg-[#ca8a04] text-white border-[#eab308]",
  },
  {
    id: "enviada",
    label: "Enviada",
    descripcion: "Oferta ingresada con comprobante/folio oficial en Mercado Público.",
    color: "#3b82f6",
    badgeBg: "bg-blue-600 text-white border-blue-400",
  },
  {
    id: "adjudicada",
    label: "Adjudicada",
    descripcion: "Resolución de adjudicación emitida y orden de compra en curso.",
    color: "#22c55e",
    badgeBg: "bg-emerald-600 text-white border-emerald-400",
  },
  {
    id: "desestimada",
    label: "Desestimada",
    descripcion: "Alerta activa: oferta no seleccionada / proceso desestimado.",
    color: "#ef4444",
    badgeBg: "bg-rose-600 text-white border-rose-400",
  },
];

export const CHECKLIST_BASE: { id: string; label: string; done: boolean }[] = [
  { id: "habilidad", label: "Verificar habilidad vigente en ChileProveedores", done: false },
  { id: "bases_md", label: "Extraer Bases Administrativas y Técnicas a Markdown (.md)", done: false },
  { id: "foro", label: "Revisar calendario de preguntas y respuestas del foro", done: false },
  { id: "cruce_cv", label: "Ejecutar cruce de CV, títulos y certificados de Mi Empresa", done: false },
  { id: "garantia", label: "Gestionar garantía de seriedad / fiel cumplimiento si aplica", done: false },
  { id: "anexos", label: "Firmar declaraciones juradas y oferta económica antes del cierre", done: false },
];

export type AnalisisCincoBloques = {
  fuente: "gemini" | "estructurado_oficial";
  generadoEn: string;
  resumenEjecutivo: string;
  administrativo: {
    titulo: string;
    puntos: string[];
    anexosExigidos?: string[];
    riesgo: string;
  };
  tecnico: {
    titulo: string;
    puntos: string[];
    perfilesRequeridos: string[];
  };
  comercial: {
    titulo: string;
    presupuestoTexto: string;
    modalidadPago: string;
    criteriosEvaluacion: string[];
  };
  garantia: {
    titulo: string;
    seriedadOferta: string;
    fielCumplimiento: string;
    glosa: string;
  };
  plazo: {
    titulo: string;
    fechaInicio?: string;
    fechaCierre?: string;
    duracionContrato: string;
    hitosEntrega: string[];
  };
};

export type AdjuntoOficial = {
  id: string;
  nombre: string;
  categoria: "Bases Administrativas" | "Bases Técnicas / TDR" | "Anexo Económico" | "Resolución";
  paginas: number;
  tamano: string;
  contenidoMd: string;
};

export function tipoBadgeStyle(tipo: string): {
  label: string;
  pillSolid: string;
  pillSoft: string;
  borderCard: string;
  hex: string;
} {
  if (tipo === "licitacion") {
    // Rojo Google (#EA4335)
    return {
      label: "Licitación",
      pillSolid: "bg-[#EA4335] text-white border-[#EA4335]",
      pillSoft: "bg-[#EA4335] text-white",
      borderCard: "border-2 border-[#EA4335]",
      hex: "#EA4335",
    };
  }
  if (tipo === "convenio_marco") {
    // Verde Google (#34A853)
    return {
      label: "Convenio Marco",
      pillSolid: "bg-[#34A853] text-white border-[#34A853]",
      pillSoft: "bg-[#34A853] text-white",
      borderCard: "border-2 border-[#34A853]",
      hex: "#34A853",
    };
  }
  if (tipo === "compra_agil") {
    // Morado / Lila Google (#A142F4)
    return {
      label: "Compra Ágil",
      pillSolid: "bg-[#A142F4] text-white border-[#A142F4]",
      pillSoft: "bg-[#A142F4] text-white",
      borderCard: "border-2 border-[#A142F4]",
      hex: "#A142F4",
    };
  }
  // Amarillo Google (#FBBC05)
  return {
    label: "Todos",
    pillSolid: "bg-[#FBBC05] text-slate-950 border-[#FBBC05]",
    pillSoft: "bg-[#FBBC05] text-slate-950",
    borderCard: "border-2 border-[#FBBC05]",
    hex: "#FBBC05",
  };
}

export const GOOGLE_PALETTE_9 = {
  azul: "#4285F4",
  rojo: "#EA4335",
  amarillo: "#FBBC05",
  verde: "#34A853",
  cian: "#24C1E0",
  naranja: "#FA903E",
  morado: "#A142F4",
  grisOscuro: "#3C4043",
  grisClaro: "#F1F3F4",
} as const;

export const SECTORES_GOBIERNO = [
  "Todos",
  "Salud",
  "Educación y Universidades",
  "Contraloría y Autónomos",
  "Gobierno Central",
  "Municipalidades",
  "Obras Públicas y Vivienda",
  "Defensa y Seguridad",
  "Otros",
] as const;

export const PALABRAS_BUSQUEDA_CHECKLIST = [
  "software",
  "licencias",
  "salud",
  "educación",
  "contraloría",
  "municipalidad",
  "obras",
  "mantención",
  "vehículos",
  "seguridad",
  "aseo",
  "energía",
  "mobiliario",
  "consultoría",
  "cloud / google",
  "SIG / mapas",
];

export function inferSectorGobierno(
  compradorRaw: string,
  textoExtraRaw = "",
): string {
  const txt = normalizeText(`${compradorRaw} ${textoExtraRaw}`);
  if (
    txt.includes("contraloria") ||
    txt.includes("fiscalia") ||
    txt.includes("banco central") ||
    txt.includes("tribunal") ||
    txt.includes("servicio electoral")
  ) {
    return "Contraloría y Autónomos";
  }
  if (
    txt.includes("salud") ||
    txt.includes("hospital") ||
    txt.includes("fonasa") ||
    txt.includes("cesfam") ||
    txt.includes("medico") ||
    txt.includes("clinico") ||
    txt.includes("isp") ||
    txt.includes("cenabast")
  ) {
    return "Salud";
  }
  if (
    txt.includes("educacion") ||
    txt.includes("universidad") ||
    txt.includes("mineduc") ||
    txt.includes("junaeb") ||
    txt.includes("junji") ||
    txt.includes("colegio") ||
    txt.includes("escolar") ||
    txt.includes("uchile")
  ) {
    return "Educación y Universidades";
  }
  if (txt.includes("municipalidad") || txt.includes("municipio") || txt.includes("ilustre")) {
    return "Municipalidades";
  }
  if (
    txt.includes("obras publicas") ||
    txt.includes("mop") ||
    txt.includes("minvu") ||
    txt.includes("serviu") ||
    txt.includes("vialidad") ||
    txt.includes("portuarias") ||
    txt.includes("aguas")
  ) {
    return "Obras Públicas y Vivienda";
  }
  if (
    txt.includes("carabineros") ||
    txt.includes("ejercito") ||
    txt.includes("armada") ||
    txt.includes("directemar") ||
    txt.includes("pdi") ||
    txt.includes("investigaciones") ||
    txt.includes("ciberseguridad")
  ) {
    return "Defensa y Seguridad";
  }
  if (
    txt.includes("ministerio") ||
    txt.includes("subsecretaria") ||
    txt.includes("servicio") ||
    txt.includes("direccion") ||
    txt.includes("agencia") ||
    txt.includes("gobierno regional") ||
    txt.includes("corfo") ||
    txt.includes("tesoreria") ||
    txt.includes("impuestos internos") ||
    txt.includes("sii")
  ) {
    return "Gobierno Central";
  }
  return "Otros";
}

export function etapaInfo(etapaId: string) {
  return ETAPAS_RADAR.find((e) => e.id === etapaId) ?? ETAPAS_RADAR[0];
}

export function normalizeText(text: string): string {
  return (text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function isOneEditAway(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (a.length > b.length) i += 1;
      else if (b.length > a.length) j += 1;
      else {
        i += 1;
        j += 1;
      }
    }
  }
  if (i < a.length || j < b.length) edits += 1;
  return edits <= 1;
}

export function scoreSearchProximity(haystackRaw: string, queryRaw: string): number {
  const q = normalizeText(queryRaw);
  if (!q) return 1;
  const haystack = normalizeText(haystackRaw);
  if (haystack.includes(q)) return 100;

  const words = haystack.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
  const tokens = q.split(/\s+/).filter(Boolean);
  let totalScore = 0;

  for (const tk of tokens) {
    if (haystack.includes(tk)) {
      totalScore += 30;
      continue;
    }
    if (tk.length > 4 && tk.endsWith("es") && haystack.includes(tk.slice(0, -2))) {
      totalScore += 25;
      continue;
    }
    if (tk.length > 3 && tk.endsWith("s") && haystack.includes(tk.slice(0, -1))) {
      totalScore += 25;
      continue;
    }
    // Raíz / prefijo cercano (primeros 3-4 caracteres si el usuario aún va escribiendo)
    const root = tk.length >= 4 ? tk.slice(0, Math.max(3, tk.length - 1)) : tk;
    if (root.length >= 3 && words.some((w) => w.startsWith(root))) {
      totalScore += 18;
      continue;
    }
    // Tolerancia tipográfica de 1 letra ("licensia" ~ "licencia", "sofware" ~ "software")
    if (tk.length >= 4 && words.some((w) => isOneEditAway(tk, w.slice(0, tk.length + 1)))) {
      totalScore += 14;
      continue;
    }
    return 0;
  }

  return totalScore;
}

export function matchesSearchQuery(haystackRaw: string, queryRaw: string): boolean {
  return scoreSearchProximity(haystackRaw, queryRaw) > 0;
}

export const CODIGO_MP_REGEX =
  /^(?:(?:CM|CO|COT|AG)-[A-Z0-9]+(?:-[A-Z0-9]+)*|\d+-\d+-[A-Z0-9]+|\d+-\d+[A-Z][A-Z0-9]*)$/i;

export function buildMercadoPublicoUrl(codigo: string, tipo?: string): string {
  const raw = codigo.trim().toUpperCase();
  const cleanNoPrefix = encodeURIComponent(raw.replace(/^CM-/, ""));
  if (tipo === "compra_agil" || /-CA\d{2}$/i.test(raw) || /-COT\d{2}$/i.test(raw)) {
    return `https://buscador.mercadopublico.cl/ficha?code=${cleanNoPrefix}`;
  }
  if (tipo === "convenio_marco" || raw.startsWith("CM-") || raw.includes("AISP")) {
    return `https://www.mercadopublico.cl/BuscarLicitacion?codigo=${cleanNoPrefix}`;
  }
  return `https://www.mercadopublico.cl/Procurement/Modules/RFB/DetailsAcquisition.aspx?idlicitacion=${cleanNoPrefix}`;
}

export const MONEDAS_CHILE = [
  { codigo: "CLP", nombre: "Peso Chileno ($ CLP)", simbolo: "$" },
  { codigo: "UF", nombre: "Unidad de Fomento (UF)", simbolo: "UF" },
  { codigo: "USD", nombre: "Dólar Estadounidense (USD)", simbolo: "US$" },
] as const;

export function formatClp(monto: number, moneda = "CLP"): string {
  const safe = Number.isFinite(monto) ? monto : 0;
  if (moneda === "UF") {
    return `${safe.toLocaleString("es-CL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} UF`;
  }
  if (moneda === "USD") {
    return `US$ ${safe.toLocaleString("es-CL", { maximumFractionDigits: 0 })}`;
  }
  return `$${Math.round(safe).toLocaleString("es-CL")}`;
}

export function clpAUfTexto(montoClp: number, valorUfClp = 38450): string {
  const safe = Number.isFinite(montoClp) ? montoClp : 0;
  const tasa = valorUfClp > 0 ? valorUfClp : 38450;
  const uf = safe / tasa;
  return `${uf.toLocaleString("es-CL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} UF`;
}

export const TASA_UF_CLP = 38450;
export const TASA_USD_CLP = 950;

export type MontoMultiMoneda = {
  original: string;
  uf: string | null;
  clp: string | null;
  usd: string | null;
};

export function montoMultiMoneda(
  monto: number,
  moneda: string,
  valorUfClp = TASA_UF_CLP,
  valorUsdClp = TASA_USD_CLP,
): MontoMultiMoneda {
  const safe = Number.isFinite(monto) ? monto : 0;
  const original = formatClp(safe, moneda);
  const tasaUf = valorUfClp > 0 ? valorUfClp : TASA_UF_CLP;
  const tasaUsd = valorUsdClp > 0 ? valorUsdClp : TASA_USD_CLP;

  if (moneda === "UF") {
    const clp = safe * tasaUf;
    return {
      original,
      uf: original,
      clp: formatClp(clp),
      usd: formatClp(clp / tasaUsd, "USD"),
    };
  }
  if (moneda === "USD") {
    const clp = safe * tasaUsd;
    return {
      original,
      uf: formatClp(clp / tasaUf, "UF"),
      clp: formatClp(clp),
      usd: original,
    };
  }
  return {
    original,
    uf: formatClp(safe / tasaUf, "UF"),
    clp: original,
    usd: formatClp(safe / tasaUsd, "USD"),
  };
}

export function formatFechaCl(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("es-CL", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatFechaHoraCl(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "—";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${dd}-${mm}-${yyyy} ${hh}:${mi}:00`;
}

export function diasHastaCierre(iso: string | Date | null | undefined): {
  dias: number | null;
  texto: string;
  urgente: boolean;
} {
  if (!iso) return { dias: null, texto: "sin fecha", urgente: false };
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return { dias: null, texto: "sin fecha", urgente: false };
  const diff = Math.ceil((d.getTime() - Date.now()) / 86_400_000);
  if (diff < 0) return { dias: diff, texto: `cerró hace ${Math.abs(diff)} días`, urgente: false };
  if (diff === 0) return { dias: 0, texto: "cierra hoy", urgente: true };
  if (diff === 1) return { dias: 1, texto: "en 1 día", urgente: true };
  return { dias: diff, texto: `en ${diff} días`, urgente: diff <= 5 };
}
