"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  FileSpreadsheet,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import {
  CODIGO_MP_REGEX,
  diasHastaCierre,
  formatClp,
  formatFechaHoraCl,
  normalizeText,
  scoreSearchProximity,
  tipoBadgeStyle,
} from "@/lib/domain";
import {
  KEYWORD_CLUSTERS,
  calcularMatchGeoSolve,
  matchKeywordClusters,
  type KeywordClusterKey,
} from "@/lib/keywords-geosolve";
import type { ProcesoMp } from "@/db/schema";
import { AIEvaluatorModal } from "@/components/AIEvaluatorModal";
import { LoadingBlock, useToast } from "@/components/ui";

const CLUSTER_KEYS = Object.keys(KEYWORD_CLUSTERS) as KeywordClusterKey[];

function OportunidadesInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { push } = useToast();

  const [allRows, setAllRows] = useState<ProcesoMp[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const [tipo, setTipo] = useState<string>(searchParams.get("tipo") ?? "todos");
  const [selectedStatus, setSelectedStatus] = useState<"ACTIVAS" | "VENCIDAS" | "TODAS">("ACTIVAS");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [selectedClusters, setSelectedClusters] = useState<KeywordClusterKey[]>([]);
  const [aiModalProceso, setAiModalProceso] = useState<ProcesoMp | null>(null);

  const cargarIndice = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setRefreshing(true);
      try {
        const res = await apiFetch<{ data: ProcesoMp[] }>("/api/oportunidades");
        setAllRows(res.data);
      } catch (err) {
        push(errorMessage(err), "error");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [push],
  );

  useEffect(() => {
    void cargarIndice();
  }, [cargarIndice]);

  useEffect(() => {
    const paramQ = searchParams.get("q");
    const paramTipo = searchParams.get("tipo");
    if (paramQ !== null) setQ(paramQ);
    if (paramTipo !== null) setTipo(paramTipo);
  }, [searchParams]);

  const enriquecidas = useMemo(() => {
    return allRows.map((p) => {
      const match = calcularMatchGeoSolve(p);
      const cierre = diasHastaCierre(p.fechaCierre);
      const expired = cierre.dias !== null && cierre.dias < 0;
      return { proceso: p, match, cierre, expired };
    });
  }, [allRows]);

  const activasCount = enriquecidas.filter((x) => !x.expired).length;
  const vencidasCount = enriquecidas.filter((x) => x.expired).length;

  const coincidenciasTexto = useMemo(() => {
    return enriquecidas
      .map((entry) => {
        const { proceso: r, expired } = entry;
        if (!q.trim()) {
          if (selectedStatus === "ACTIVAS" && expired) return null;
          if (selectedStatus === "VENCIDAS" && !expired) return null;
        }
        if (selectedClusters.length > 0) {
          const corpus = `${r.nombre} ${r.descripcion} ${r.rubros ?? ""}`;
          if (matchKeywordClusters(corpus, selectedClusters).matches.length === 0) return null;
        }
        const prox = scoreSearchProximity(
          `${r.codigo} ${r.nombre} ${r.descripcion} ${r.comprador} ${r.rutComprador} ${r.comuna ?? ""} ${r.rubros ?? ""}`,
          q,
        );
        return prox > 0 ? { ...entry, prox } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.prox - a.prox);
  }, [enriquecidas, selectedStatus, selectedClusters, q]);

  const filtradas = useMemo(() => {
    if (tipo === "todos") return coincidenciasTexto;
    return coincidenciasTexto.filter(({ proceso: r }) => r.tipo === tipo);
  }, [coincidenciasTexto, tipo]);

  const sugerenciasCercanas = useMemo(() => {
    const nq = normalizeText(q);
    if (nq.length < 2) return [];
    const pool = new Set<string>();
    for (const r of allRows) {
      for (const part of `${r.rubros ?? ""}, ${r.comprador}, ${r.codigo}`.split(/[,·]/)) {
        const clean = part.trim();
        if (clean.length >= 3 && clean.length <= 38 && scoreSearchProximity(clean, nq) > 0) {
          pool.add(clean);
        }
        if (pool.size >= 8) break;
      }
      if (pool.size >= 8) break;
    }
    return Array.from(pool).slice(0, 7);
  }, [allRows, q]);

  const esCodigoDirecto = CODIGO_MP_REGEX.test(q.trim());

  async function importarAbrirCodigo(codigoRaw: string) {
    const clean = codigoRaw.trim().toUpperCase();
    setRefreshing(true);
    try {
      await apiFetch("/api/oportunidades", {
        method: "POST",
        body: JSON.stringify({ codigo: clean }),
      });
      router.push(`/ficha/${encodeURIComponent(clean)}`);
    } catch (err) {
      push(errorMessage(err), "error");
      setRefreshing(false);
    }
  }

  async function toggleSeguir(p: ProcesoMp) {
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
      setAllRows((prev) => prev.map((item) => (item.id === p.id ? res.data : item)));
      push(
        nuevoEstado
          ? `${p.codigo} añadido a Seguimiento (TDR)`
          : `${p.codigo} retirado de Seguimiento`,
      );
    } catch (err) {
      push(errorMessage(err), "error");
    }
  }

  function descargarCsvExcel() {
    const header = [
      "Codigo",
      "Tipo",
      "Match",
      "Nombre",
      "Comprador",
      "RUT_Comprador",
      "Monto_CLP",
      "Publicacion",
      "Cierre",
      "Estado",
    ];
    const lines = filtradas.map(({ proceso: r, match }) =>
      [
        r.codigo,
        r.tipo,
        `${match.score}%`,
        `"${r.nombre.replace(/"/g, '""')}"`,
        `"${r.comprador.replace(/"/g, '""')}"`,
        r.rutComprador,
        r.monto,
        formatFechaHoraCl(r.fechaPublicacion),
        formatFechaHoraCl(r.fechaCierre),
        r.estado,
      ].join(";"),
    );
    const csv = "\uFEFF" + [header.join(";"), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `oportunidades-mercado-publico-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <LoadingBlock label="Cargando Oportunidades…" />;

  return (
    <div className="space-y-6 pb-12">
      {/* Ventana Oportunidades con borde y título MAGENTA (#d946ef) */}
      <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border-2 border-[#d946ef] bg-slate-900 p-5 text-white shadow-lg md:flex-row md:items-center">
        <div>
          <div className="flex items-center space-x-2">
            <span className="rounded bg-[#d946ef] px-2.5 py-0.5 text-xs font-bold tracking-wider text-white uppercase">
              Mercado Público Chile
            </span>
            <span className="rounded border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-300">
              Todos los Rubros
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl font-black tracking-tight text-[#e879f9] sm:text-3xl">
            Oportunidades
          </h1>
          <p className="mt-0.5 text-xs text-slate-300 sm:text-sm">
            Filtra al instante mientras escribes: Amarillo (Todos), Rojo (Licitaciones), Lila (Convenio Marco), Verde (Compra Ágil) y Anaranjado (Buscar).
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-right text-emerald-400">
            <div className="text-[10px] font-bold tracking-wider uppercase">Activas</div>
            <div className="text-base font-black">{activasCount}</div>
          </div>

          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-right font-bold text-red-400">
            <div className="flex items-center justify-end space-x-1 text-[10px] font-bold tracking-wider uppercase">
              <AlertTriangle className="h-3 w-3 text-red-400" />
              <span>Vencidas</span>
            </div>
            <div className="text-base font-black">{vencidasCount}</div>
          </div>
        </div>
      </div>

      {/* Buscador con borde magenta de la ventana Oportunidades */}
      <div className="space-y-4 rounded-2xl border-2 border-[#d946ef] bg-white p-5 text-slate-900 shadow-sm">
        <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
          <div className="flex w-full max-w-3xl flex-col items-center gap-3 sm:flex-row">
            <div className="relative w-full flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && esCodigoDirecto) {
                    e.preventDefault();
                    void importarAbrirCodigo(q);
                  }
                }}
                placeholder="Escribe para filtrar en tiempo real por rubro, organismo, título o código..."
                className="w-full rounded-xl border-2 border-slate-300 bg-white py-2.5 pr-8 pl-10 text-sm font-medium text-slate-900 outline-none focus:border-[#d946ef]"
              />
              {q ? (
                <button
                  type="button"
                  onClick={() => setQ("")}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  ✕
                </button>
              ) : null}
            </div>

            <button
              type="button"
              onClick={descargarCsvExcel}
              className="flex w-full shrink-0 items-center justify-center space-x-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500 sm:w-auto"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-200" />
              <span>Exportar Excel CSV</span>
            </button>
          </div>

          <div className="flex w-full items-center justify-end space-x-2 md:w-auto">
            <button
              type="button"
              onClick={() => void cargarIndice(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>Actualizar</span>
            </button>

            <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`rounded-lg p-2 transition ${
                  viewMode === "grid" ? "bg-white text-[#d946ef] shadow" : "text-slate-500"
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`rounded-lg p-2 transition ${
                  viewMode === "table" ? "bg-white text-[#d946ef] shadow" : "text-slate-500"
                }`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {sugerenciasCercanas.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-fuchsia-200 bg-fuchsia-50/70 px-3 py-2">
            <span className="text-[11px] font-bold text-[#d946ef]">Cercano a «{q}»:</span>
            {sugerenciasCercanas.map((sug) => (
              <button
                key={sug}
                type="button"
                onClick={() => setQ(sug)}
                className="rounded-full border border-fuchsia-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-800 transition hover:bg-[#d946ef] hover:text-white"
              >
                {sug}
              </button>
            ))}
          </div>
        ) : null}

        {/* Botones con colores Google + Lila y cantidad de búsqueda DEBAJO de cada palabra */}
        <div className="grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3 sm:grid-cols-5">
          <button
            type="button"
            onClick={() => setTipo("todos")}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-[#d99b00] bg-[#FBBC05] px-4 py-2 text-slate-950 transition ${
              tipo === "todos" ? "ring-2 ring-slate-900 ring-offset-1" : "opacity-90"
            }`}
          >
            <span className="text-xs font-extrabold sm:text-sm">Todos</span>
            <span className="mt-0.5 text-[11px] font-bold">
              {coincidenciasTexto.length} en búsqueda
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTipo("licitacion")}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-[#c5221f] bg-[#EA4335] px-4 py-2 text-white transition ${
              tipo === "licitacion" ? "ring-2 ring-slate-900 ring-offset-1" : "opacity-90"
            }`}
          >
            <span className="text-xs font-extrabold sm:text-sm">Licitaciones</span>
            <span className="mt-0.5 text-[11px] font-bold">
              {coincidenciasTexto.filter(({ proceso: r }) => r.tipo === "licitacion").length} en búsqueda
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTipo("convenio_marco")}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-[#1e8e3e] bg-[#34A853] px-4 py-2 text-white transition ${
              tipo === "convenio_marco" ? "ring-2 ring-slate-900 ring-offset-1" : "opacity-90"
            }`}
          >
            <span className="text-xs font-extrabold sm:text-sm">Convenio Marco</span>
            <span className="mt-0.5 text-[11px] font-bold">
              {coincidenciasTexto.filter(({ proceso: r }) => r.tipo === "convenio_marco").length} en búsqueda
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTipo("compra_agil")}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-[#7e22ce] bg-[#A855F7] px-4 py-2 text-white transition ${
              tipo === "compra_agil" ? "ring-2 ring-slate-900 ring-offset-1" : "opacity-90"
            }`}
          >
            <span className="text-xs font-extrabold sm:text-sm">Compra Ágil</span>
            <span className="mt-0.5 text-[11px] font-bold">
              {coincidenciasTexto.filter(({ proceso: r }) => r.tipo === "compra_agil").length} en búsqueda
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (esCodigoDirecto) void importarAbrirCodigo(q);
              else void cargarIndice(true);
            }}
            className="col-span-2 flex flex-col items-center justify-center rounded-xl border-2 border-[#1a73e8] bg-[#4285F4] px-5 py-2 text-white shadow hover:bg-[#1a73e8] sm:col-span-1"
          >
            <span className="text-xs font-extrabold sm:text-sm">🔍 Buscar</span>
            <span className="mt-0.5 text-[11px] font-bold">
              {filtradas.length} visibles
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
          {CLUSTER_KEYS.map((key) => {
            const active = selectedClusters.includes(key);
            return (
              <button
                key={key}
                type="button"
                onClick={() =>
                  setSelectedClusters((prev) =>
                    prev.includes(key) ? prev.filter((c) => c !== key) : [...prev, key],
                  )
                }
                className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                  active
                    ? "border-[#d946ef] bg-[#d946ef] text-white"
                    : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {KEYWORD_CLUSTERS[key].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tarjetas cada una con el contorno del color de su modalidad */}
      {filtradas.length === 0 ? (
        <div className="white-sheet p-12 text-center">
          <p className="text-lg font-bold text-slate-900">Sin coincidencias</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            Limpia los filtros o pega cualquier código de Mercado Público y pulsa el botón anaranjado Buscar.
          </p>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtradas.map(({ proceso: p, match, cierre }) => {
            const st = tipoBadgeStyle(p.tipo);
            return (
              <div
                key={p.id}
                className={`flex flex-col justify-between overflow-hidden rounded-2xl bg-white text-slate-900 shadow-sm transition hover:shadow-lg ${st.borderCard}`}
              >
                <div className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-md px-2.5 py-0.5 text-xs font-bold ${st.pillSoft}`}>
                      {st.label}
                    </span>
                    <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                      {p.codigo}
                    </span>
                    <span className="flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                      <Sparkles className="h-3 w-3" />
                      {match.score}%
                    </span>
                  </div>

                  <Link
                    href={`/ficha/${encodeURIComponent(p.codigo)}`}
                    className="block line-clamp-2 text-sm font-bold text-slate-900 hover:text-[#d946ef]"
                  >
                    {p.nombre}
                  </Link>

                  <p className="truncate text-xs font-medium text-slate-600">
                    {p.comprador} · RUT {p.rutComprador}
                  </p>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <span className="text-sm font-bold text-slate-900">
                      {formatClp(p.monto, p.moneda)}
                    </span>
                    <span className={cierre.urgente ? "font-bold text-rose-600" : "text-slate-600"}>
                      ⏳ {cierre.texto}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-5 py-3">
                  <Link
                    href={`/ficha/${encodeURIComponent(p.codigo)}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#f97316] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#ea580c]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Ficha</span>
                  </Link>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAiModalProceso(p)}
                      className="rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                    >
                      TDR IA
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleSeguir(p)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-bold text-white ${
                        p.enSeguimiento ? "bg-[#16a34a]" : "bg-slate-900 hover:bg-slate-800"
                      }`}
                    >
                      {p.enSeguimiento ? "En Seguimiento ✓" : "+ Seguimiento"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border-2 border-[#d946ef] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs text-slate-800">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-[11px] font-bold tracking-wider text-slate-700 uppercase">
                  <th className="px-4 py-3">Código</th>
                  <th className="px-4 py-3">Oportunidad</th>
                  <th className="px-4 py-3">Organismo</th>
                  <th className="px-4 py-3">Modalidad</th>
                  <th className="px-4 py-3">Monto</th>
                  <th className="px-4 py-3">Cierre</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtradas.map(({ proceso: p }) => {
                  const st = tipoBadgeStyle(p.tipo);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-bold whitespace-nowrap">{p.codigo}</td>
                      <td className="max-w-sm px-4 py-3 font-semibold text-slate-900">
                        <Link
                          href={`/ficha/${encodeURIComponent(p.codigo)}`}
                          className="hover:text-[#d946ef]"
                        >
                          {p.nombre}
                        </Link>
                      </td>
                      <td className="max-w-[200px] truncate px-4 py-3">{p.comprador}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`rounded px-2.5 py-1 text-xs font-bold ${st.pillSoft}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-bold whitespace-nowrap">
                        {formatClp(p.monto, p.moneda)}
                      </td>
                      <td className="px-4 py-3 font-mono whitespace-nowrap">
                        {formatFechaHoraCl(p.fechaCierre)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="flex justify-end gap-1.5">
                          <Link
                            href={`/ficha/${encodeURIComponent(p.codigo)}`}
                            className="rounded-lg bg-[#f97316] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#ea580c]"
                          >
                            Ficha
                          </Link>
                          <button
                            type="button"
                            onClick={() => setAiModalProceso(p)}
                            className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-blue-700"
                          >
                            TDR IA
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleSeguir(p)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-bold text-white ${
                              p.enSeguimiento ? "bg-[#16a34a]" : "bg-slate-900"
                            }`}
                          >
                            {p.enSeguimiento ? "Seguimiento ✓" : "+ Seguimiento"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AIEvaluatorModal
        proceso={aiModalProceso}
        onClose={() => setAiModalProceso(null)}
        onPostular={(actualizado) => {
          setAllRows((prev) =>
            prev.map((x) => (x.id === actualizado.id ? actualizado : x)),
          );
          push(`${actualizado.codigo} enviado a Seguimiento`);
        }}
      />
    </div>
  );
}

export default function OportunidadesPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Cargando Oportunidades…" />}>
      <OportunidadesInner />
    </Suspense>
  );
}
