export const PERFIL_GEOSOLVE = {
  nombre: "GeoSolve SpA",
  rut: "76.842.910-4",
  stackTecnologico: [
    "Ingeniería & Consultoría Multisectorial",
    "GIS / Geomensura / Visores Territoriales",
    "Google Cloud Platform (GCP) & Maps",
    "Infraestructura, Mantención y Suministros",
    "Software, Licenciamiento y Datos",
  ],
  certificaciones: ["ChileProveedores Hábil", "ISO 9001 / ISO 27001", "Google Cloud Partner"],
  capacidadFinanciera: {
    boletasGarantiaHastaClp: 50_000_000,
    boletasGarantiaTexto: "$50.000.000 CLP",
  },
  experiencia: "5+ años en licitaciones públicas, convenio marco y compra ágil en todo Chile",
  descripcion: "Proveedor multisectorial del Estado y sector privado.",
};

export const KEYWORD_CLUSTERS = {
  OBRAS_MANTENCION: {
    label: "Obras y Mantención",
    terms: [
      { term: "mantencion", weight: 5 },
      { term: "obras", weight: 5 },
      { term: "construccion", weight: 5 },
      { term: "climatizacion", weight: 4 },
      { term: "pavimentos", weight: 4 },
      { term: "infraestructura", weight: 4 },
      { term: "electrica", weight: 4 },
    ],
  },
  SALUD_CLINICO: {
    label: "Salud e Insumos",
    terms: [
      { term: "salud", weight: 5 },
      { term: "medico", weight: 5 },
      { term: "insumos", weight: 5 },
      { term: "clinico", weight: 4 },
      { term: "hospital", weight: 4 },
      { term: "equipamiento", weight: 4 },
    ],
  },
  TRANSPORTE_VEHICULOS: {
    label: "Vehículos y Logística",
    terms: [
      { term: "vehiculos", weight: 5 },
      { term: "camionetas", weight: 5 },
      { term: "arriendo", weight: 4 },
      { term: "transporte", weight: 5 },
      { term: "flota", weight: 4 },
      { term: "maquinaria", weight: 4 },
    ],
  },
  SEGURIDAD_SERVICIOS: {
    label: "Seguridad y Servicios",
    terms: [
      { term: "seguridad", weight: 5 },
      { term: "vigilancia", weight: 5 },
      { term: "guardias", weight: 4 },
      { term: "camaras", weight: 4 },
      { term: "cctv", weight: 4 },
      { term: "aseo", weight: 4 },
    ],
  },
  INGENIERIA_TERRITORIO: {
    label: "Ingeniería, GIS y Ambiente",
    terms: [
      { term: "ingenieria", weight: 5 },
      { term: "geomensura", weight: 5 },
      { term: "topografia", weight: 5 },
      { term: "ambiental", weight: 4 },
      { term: "gis", weight: 4 },
      { term: "sig", weight: 4 },
      { term: "visor", weight: 4 },
      { term: "google maps", weight: 4 },
    ],
  },
  SUMINISTROS_MOBILIARIO: {
    label: "Mobiliario y Suministros",
    terms: [
      { term: "mobiliario", weight: 5 },
      { term: "oficina", weight: 4 },
      { term: "sillas", weight: 4 },
      { term: "ferreteria", weight: 4 },
      { term: "materiales", weight: 4 },
      { term: "alimentacion", weight: 4 },
    ],
  },
  CAPACITACION_CONSULTORIA: {
    label: "Consultoría y Capacitación",
    terms: [
      { term: "consultoria", weight: 5 },
      { term: "capacitacion", weight: 5 },
      { term: "cursos", weight: 4 },
      { term: "estudio", weight: 4 },
      { term: "asesoria", weight: 4 },
    ],
  },
  TECNOLOGIA_LICENCIAS: {
    label: "Tecnología, Cloud y Licencias",
    terms: [
      { term: "licencias", weight: 5 },
      { term: "software", weight: 4 },
      { term: "cloud", weight: 4 },
      { term: "gcp", weight: 4 },
      { term: "google", weight: 4 },
      { term: "datos", weight: 3 },
      { term: "firma", weight: 4 },
    ],
  },
} as const;

export type KeywordClusterKey = keyof typeof KEYWORD_CLUSTERS;

function norm(s: string): string {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function matchKeywordClusters(
  textRaw: string,
  selectedClusters?: KeywordClusterKey[],
): {
  matches: string[];
  clustersMatched: KeywordClusterKey[];
  totalWeight: number;
} {
  const haystack = norm(textRaw);
  const keys =
    selectedClusters && selectedClusters.length > 0
      ? selectedClusters
      : (Object.keys(KEYWORD_CLUSTERS) as KeywordClusterKey[]);

  const matches: string[] = [];
  const clustersMatched: KeywordClusterKey[] = [];
  let totalWeight = 0;

  for (const key of keys) {
    const cluster = KEYWORD_CLUSTERS[key];
    let hitCluster = false;
    for (const { term, weight } of cluster.terms) {
      const nt = norm(term);
      if (haystack.includes(nt)) {
        matches.push(term);
        totalWeight += weight;
        hitCluster = true;
      }
    }
    if (hitCluster) clustersMatched.push(key);
  }

  return { matches, clustersMatched, totalWeight };
}

export function calcularMatchGeoSolve(item: {
  nombre: string;
  descripcion?: string | null;
  rubros?: string | null;
  monto?: number | null;
  tipo?: string | null;
}): {
  score: number;
  garantiaExcedeLimite: boolean;
  garantiaEstimadaClp: number;
  tagsCoincidentes: string[];
} {
  const corpus = `${item.nombre} ${item.descripcion ?? ""} ${item.rubros ?? ""}`;
  const { matches, totalWeight } = matchKeywordClusters(corpus);

  const monto = Number(item.monto ?? 0);
  const esCompraAgil = item.tipo === "compra_agil";
  const garantiaEstimadaClp = esCompraAgil ? 0 : Math.round(monto * 0.05);
  const garantiaExcedeLimite =
    garantiaEstimadaClp > PERFIL_GEOSOLVE.capacidadFinanciera.boletasGarantiaHastaClp;

  let score = 55;
  if (totalWeight >= 12) {
    score = 94;
  } else if (totalWeight >= 8) {
    score = 88;
  } else if (totalWeight >= 4) {
    score = 82;
  } else if (matches.length > 0) {
    score = 76;
  }

  if (garantiaExcedeLimite) {
    score = Math.max(48, score - 16);
  }

  return {
    score: Math.min(98, score),
    garantiaExcedeLimite,
    garantiaEstimadaClp,
    tagsCoincidentes: Array.from(new Set(matches)).slice(0, 5),
  };
}
