"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Briefcase,
  Building2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Download,
  ExternalLink,
  FileText,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Table,
  TrendingUp,
  Zap,
} from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import {
  CODIGO_MP_REGEX,
  PALABRAS_BUSQUEDA_CHECKLIST,
  SECTORES_GOBIERNO,
  clpAUfTexto,
  diasHastaCierre,
  etapaInfo,
  formatClp,
  formatFechaCl,
  formatFechaHoraCl,
  inferSectorGobierno,
  normalizeText,
  scoreSearchProximity,
  tipoBadgeStyle,
} from "@/lib/domain";
import { calcularMatchGeoSolve } from "@/lib/keywords-geosolve";
import type { ProcesoMp } from "@/db/schema";
import { AIEvaluatorModal } from "@/components/AIEvaluatorModal";
import { LoadingBlock, useToast } from "@/components/ui";

type DashboardStats = {
  seguimiento: {
    total: number;
    pipelineVentasTotal: number;
  };
  crmRadar?: {
    sincronizadas: number;
    pipelineClp: number;
  };
  miEmpresa?: {
    razonSocial: string;
    documentos: number;
  };
  cuentasTotal?: number;
  backupV4?: {
    actualizadoEn: string;
  };
};

const HORA_MS = 60 * 60 * 1000;

export default function HomePage() {
  const router = useRouter();
  const { push } = useToast();
  const tablaRef = useRef<HTMLDivElement | null>(null);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [procesos, setProcesos] = useState<ProcesoMp[]>([]);
  const [loading, setLoading] = useState(true);

  // Buscador en vivo + Set de palabras con paloma (✓) + Sector del Gobierno + Indexador IA
  const [q, setQ] = useState("");
  const [tipoActivo, setTipoActivo] = useState<string>("todos");
  const [statusFiltro, setStatusFiltro] = useState<"ACTIVAS" | "VENCIDAS" | "TODAS">("ACTIVAS");
  const [sectorGobierno, setSectorGobierno] = useState<string>("Todos");

  // Set desplegable de palabras con palomas (✓)
  const [palabrasDisponibles, setPalabrasDisponibles] = useState<string[]>(
    PALABRAS_BUSQUEDA_CHECKLIST,
  );
  const [palabrasMarcadas, setPalabrasMarcadas] = useState<string[]>([]);
  const [checklistAbierto, setChecklistAbierto] = useState(false);

  const [isTableExpanded, setIsTableExpanded] = useState(true);
  const [buscandoServidor, setBuscandoServidor] = useState(false);
  const [indexandoIa, setIndexandoIa] = useState(false);

  const [aiModalProceso, setAiModalProceso] = useState<ProcesoMp | null>(null);

  // Respaldo cada 1 hora
  const [ultimoRespaldo, setUltimoRespaldo] = useState<Date>(new Date());
  const [minutosRestantes, setMinutosRestantes] = useState<number>(60);
  const [respaldandoHora, setRespaldandoHora] = useState(false);
  const [descargandoV6, setDescargandoV6] = useState(false);

  // Ciclo Local / Estado Nube
  const [ejecutandoCicloLocal, setEjecutandoCicloLocal] = useState(false);
  const [consultaEstadoNube, setConsultaEstadoNube] = useState(false);
  const [estadoCiclo, setEstadoCiclo] = useState<{
    modoActivo: "local" | "nube" | null;
    ultimoCiclo: {
      origen: string;
      ejecutadoEn: string;
      etiqueta: string;
    } | null;
    estadoNube: string;
    detalleNube: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [statsRes, oppRes] = await Promise.all([
        apiFetch<{ data: DashboardStats }>("/api/stats"),
        apiFetch<{ data: ProcesoMp[] }>("/api/oportunidades"),
      ]);
      setStats(statsRes.data);
      setProcesos(oppRes.data);
      if (statsRes.data.backupV4?.actualizadoEn) {
        const d = new Date(statsRes.data.backupV4.actualizadoEn);
        if (!Number.isNaN(d.getTime())) setUltimoRespaldo(d);
      }
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [push]);

  useEffect(() => {
    void loadAll();
    const onRefresh = () => void loadAll();
    const onReset = () => {
      setQ("");
      setTipoActivo("todos");
      setSectorGobierno("Todos");
      setPalabrasMarcadas([]);
      setStatusFiltro("ACTIVAS");
    };
    window.addEventListener("radar:refresh", onRefresh);
    window.addEventListener("radar:reset-home", onReset);
    return () => {
      window.removeEventListener("radar:refresh", onRefresh);
      window.removeEventListener("radar:reset-home", onReset);
    };
  }, [loadAll]);

  const ejecutarRespaldoVersion = useCallback(
    async (silencioso = false) => {
      setRespaldandoHora(true);
      try {
        await apiFetch("/api/copia", { method: "POST" });
        const ahora = new Date();
        setUltimoRespaldo(ahora);
        setMinutosRestantes(60);
        if (!silencioso) {
          push("Procesamiento horario y respaldo V6 completados");
        }
      } catch (err) {
        if (!silencioso) push(errorMessage(err), "error");
      } finally {
        setRespaldandoHora(false);
      }
    },
    [push],
  );

  useEffect(() => {
    const tick = window.setInterval(() => {
      const transcurrido = Date.now() - ultimoRespaldo.getTime();
      const restante = Math.max(0, Math.ceil((HORA_MS - transcurrido) / 60000));
      setMinutosRestantes(restante);
      if (transcurrido >= HORA_MS) {
        void ejecutarRespaldoVersion(true);
      }
    }, 30000);
    return () => window.clearInterval(tick);
  }, [ultimoRespaldo, ejecutarRespaldoVersion]);

  const cargarEstadoCiclo = useCallback(async () => {
    setConsultaEstadoNube(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        estadoCiclo: {
          modoActivo: "local" | "nube" | null;
          ultimoCiclo: {
            origen: string;
            modo: "local" | "nube";
            ejecutadoEn: string;
            etiqueta: string;
          } | null;
          estadoNube: string;
          detalleNube: string;
        };
      }>("/api/estado-ciclo");
      const c = res.estadoCiclo;
      setEstadoCiclo({
        modoActivo: c.modoActivo,
        ultimoCiclo: c.ultimoCiclo,
        estadoNube: c.estadoNube,
        detalleNube: c.detalleNube,
      });
    } catch (err) {
      push(`No se pudo leer el estado del ciclo: ${errorMessage(err)}`, "error");
    } finally {
      setConsultaEstadoNube(false);
    }
  }, [push]);

  const ejecutarCicloLocal = useCallback(async () => {
    setEjecutandoCicloLocal(true);
    try {
      await apiFetch("/api/robots", {
        method: "POST",
        body: JSON.stringify({ accion: "ejecutar_ciclo_horario" }),
      });
      await cargarEstadoCiclo();
      push("Ciclo local ejecutado. Se procesaron alertas y se actualizaron los estados.");
    } catch (err) {
      push(`No se pudo forzar el ciclo local: ${errorMessage(err)}`, "error");
    } finally {
      setEjecutandoCicloLocal(false);
    }
  }, [cargarEstadoCiclo, push]);

  const verEstadoNube = useCallback(async () => {
    await cargarEstadoCiclo();
  }, [cargarEstadoCiclo]);

  useEffect(() => {
    void cargarEstadoCiclo();
  }, [cargarEstadoCiclo]);

  async function descargarVersionV6Mac() {
    setDescargandoV6(true);
    try {
      const res = await fetch("/api/copia", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "radar-oportunidades-V6-mac.zip";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      push("Versión V6 descargada en tu Mac");
    } catch (err) {
      push(`Descárgala también desde /copia: ${errorMessage(err)}`, "error");
    } finally {
      setDescargandoV6(false);
    }
  }

  function exportarCsv(items: Array<{ proceso: ProcesoMp; match: { score: number } }>) {
    const header = [
      "Codigo",
      "Tipo",
      "Sector_Estado",
      "Match",
      "Nombre",
      "Organismo",
      "RUT",
      "Monto_CLP",
      "Fecha_Cierre",
      "Estado",
    ];
    const lines = items.map(({ proceso: r, match }) =>
      [
        r.codigo,
        r.tipo,
        `"${inferSectorGobierno(r.comprador, `${r.nombre} ${r.rubros ?? ""}`)}"`,
        `${match.score}%`,
        `"${r.nombre.replace(/"/g, '""')}"`,
        `"${r.comprador.replace(/"/g, '""')}"`,
        r.rutComprador,
        r.monto,
        formatFechaHoraCl(r.fechaCierre),
        r.estado,
      ].join(";"),
    );
    const csv = "\uFEFF" + [header.join(";"), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reporte-radar-oportunidades-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    push("Reporte CSV / Excel descargado");
  }

  function togglePalabraChecklist(palabra: string) {
    setPalabrasMarcadas((prev) =>
      prev.includes(palabra) ? prev.filter((p) => p !== palabra) : [...prev, palabra],
    );
  }

  function agregarPalabraActualAlSet() {
    const limpia = q.trim().toLowerCase();
    if (!limpia) return;
    if (!palabrasDisponibles.includes(limpia)) {
      setPalabrasDisponibles((prev) => [limpia, ...prev]);
    }
    if (!palabrasMarcadas.includes(limpia)) {
      setPalabrasMarcadas((prev) => [...prev, limpia]);
    }
    setChecklistAbierto(true);
    push(`Palabra «${limpia}» marcada con ✓ en tu set de búsqueda`);
  }

  async function handleIndexarConIaHome() {
    const termino = q.trim() || palabrasMarcadas[0] || "";
    if (!termino && sectorGobierno === "Todos") {
      push("Escribe ej: software o licencia, o elige un Sector de Gobierno para indexar con IA", "error");
      return;
    }
    setIndexandoIa(true);
    try {
      const res = await apiFetch<{
        data: { totalProcesos: number; resumenIa: string };
      }>("/api/indexar-ia", {
        method: "POST",
        body: JSON.stringify({ termino, sector: sectorGobierno }),
      });
      await loadAll();
      push(res.data.resumenIa);
      tablaRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setIndexandoIa(false);
    }
  }

  const enriquecidos = useMemo(() => {
    return procesos.map((p) => {
      const match = calcularMatchGeoSolve(p);
      const cierre = diasHastaCierre(p.fechaCierre);
      const expired =
        (cierre.dias !== null && cierre.dias < 0) ||
        p.estado.toLowerCase() === "cerrada";
      const sector = inferSectorGobierno(p.comprador, `${p.nombre} ${p.rubros ?? ""}`);
      return { proceso: p, match, cierre, expired, sector };
    });
  }, [procesos]);

  const activas = useMemo(() => enriquecidos.filter((x) => !x.expired), [enriquecidos]);
  const vencidas = useMemo(() => enriquecidos.filter((x) => x.expired), [enriquecidos]);
  const urgentes = useMemo(
    () => activas.filter((x) => x.cierre.dias !== null && x.cierre.dias >= 0 && x.cierre.dias <= 3),
    [activas],
  );
  const misPostuladas30Dias = useMemo(
    () => enriquecidos.filter((x) => x.proceso.enSeguimiento),
    [enriquecidos],
  );
  const montoTotalMillones = useMemo(
    () => Math.round(activas.reduce((acc, x) => acc + (x.proceso.monto || 0), 0) / 1_000_000),
    [activas],
  );

  // Filtrado combinando texto aproximado + palabras marcadas con ✓ + sector de gobierno + estado vigencia
  const itemsCoincidentesPorTexto = useMemo(() => {
    const hasQuery = q.trim().length > 0;
    return enriquecidos
      .map((entry) => {
        const { proceso: r, expired, sector } = entry;
        if (sectorGobierno !== "Todos" && sector !== sectorGobierno) return null;

        const corpus = `${r.codigo} ${r.nombre} ${r.descripcion} ${r.comprador} ${r.rutComprador} ${r.comuna ?? ""} ${r.rubros ?? ""}`;

        // Si el usuario marcó palabras con paloma (✓), filtra por cualquiera de las palabras marcadas
        if (palabrasMarcadas.length > 0) {
          const hitSet = palabrasMarcadas.some((pw) => {
            const partes = pw.split("/").map((s) => s.trim());
            return partes.some((pt) => scoreSearchProximity(corpus, pt) > 0);
          });
          if (!hitSet) return null;
        }

        if (!hasQuery) {
          if (statusFiltro === "ACTIVAS" && expired) return null;
          if (statusFiltro === "VENCIDAS" && !expired) return null;
          return { ...entry, prox: 1 };
        }

        const prox = scoreSearchProximity(corpus, q);
        return prox > 0 ? { ...entry, prox } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.prox - a.prox);
  }, [enriquecidos, sectorGobierno, palabrasMarcadas, statusFiltro, q]);

  const filteredTableItems = useMemo(() => {
    if (tipoActivo === "todos") return itemsCoincidentesPorTexto;
    return itemsCoincidentesPorTexto.filter(({ proceso: r }) => r.tipo === tipoActivo);
  }, [itemsCoincidentesPorTexto, tipoActivo]);

  const sugerenciasCercanas = useMemo(() => {
    const nq = normalizeText(q);
    if (nq.length < 2) return [];
    const pool = new Set<string>();
    for (const p of procesos) {
      for (const part of `${p.rubros ?? ""}, ${p.comprador}, ${p.codigo}`.split(/[,·]/)) {
        const clean = part.trim();
        if (clean.length >= 3 && clean.length <= 40 && scoreSearchProximity(clean, nq) > 0) {
          pool.add(clean);
        }
        if (pool.size >= 8) break;
      }
      if (pool.size >= 8) break;
    }
    return Array.from(pool).slice(0, 7);
  }, [procesos, q]);

  async function handleEjecutarBusqueda(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setIsTableExpanded(true);
    const clean = q.trim();
    setBuscandoServidor(true);
    try {
      if (CODIGO_MP_REGEX.test(clean)) {
        await apiFetch("/api/oportunidades", {
          method: "POST",
          body: JSON.stringify({ codigo: clean.toUpperCase() }),
        });
      }
      const params = new URLSearchParams();
      if (clean) params.set("q", clean);
      if (tipoActivo !== "todos") params.set("tipo", tipoActivo);
      const res = await apiFetch<{ data: ProcesoMp[] }>(`/api/oportunidades?${params.toString()}`);
      if (!clean && tipoActivo === "todos") {
        setProcesos(res.data);
      } else if (res.data.length > 0) {
        setProcesos((prev) => {
          const map = new Map<string, ProcesoMp>();
          for (const item of res.data) map.set(item.codigo, item);
          for (const item of prev) if (!map.has(item.codigo)) map.set(item.codigo, item);
          return Array.from(map.values());
        });
      }
      tablaRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setBuscandoServidor(false);
    }
  }

  async function handlePostular(p: ProcesoMp) {
    try {
      const nuevoEstado = !p.enSeguimiento;
      const res = await apiFetch<{ data: ProcesoMp }>(
        `/api/procesos/${encodeURIComponent(p.codigo)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            enSeguimiento: nuevoEstado,
            etapaSeguimiento: nuevoEstado ? "tdr" : p.etapaSeguimiento,
          }),
        },
      );
      setProcesos((prev) => prev.map((x) => (x.id === p.id ? res.data : x)));
      push(
        nuevoEstado
          ? `${p.codigo} seleccionado en Mis Postulaciones (Últimos 30 días)`
          : `${p.codigo} retirado de Mis Postulaciones`,
      );
      const s = await apiFetch<{ data: DashboardStats }>("/api/stats");
      setStats(s.data);
    } catch (err) {
      push(errorMessage(err), "error");
    }
  }

  async function handleCrearAlertaRapida(p: ProcesoMp) {
    try {
      const primeraClave = (p.rubros || p.nombre).split(",")[0]?.trim().slice(0, 35) || p.codigo;
      await apiFetch("/api/alertas", {
        method: "POST",
        body: JSON.stringify({
          accion: "crear_regla",
          nombre: `Seguimiento ${p.codigo}`,
          palabrasClave: `${p.codigo}, ${primeraClave}`,
          montoMinimoClp: 0,
        }),
      });
      push(`🔔 Alerta activada para ${p.codigo}`);
    } catch (err) {
      push(errorMessage(err), "error");
    }
  }

  if (loading && procesos.length === 0) {
    return <LoadingBlock label="Cargando Centro de Monitoreo & Oportunidades…" />;
  }

  const conteoBusquedaTodos = itemsCoincidentesPorTexto.length;
  const conteoBusquedaLic = itemsCoincidentesPorTexto.filter(
    ({ proceso: p }) => p.tipo === "licitacion",
  ).length;
  const conteoBusquedaCm = itemsCoincidentesPorTexto.filter(
    ({ proceso: p }) => p.tipo === "convenio_marco",
  ).length;
  const conteoBusquedaCa = itemsCoincidentesPorTexto.filter(
    ({ proceso: p }) => p.tipo === "compra_agil",
  ).length;

  const buscadorBorderColor =
    tipoActivo === "licitacion"
      ? "border-2 border-[#EA4335]"
      : tipoActivo === "convenio_marco"
        ? "border-2 border-[#34A853]"
        : tipoActivo === "compra_agil"
          ? "border-2 border-[#A142F4]"
          : "border-2 border-[#FBBC05]";

  return (
    <div className="space-y-6 pb-12">
      {/* BARRA COMPACTA DE RESPALDO CADA 1 HORA */}
      <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#FBBC05]/40 bg-[#0f172a] px-4 py-2.5 text-xs text-slate-200 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 shrink-0 text-[#FBBC05]" />
          <span>
            <strong className="text-white">Respaldo programado cada 1 hora:</strong> próximo en{" "}
            <strong>{minutosRestantes} min</strong> (último:{" "}
            {ultimoRespaldo.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })}).
          </span>
        </div>
        <div className="flex flex-wrap shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void ejecutarRespaldoVersion(false)}
            disabled={respaldandoHora}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#FBBC05] px-3 py-1 font-bold text-slate-950 transition hover:brightness-105 disabled:opacity-60"
          >
            <RefreshCw className={`h-3 w-3 ${respaldandoHora ? "animate-spin" : ""}`} />
            <span>{respaldandoHora ? "Guardando…" : "Respaldar ahora"}</span>
          </button>
          <button
            type="button"
            onClick={() => void descargarVersionV6Mac()}
            disabled={descargandoV6}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#4285F4] px-3 py-1 font-bold text-white transition hover:brightness-110 disabled:opacity-60"
          >
            <Download className="h-3 w-3" />
            <span>{descargandoV6 ? "Generando…" : "Descargar V6 Mac (.zip)"}</span>
          </button>
          <span className="mx-1 h-4 w-px bg-slate-700" />
          <button
            type="button"
            onClick={() => void ejecutarCicloLocal()}
            disabled={ejecutandoCicloLocal}
            title="Forzar un ciclo de procesamiento ahora en esta máquina (dev local)"
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#34A853] px-3 py-1 font-bold text-white transition hover:brightness-110 disabled:opacity-60"
          >
            <Zap className={`h-3 w-3 ${ejecutandoCicloLocal ? "animate-pulse" : ""}`} />
            <span>{ejecutandoCicloLocal ? "Procesando…" : "Ciclo Local"}</span>
          </button>
          <button
            type="button"
            onClick={() => void verEstadoNube()}
            disabled={consultaEstadoNube}
            title="Leer qué ciclo corrió en la nube (Vercel) sobre la base compartida"
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#A142F4] px-3 py-1 font-bold text-white transition hover:brightness-110 disabled:opacity-60"
          >
            <Cloud className="h-3 w-3" />
            <span>{consultaEstadoNube ? "Consultando…" : "Estado Nube"}</span>
          </button>
        </div>
      </div>

      {/* ESTADO DEL ÚLTIMO CICLO (LOCAL / NUBE) */}
      {estadoCiclo && (
        <div className="flex flex-col gap-1 rounded-xl border border-slate-700 bg-[#0f172a] px-4 py-2 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                estadoCiclo.modoActivo === "nube"
                  ? "bg-[#A142F4]/20 text-[#E1B0FF]"
                  : "bg-[#34A853]/20 text-[#8FE0B0]"
              }`}
            >
              {estadoCiclo.modoActivo === "nube" ? "Último ciclo: NUBE" : "Último ciclo: LOCAL"}
            </span>
            {estadoCiclo.ultimoCiclo ? (
              <span>
                {estadoCiclo.ultimoCiclo.etiqueta} ·{" "}
                {new Date(estadoCiclo.ultimoCiclo.ejecutadoEn).toLocaleString("es-CL", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            ) : (
              <span>Aún no hay ciclos registrados en memoria.</span>
            )}
          </div>
          <div className="text-[11px] text-slate-400 sm:max-w-[45%] sm:text-right">{estadoCiclo.detalleNube}</div>
        </div>
      )}

      {/* 1. VENTANA DEL BUSCADOR AL INICIO + SET DE PALABRAS CON PALOMA (✓) + SECTOR GOBIERNO + INDEXADOR IA */}
      <section className={`rounded-2xl bg-white p-5 text-slate-900 shadow-lg ${buscadorBorderColor}`}>
        <form onSubmit={(e) => void handleEjecutarBusqueda(e)} className="space-y-3.5">
          {/* Fila principal: Caja de búsqueda + Botón Indexador IA */}
          <div className="flex flex-col gap-2.5 lg:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Escribe palabra o inicio de palabra (ej: software, licencia, contraloria, salud, educación, obras)..."
                className="h-12 w-full rounded-xl border-2 border-slate-300 bg-white pr-28 pl-11 text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#4285F4] sm:text-base"
              />
              {q ? (
                <button
                  type="button"
                  onClick={() => setQ("")}
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg bg-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-300"
                >
                  ✕ Limpiar
                </button>
              ) : null}
            </div>

            {/* Botón Indexador IA directo */}
            <button
              type="button"
              disabled={indexandoIa}
              onClick={() => void handleIndexarConIaHome()}
              className="inline-flex h-12 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#A142F4] px-5 text-xs font-extrabold text-white shadow transition hover:brightness-110 disabled:opacity-60 sm:text-sm"
            >
              <Sparkles className="h-4 w-4" />
              <span>{indexandoIa ? "Indexando…" : "Indexar con IA y Mostrar"}</span>
            </button>
          </div>

          {/* Sugerencias aproximadas mientras escribe + guardar palabra con paloma ✓ */}
          {(sugerenciasCercanas.length > 0 || q.trim().length >= 2) ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#4285F4]">
                  Cercano a «{q}»:
                </span>
                {sugerenciasCercanas.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => setQ(sug)}
                    className="cursor-pointer rounded-full border border-blue-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-800 hover:bg-[#4285F4] hover:text-white"
                  >
                    {sug}
                  </button>
                ))}
              </div>
              {q.trim().length >= 2 ? (
                <button
                  type="button"
                  onClick={agregarPalabraActualAlSet}
                  className="cursor-pointer rounded-lg bg-[#34A853] px-3 py-1 text-xs font-bold text-white hover:brightness-110"
                >
                  ✓ Marcar «{q.trim()}» en mi Set
                </button>
              ) : null}
            </div>
          ) : null}

          {/* FILA DE CONTROLES DESPLEGABLES SOLICITADOS:
              1) Set de palabras con paloma (✓) desplegable
              2) Al lado: Selector por Sector del Gobierno (Salud, Educación, Contraloría, etc.) + ir a Datos Abiertos */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Botón desplegable del Set de Palabras con Paloma ✓ */}
              <button
                type="button"
                onClick={() => setChecklistAbierto((v) => !v)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
                  palabrasMarcadas.length > 0
                    ? "border-[#34A853] bg-[#34A853] text-white"
                    : "border-slate-300 bg-white text-slate-800 hover:border-[#4285F4]"
                }`}
              >
                <CheckSquare className="h-4 w-4" />
                <span>
                  Set de Palabras Clave{" "}
                  {palabrasMarcadas.length > 0 ? `(${palabrasMarcadas.length} con ✓)` : ""}
                </span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${checklistAbierto ? "rotate-180" : ""}`}
                />
              </button>

              {/* Al lado: Botón / Selector por Sector del Gobierno */}
              <div className="flex items-center gap-1.5">
                <Building2 className="h-4 w-4 text-[#4285F4]" />
                <select
                  value={sectorGobierno}
                  onChange={(e) => setSectorGobierno(e.target.value)}
                  className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs font-extrabold text-slate-800 outline-none focus:border-[#4285F4]"
                >
                  {SECTORES_GOBIERNO.map((sec) => (
                    <option key={sec} value={sec}>
                      Sector Gobierno: {sec}
                    </option>
                  ))}
                </select>
              </div>

              {/* Botón directo a la Ficha de Datos Abiertos del sector/búsqueda */}
              <Link
                href="/datos-abiertos"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#24C1E0] bg-[#24C1E0]/15 px-3.5 text-xs font-extrabold text-sky-900 transition hover:bg-[#24C1E0] hover:text-slate-950"
              >
                <span>Ver Fichas en Datos Abiertos →</span>
              </Link>
            </div>

            {/* Conmutador Activas / Vencidas / Todas */}
            <div className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white p-1">
              <button
                type="button"
                onClick={() => setStatusFiltro("ACTIVAS")}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-bold ${
                  statusFiltro === "ACTIVAS"
                    ? "bg-[#34A853] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Activas ({activas.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFiltro("VENCIDAS")}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-bold ${
                  statusFiltro === "VENCIDAS"
                    ? "bg-[#EA4335] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Vencidas ({vencidas.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFiltro("TODAS")}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-bold ${
                  statusFiltro === "TODAS"
                    ? "bg-[#3C4043] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Todas ({procesos.length})
              </button>
            </div>
          </div>

          {/* Panel desplegable de palabras con paloma ✓ */}
          {checklistAbierto ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-extrabold text-slate-800">
                  Marca con una paloma (✓) las palabras que deseas combinar en tu búsqueda:
                </p>
                {palabrasMarcadas.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setPalabrasMarcadas([])}
                    className="text-xs font-bold text-[#EA4335] underline"
                  >
                    Desmarcar todas
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                {palabrasDisponibles.map((pw) => {
                  const checked = palabrasMarcadas.includes(pw);
                  return (
                    <button
                      key={pw}
                      type="button"
                      onClick={() => togglePalabraChecklist(pw)}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs font-bold transition ${
                        checked
                          ? "border-[#34A853] bg-[#34A853] text-white shadow-2xs"
                          : "border-slate-300 bg-white text-slate-700 hover:border-[#34A853]"
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Square className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                      <span className="truncate">{pw}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* BOTONES DE MODALIDAD CON COLORES GOOGLE + CANTIDAD DE BÚSQUEDA DEBAJO DE CADA PALABRA */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <button
              type="button"
              onClick={() => setTipoActivo("todos")}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-[#d99b00] bg-[#FBBC05] px-4 py-2.5 text-slate-950 shadow-sm transition hover:brightness-105 ${
                tipoActivo === "todos" ? "ring-2 ring-slate-900 ring-offset-1" : "opacity-90"
              }`}
            >
              <span className="text-xs font-extrabold sm:text-sm">Todos</span>
              <span className="mt-0.5 text-[11px] font-bold">
                {conteoBusquedaTodos} en búsqueda
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTipoActivo("licitacion")}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-[#c5221f] bg-[#EA4335] px-4 py-2.5 text-white shadow-sm transition hover:brightness-110 ${
                tipoActivo === "licitacion" ? "ring-2 ring-slate-900 ring-offset-1" : "opacity-90"
              }`}
            >
              <span className="text-xs font-extrabold sm:text-sm">Licitaciones</span>
              <span className="mt-0.5 text-[11px] font-bold">
                {conteoBusquedaLic} en búsqueda
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTipoActivo("convenio_marco")}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-[#1e8e3e] bg-[#34A853] px-4 py-2.5 text-white shadow-sm transition hover:brightness-110 ${
                tipoActivo === "convenio_marco" ? "ring-2 ring-slate-900 ring-offset-1" : "opacity-90"
              }`}
            >
              <span className="text-xs font-extrabold sm:text-sm">Convenio Marco</span>
              <span className="mt-0.5 text-[11px] font-bold">
                {conteoBusquedaCm} en búsqueda
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTipoActivo("compra_agil")}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-[#7e22ce] bg-[#A142F4] px-4 py-2.5 text-white shadow-sm transition hover:brightness-110 ${
                tipoActivo === "compra_agil" ? "ring-2 ring-slate-900 ring-offset-1" : "opacity-90"
              }`}
            >
              <span className="text-xs font-extrabold sm:text-sm">Compra Ágil</span>
              <span className="mt-0.5 text-[11px] font-bold">
                {conteoBusquedaCa} en búsqueda
              </span>
            </button>

            <button
              type="submit"
              disabled={buscandoServidor}
              className="col-span-2 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-[#1a73e8] bg-[#4285F4] px-5 py-2.5 text-white shadow-md transition hover:bg-[#1a73e8] disabled:opacity-60 sm:col-span-1"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold sm:text-sm">
                <Search className="h-4 w-4" />
                <span>{buscandoServidor ? "Buscando…" : "Buscar"}</span>
              </span>
              <span className="mt-0.5 text-[11px] font-bold">
                {filteredTableItems.length} mostrados
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* 2. LAS 4 VENTANAS KPI CON LOS COLORES OFICIALES DE GOOGLE + CLP & UF */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border-2 border-[#34A853] bg-white p-5 text-slate-900 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold tracking-wider text-[#34A853] uppercase">
              Oportunidades Activas
            </span>
            <div className="rounded-xl bg-[#34A853]/15 p-2 text-[#34A853]">
              <Briefcase className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">{activas.length}</span>
            <span className="rounded bg-[#34A853] px-2.5 py-0.5 text-xs font-bold text-white">
              Vigentes
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-600">Catálogo activo últimos 30 días</p>
        </div>

        <div className="rounded-2xl border-2 border-[#EA4335] bg-white p-5 text-slate-900 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold tracking-wider text-[#EA4335] uppercase">
              Oportunidades Vencidas
            </span>
            <div className="rounded-xl bg-[#EA4335]/15 p-2 text-[#EA4335]">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-[#EA4335]">{vencidas.length}</span>
            <span className="rounded bg-[#EA4335] px-2.5 py-0.5 text-xs font-bold text-white">
              Cerradas (30d)
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-600">Plazo de recepción cumplido</p>
        </div>

        <div className="rounded-2xl border-2 border-[#FA903E] bg-white p-5 text-slate-900 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold tracking-wider text-[#FA903E] uppercase">
              Por Vencer (≤3 Días)
            </span>
            <div className="rounded-xl bg-[#FA903E]/15 p-2 text-[#FA903E]">
              <Clock className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-[#FA903E]">{urgentes.length}</span>
            <span className="rounded bg-[#FA903E] px-2.5 py-0.5 text-xs font-bold text-slate-950">
              Cierre Inminente
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-600">Requieren preparación inmediata</p>
        </div>

        <div className="rounded-2xl border-2 border-[#4285F4] bg-white p-5 text-slate-900 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold tracking-wider text-[#4285F4] uppercase">
              Monto Estimado (CLP y UF)
            </span>
            <div className="rounded-xl bg-[#4285F4]/15 p-2 text-[#4285F4]">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900">
              ${montoTotalMillones.toLocaleString("es-CL")}M
            </span>
            <span className="text-xs font-bold text-[#4285F4]">CLP</span>
          </div>
          <p className="mt-1.5 text-xs font-semibold text-slate-600">
            ≈ {clpAUfTexto(montoTotalMillones * 1_000_000)} · {misPostuladas30Dias.length} en cartera
          </p>
        </div>
      </div>

      {/* 3. ÚLTIMOS 30 DÍAS: TODAS LAS QUE HE POSTULADO O SELECCIONADO */}
      <section className="rounded-2xl border-2 border-[#FBBC05] bg-[#0f172a] p-5 shadow-lg sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold tracking-wider text-[#FBBC05] uppercase">
              ÚLTIMOS 30 DÍAS · MIS OPORTUNIDADES POSTULADAS Y SELECCIONADAS
            </p>
            <h2 className="mt-1 text-lg font-extrabold text-white">
              Cartera Seleccionada ({misPostuladas30Dias.length} oportunidades)
            </h2>
          </div>

          <Link
            href="/seguimiento"
            className="rounded-xl bg-[#FBBC05] px-4 py-2 text-xs font-extrabold text-slate-950 transition hover:brightness-105"
          >
            Abrir Tablero Mis Postulaciones →
          </Link>
        </div>

        {misPostuladas30Dias.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-between gap-3 rounded-xl border border-dashed border-slate-700 bg-[#131d35] p-6 text-center sm:flex-row sm:text-left">
            <div>
              <p className="text-sm font-bold text-white">
                Todavía no tienes oportunidades seleccionadas o postuladas en estos 30 días.
              </p>
              <p className="mt-1 text-xs text-slate-300">
                Abre la ficha de una oportunidad destacada o usa el botón «+ Postular» en la tabla inferior para incorporarla aquí.
              </p>
            </div>
            {activas[0] ? (
              <Link
                href={`/ficha/${encodeURIComponent(activas[0].proceso.codigo)}`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#4285F4] px-5 py-2.5 text-xs font-extrabold text-white shadow hover:brightness-110"
              >
                <ExternalLink className="h-4 w-4" />
                <span>Ir a la Ficha ({activas[0].proceso.codigo})</span>
              </Link>
            ) : (
              <Link
                href="/oportunidades"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#4285F4] px-5 py-2.5 text-xs font-extrabold text-white"
              >
                <span>Ir al Buscador Radar →</span>
              </Link>
            )}
          </div>
        ) : (
          <div className="mt-4 grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {misPostuladas30Dias.map(({ proceso: item, cierre }) => {
              const st = tipoBadgeStyle(item.tipo);
              const et = etapaInfo(item.etapaSeguimiento);
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-700 bg-white p-4 text-slate-900 shadow-sm"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className={`rounded px-2 py-0.5 text-[11px] font-bold ${st.pillSoft}`}>
                        {st.label}
                      </span>
                      <span
                        style={{ backgroundColor: et.color }}
                        className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold text-white"
                      >
                        {et.label}
                      </span>
                    </div>
                    <p className="mt-2 font-mono text-xs font-bold text-slate-600">{item.codigo}</p>
                    <Link
                      href={`/ficha/${encodeURIComponent(item.codigo)}`}
                      className="mt-1 block line-clamp-2 text-sm font-extrabold text-slate-900 hover:text-[#4285F4]"
                    >
                      {item.nombre}
                    </Link>
                    <p className="mt-1 truncate text-xs text-slate-600">{item.comprador}</p>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                    <span className="font-extrabold text-slate-900">
                      {formatClp(item.monto, item.moneda)} · {formatFechaCl(item.fechaCierre)} (
                      {cierre.texto})
                    </span>
                    <Link
                      href={`/ficha/${encodeURIComponent(item.codigo)}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#4285F4] px-3 py-1.5 font-bold text-white hover:bg-[#1a73e8]"
                    >
                      <span>Ir a la Ficha</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. OPORTUNIDADES EXTRAÍDAS (VISTA DE TABLA COMPLETA DE 30 DÍAS) */}
      <div
        ref={tablaRef}
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-col justify-between gap-4 bg-slate-900 p-4 text-white sm:flex-row sm:items-center sm:p-5">
          <div className="flex items-center space-x-3">
            <div className="rounded-xl bg-[#4285F4] p-2 text-white">
              <Table className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-extrabold text-white">
                  Oportunidades Extraídas (Últimos 30 Días)
                </h2>
                <span className="rounded-full bg-[#34A853]/20 px-2.5 py-0.5 text-xs font-bold text-[#86efac]">
                  {activas.length} Activas
                </span>
                <span className="rounded-full bg-[#EA4335]/20 px-2.5 py-0.5 text-xs font-bold text-[#fca5a5]">
                  {vencidas.length} Vencidas
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-bold text-slate-200">
                  Mostrando {filteredTableItems.length} de {procesos.length}
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Catálogo multisectorial completo con filtro en vivo por palabras marcadas (✓) y sector del Estado
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportarCsv(filteredTableItems)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#34A853] px-3.5 py-1.5 text-xs font-bold text-white hover:brightness-110"
            >
              <FileText className="h-4 w-4" />
              <span>Exportar CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setIsTableExpanded((v) => !v)}
              className="flex cursor-pointer items-center space-x-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              {isTableExpanded ? (
                <>
                  <ChevronUp className="h-4 w-4" />
                  <span>Contraer</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4" />
                  <span>Expandir</span>
                </>
              )}
            </button>
          </div>
        </div>

        {isTableExpanded ? (
          <div className="p-4 sm:p-5">
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-100 text-[11px] font-bold tracking-wider text-slate-700 uppercase">
                    <th className="px-4 py-3">ID (Código)</th>
                    <th className="px-4 py-3">Oportunidad</th>
                    <th className="px-4 py-3">Organismo / Sector</th>
                    <th className="px-4 py-3">Modalidad</th>
                    <th className="px-4 py-3">Monto / Cierre</th>
                    <th className="px-4 py-3 text-center">Estado / Plazo</th>
                    <th className="px-4 py-3 text-right">ACCIONES</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white text-slate-800">
                  {filteredTableItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center">
                        <p className="text-sm font-bold text-slate-800">
                          No hay coincidencias con este filtro en el índice local.
                        </p>
                        <div className="mt-3 flex justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleIndexarConIaHome()}
                            className="rounded-xl bg-[#A142F4] px-4 py-2 text-xs font-bold text-white"
                          >
                            ✨ Indexar «{q || sectorGobierno}» con IA ahora
                          </button>
                          <Link
                            href="/oportunidades"
                            className="rounded-xl bg-[#4285F4] px-4 py-2 text-xs font-bold text-white"
                          >
                            Ir al Buscador Radar →
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredTableItems.slice(0, 120).map(({ proceso: item, cierre, expired, sector }) => {
                      const st = tipoBadgeStyle(item.tipo);
                      return (
                        <tr
                          key={item.id}
                          className={`transition-colors hover:bg-slate-50 ${
                            expired ? "bg-rose-50/30" : ""
                          }`}
                        >
                          <td className="px-4 py-3 font-mono whitespace-nowrap">
                            <Link
                              href={`/ficha/${encodeURIComponent(item.codigo)}`}
                              className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-900 hover:border-[#4285F4] hover:text-[#4285F4]"
                            >
                              {item.codigo}
                            </Link>
                          </td>
                          <td className="max-w-md px-4 py-3 font-semibold text-slate-900">
                            <Link
                              href={`/ficha/${encodeURIComponent(item.codigo)}`}
                              className="line-clamp-2 hover:text-[#4285F4]"
                            >
                              {item.nombre}
                            </Link>
                          </td>
                          <td className="max-w-[220px] px-4 py-3">
                            <p className="truncate font-semibold text-slate-800">{item.comprador}</p>
                            <span className="text-[10px] font-bold text-[#4285F4]">{sector}</span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-block rounded-md px-2.5 py-1 text-xs font-bold ${st.pillSoft}`}
                            >
                              {st.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <p className="font-bold text-slate-900">
                              {formatClp(item.monto, item.moneda)}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {formatFechaHoraCl(item.fechaCierre)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold ${
                                expired
                                  ? "border-rose-200 bg-rose-100 text-rose-800"
                                  : cierre.urgente
                                    ? "border-amber-300 bg-amber-100 text-amber-900"
                                    : "border-emerald-200 bg-emerald-100 text-emerald-800"
                              }`}
                            >
                              ⏳ {cierre.texto}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  router.push(`/ficha/${encodeURIComponent(item.codigo)}`)
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#FA903E] px-3 py-1.5 text-xs font-bold text-slate-950 hover:brightness-105"
                              >
                                <ExternalLink className="h-3 w-3" />
                                <span>Ficha</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setAiModalProceso(item)}
                                className="cursor-pointer rounded-lg bg-[#4285F4] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#1a73e8]"
                              >
                                TDR IA
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCrearAlertaRapida(item)}
                                title="Crear alerta"
                                className="cursor-pointer rounded-md bg-[#FBBC05] px-2 py-1.5 text-xs font-bold text-slate-950 hover:brightness-105"
                              >
                                <Bell className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handlePostular(item)}
                                className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-white ${
                                  item.enSeguimiento
                                    ? "bg-[#34A853]"
                                    : "bg-[#3C4043] hover:bg-slate-800"
                                }`}
                              >
                                {item.enSeguimiento ? "Seleccionada ✓" : "+ Postular"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </div>

      <AIEvaluatorModal
        proceso={aiModalProceso}
        onClose={() => setAiModalProceso(null)}
        onPostular={(actualizado) => {
          setProcesos((prev) =>
            prev.map((x) => (x.id === actualizado.id ? actualizado : x)),
          );
          push(`${actualizado.codigo} incorporada a Mis Postulaciones`);
        }}
      />
    </div>
  );
}
