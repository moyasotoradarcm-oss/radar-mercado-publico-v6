"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  ExternalLink,
  Kanban,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import {
  CHECKLIST_BASE,
  ETAPAS_RADAR,
  etapaInfo,
  formatClp,
  formatFechaCl,
  type AnalisisCincoBloques,
} from "@/lib/domain";
import type { ProcesoMp } from "@/db/schema";
import { buildGoogleCalendarLink } from "@/app/calendario/page";
import { AIEvaluatorModal } from "@/components/AIEvaluatorModal";
import { LoadingBlock, useToast } from "@/components/ui";

type CheckItem = { id: string; label: string; done: boolean };

const STAGES_SEGUIMIENTO = [
  {
    id: "interes",
    title: "1. Interés",
    border: "border-2 border-[#eab308]",
    headerBg: "bg-[#eab308] text-slate-950",
  },
  {
    id: "tdr",
    title: "2. TDR (Diagnóstico IA)",
    border: "border-2 border-[#0ea5e9]",
    headerBg: "bg-[#0284c7] text-white",
  },
  {
    id: "preparando",
    title: "3. Preparando",
    // Amarillo mostaza obligatorio
    border: "border-2 border-[#ca8a04]",
    headerBg: "bg-[#ca8a04] text-white",
  },
  {
    id: "enviada",
    title: "4. Enviada",
    border: "border-2 border-[#2563eb]",
    headerBg: "bg-[#2563eb] text-white",
  },
  {
    id: "adjudicada",
    title: "5. Adjudicada 🎉",
    border: "border-2 border-[#16a34a]",
    headerBg: "bg-[#16a34a] text-white",
  },
  {
    id: "desestimada",
    title: "6. Desestimada / No Seleccionada",
    border: "border-2 border-[#dc2626]",
    headerBg: "bg-[#dc2626] text-white",
  },
];

function parseAnalisis(raw: string | null): AnalisisCincoBloques | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AnalisisCincoBloques;
  } catch {
    return null;
  }
}

function SeguimientoInner() {
  const searchParams = useSearchParams();
  const { push } = useToast();

  const [rows, setRows] = useState<ProcesoMp[]>([]);
  const [catalogo, setCatalogo] = useState<ProcesoMp[]>([]);
  const [codigoAgregar, setCodigoAgregar] = useState("");
  const [loading, setLoading] = useState(true);
  const [analizandoCodigo, setAnalizandoCodigo] = useState<string | null>(null);
  const [selectedPost, setSelectedPost] = useState<ProcesoMp | null>(null);
  const [aiModalProceso, setAiModalProceso] = useState<ProcesoMp | null>(null);
  const etapaFiltroUrl = searchParams.get("etapa");

  const cargar = useCallback(async () => {
    try {
      const [resSeg, resAll] = await Promise.all([
        apiFetch<{ data: ProcesoMp[] }>("/api/oportunidades?seguimiento=1"),
        apiFetch<{ data: ProcesoMp[] }>("/api/oportunidades"),
      ]);
      setRows(resSeg.data);
      const disponibles = resAll.data.filter((p) => !p.enSeguimiento);
      setCatalogo(disponibles);
      if (disponibles[0] && !codigoAgregar) {
        setCodigoAgregar(disponibles[0].codigo);
      }
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [codigoAgregar, push]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function activarDiagnosticoTdr(codigo: string, silencioso = false) {
    setAnalizandoCodigo(codigo);
    try {
      const res = await apiFetch<{ data: ProcesoMp }>(
        `/api/procesos/${encodeURIComponent(codigo)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ accion: "analizar" }),
        },
      );
      setRows((prev) => prev.map((p) => (p.codigo === codigo ? res.data : p)));
      if (selectedPost?.codigo === codigo) setSelectedPost(res.data);
      if (!silencioso) {
        push(
          `Diagnóstico TDR IA generado para ${codigo} (Bases Admin, Técnicas, Garantías, Anexos y Plazos)`,
        );
      }
      return res.data;
    } catch (err) {
      if (!silencioso) push(errorMessage(err), "error");
      return null;
    } finally {
      setAnalizandoCodigo(null);
    }
  }

  async function actualizarProceso(codigo: string, patch: Record<string, unknown>, msg?: string) {
    try {
      // Si pasa a TDR y no tiene diagnóstico IA, lo activamos automáticamente
      const bodyPayload =
        patch.etapaSeguimiento === "tdr" ? { ...patch, accion: "analizar" } : patch;

      const res = await apiFetch<{ data: ProcesoMp }>(
        `/api/procesos/${encodeURIComponent(codigo)}`,
        {
          method: "PATCH",
          body: JSON.stringify(bodyPayload),
        },
      );

      setRows((prev) => {
        const exists = prev.some((p) => p.codigo === codigo);
        if (!res.data.enSeguimiento) return prev.filter((p) => p.codigo !== codigo);
        if (exists) return prev.map((p) => (p.codigo === codigo ? res.data : p));
        return [res.data, ...prev];
      });

      if (selectedPost?.codigo === codigo) {
        setSelectedPost(res.data.enSeguimiento ? res.data : null);
      }

      if (patch.etapaSeguimiento === "desestimada") {
        // Generamos alerta explícita de oferta no seleccionada
        await apiFetch("/api/alertas", {
          method: "POST",
          body: JSON.stringify({
            accion: "crear_regla",
            nombre: `⚠️ NO SELECCIONADA: ${codigo}`,
            palabrasClave: codigo,
            montoMinimoClp: 0,
          }),
        }).catch(() => {});
        push(`🚨 Alerta activada: La oferta ${codigo} fue marcada como NO seleccionada / Desestimada`, "error");
      } else if (msg) {
        push(msg);
      }
    } catch (err) {
      push(errorMessage(err), "error");
    }
  }

  async function handleIncorporarRapido() {
    if (!codigoAgregar) return;
    await actualizarProceso(
      codigoAgregar,
      { enSeguimiento: true, etapaSeguimiento: "tdr" },
      `Proceso ${codigoAgregar} incorporado en etapa TDR con diagnóstico IA activo`,
    );
    await cargar();
  }

  if (loading) return <LoadingBlock label="Cargando Seguimiento y Diagnóstico TDR con IA…" />;

  const noSeleccionadas = rows.filter((r) => r.etapaSeguimiento === "desestimada");
  const columnasVisibles = etapaFiltroUrl
    ? STAGES_SEGUIMIENTO.filter((s) => s.id === etapaFiltroUrl)
    : STAGES_SEGUIMIENTO;

  return (
    <div className="space-y-6 pb-12">
      {/* Cabecera de Seguimiento + Selector para incorporar y activar TDR IA */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border-2 border-[#ca8a04] bg-white p-5 text-slate-900 shadow-sm lg:flex-row lg:items-center">
        <div>
          <h1 className="flex items-center space-x-2 text-xl font-extrabold text-slate-900 sm:text-2xl">
            <Kanban className="h-6 w-6 text-[#ca8a04]" />
            <span>Seguimiento de Postulaciones &amp; Diagnóstico TDR con IA</span>
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Al ingresar o pasar a <strong>TDR</strong> se activa el diagnóstico IA (Bases Administrativas, Técnicas, Garantías, Anexos, Plazo Inicio y Cierre). <strong>Preparando</strong> en amarillo mostaza y alerta automática en <strong>Desestimada</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {catalogo.length > 0 ? (
            <div className="flex items-center gap-2">
              <select
                value={codigoAgregar}
                onChange={(e) => setCodigoAgregar(e.target.value)}
                className="max-w-[250px] rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900"
              >
                {catalogo.slice(0, 30).map((c) => (
                  <option key={c.codigo} value={c.codigo}>
                    {c.codigo} — {c.nombre.slice(0, 36)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleIncorporarRapido()}
                className="inline-flex items-center gap-1 rounded-xl bg-[#ca8a04] px-3.5 py-2 text-xs font-bold text-white shadow hover:brightness-110"
              >
                <Plus className="h-4 w-4" />
                <span>Incorporar + Analizar TDR</span>
              </button>
            </div>
          ) : null}

          {etapaFiltroUrl ? (
            <Link
              href="/seguimiento"
              className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white"
            >
              Ver las 6 etapas ({rows.length})
            </Link>
          ) : null}
        </div>
      </div>

      {/* ALERTA SUPERIOR DESTACADA CUANDO EXISTEN OFERTAS DESESTIMADAS / NO SELECCIONADAS */}
      {noSeleccionadas.length > 0 ? (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border-2 border-red-500 bg-red-950/80 p-4 text-white shadow-lg sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-red-400" />
            <div>
              <p className="text-sm font-extrabold text-red-200 uppercase">
                🚨 Alerta de Postulación No Seleccionada ({noSeleccionadas.length})
              </p>
              <p className="mt-0.5 text-xs text-red-100">
                {noSeleccionadas
                  .map((n) => `${n.codigo} (${n.comprador})`)
                  .join(" · ")}{" "}
                — Oferta no adjudicada / desestimada. Revisa acta de evaluación o reabre si hubo rectificación.
              </p>
            </div>
          </div>
          <Link
            href="/alertas"
            className="shrink-0 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500"
          >
            Ver en Centro de Alertas →
          </Link>
        </div>
      ) : null}

      {/* TABLERO KANBAN DE LAS 6 ETAPAS */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {columnasVisibles.map((stage) => {
          const stagePosts = rows.filter((p) => p.etapaSeguimiento === stage.id);

          return (
            <div
              key={stage.id}
              className={`flex flex-col rounded-2xl bg-slate-100/95 p-4 text-slate-900 shadow-md ${stage.border}`}
            >
              <div className="mb-3 flex items-center justify-between">
                <span className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${stage.headerBg}`}>
                  {stage.title}
                </span>
                <span className="rounded-lg border border-slate-300 bg-white px-2.5 py-0.5 font-mono text-xs font-bold text-slate-800">
                  {stagePosts.length}
                </span>
              </div>

              <div className="flex-1 space-y-3">
                {stagePosts.length === 0 ? (
                  <div className="rounded-xl border-2 border-dashed border-slate-300 bg-white/70 p-6 text-center text-xs text-slate-500">
                    Sin ofertas en {stage.title}. Usa «Incorporar + Analizar TDR» arriba o mueve una tarjeta aquí.
                  </div>
                ) : (
                  stagePosts.map((post) => {
                    const analisis = parseAnalisis(post.analisisJson);
                    const checklist: CheckItem[] = (() => {
                      try {
                        return post.checklistJson
                          ? (JSON.parse(post.checklistJson) as CheckItem[])
                          : CHECKLIST_BASE;
                      } catch {
                        return CHECKLIST_BASE;
                      }
                    })();
                    const completedCount = checklist.filter((c) => c.done).length;
                    const esDesestimada = post.etapaSeguimiento === "desestimada";
                    const esPreparando = post.etapaSeguimiento === "preparando";

                    return (
                      <div
                        key={post.id}
                        className={`space-y-3 rounded-xl bg-white p-4 shadow-sm transition hover:shadow-md ${
                          esDesestimada
                            ? "border-2 border-red-600 bg-red-50/40"
                            : esPreparando
                              ? "border-2 border-[#ca8a04]"
                              : "border border-slate-200"
                        }`}
                      >
                        {/* Alerta roja dentro de la propia tarjeta si es Desestimada */}
                        {esDesestimada ? (
                          <div className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-100 px-3 py-2 text-xs font-extrabold text-red-800">
                            <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                            <span>ALERTA: Oferta NO seleccionada en este proceso</span>
                          </div>
                        ) : null}

                        {/* Indicador amarillo mostaza si está en Preparando */}
                        {esPreparando ? (
                          <div className="rounded-lg bg-[#ca8a04]/15 px-3 py-1.5 text-[11px] font-extrabold text-[#854d0e]">
                            ● EN PREPARACIÓN DE OFERTA, ANEXOS Y GARANTÍA
                          </div>
                        ) : null}

                        <div className="flex items-start justify-between gap-2">
                          <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                            {post.codigo}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setAiModalProceso(post)}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-700"
                            >
                              <Sparkles className="h-3 w-3" />
                              <span>Ver TDR IA</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedPost(post)}
                              className="text-xs font-bold text-slate-700 underline hover:text-blue-600"
                            >
                              Editar
                            </button>
                          </div>
                        </div>

                        <Link
                          href={`/ficha/${encodeURIComponent(post.codigo)}`}
                          className="block text-sm leading-snug font-bold text-slate-900 hover:text-blue-600"
                        >
                          {post.nombre}
                        </Link>

                        <p className="truncate text-xs font-semibold text-slate-600">
                          {post.comprador} · {formatClp(post.monto, post.moneda)}
                        </p>

                        {/* DIAGNÓSTICO TDR IA INTEGRADO DIRECTO EN LA TARJETA */}
                        {analisis ? (
                          <div className="space-y-1.5 rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-[11px] text-slate-800">
                            <p className="font-extrabold text-sky-900 uppercase">
                              ✨ Diagnóstico IA de Bases y TDR:
                            </p>
                            <p>
                              <strong>• Bases Admin:</strong>{" "}
                              {analisis.administrativo.puntos[1] ?? analisis.administrativo.puntos[0]}
                            </p>
                            <p>
                              <strong>• Bases Técnicas:</strong>{" "}
                              {analisis.tecnico.puntos[0]?.slice(0, 110)}…
                            </p>
                            <p>
                              <strong>• Garantía:</strong>{" "}
                              {analisis.garantia.fielCumplimiento.slice(0, 95)}…
                            </p>
                            <p>
                              <strong>• Anexos:</strong>{" "}
                              {(analisis.administrativo.anexosExigidos ?? [
                                "Anexo N°1 Identificación",
                                "Anexo N°2 Declaración Jurada",
                                "Oferta Económica",
                              ])
                                .slice(0, 3)
                                .join(" | ")}
                            </p>
                            <p className="font-bold text-slate-900">
                              <strong>• Plazos:</strong> Inicio{" "}
                              {analisis.plazo.fechaInicio ?? formatFechaCl(post.fechaPublicacion)} → Cierre{" "}
                              {analisis.plazo.fechaCierre ?? formatFechaCl(post.fechaCierre)}
                            </p>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={analizandoCodigo === post.codigo}
                            onClick={() => void activarDiagnosticoTdr(post.codigo)}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100"
                          >
                            {analizandoCodigo === post.codigo ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                <span>Analizando Bases y TDR con IA…</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="h-3.5 w-3.5" />
                                <span>Activar Diagnóstico IA de Bases y TDR</span>
                              </>
                            )}
                          </button>
                        )}

                        {/* Cambio rápido de etapa */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                          <select
                            value={post.etapaSeguimiento}
                            onChange={(e) =>
                              void actualizarProceso(
                                post.codigo,
                                { etapaSeguimiento: e.target.value },
                                `Etapa actualizada a ${etapaInfo(e.target.value).label}`,
                              )
                            }
                            className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                              esPreparando
                                ? "border-[#ca8a04] bg-[#ca8a04] text-white"
                                : esDesestimada
                                  ? "border-red-600 bg-red-600 text-white"
                                  : "border-slate-300 bg-slate-50 text-slate-900"
                            }`}
                          >
                            {ETAPAS_RADAR.map((et) => (
                              <option key={et.id} value={et.id} className="bg-white text-slate-900">
                                {et.label}
                              </option>
                            ))}
                          </select>

                          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-600">
                            <span>
                              Checklist {completedCount}/{checklist.length}
                            </span>
                            <a
                              href={buildGoogleCalendarLink(post)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                            >
                              <Calendar className="h-3.5 w-3.5" />
                              <span>Agendar</span>
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal de Edición de Checklist, Folio y Resolución */}
      {selectedPost ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="relative max-h-[90vh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="flex items-center space-x-2">
                  <span className="rounded bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
                    {selectedPost.codigo}
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      selectedPost.etapaSeguimiento === "preparando"
                        ? "bg-[#ca8a04] text-white"
                        : selectedPost.etapaSeguimiento === "desestimada"
                          ? "bg-red-600 text-white"
                          : "bg-blue-100 text-blue-800"
                    }`}
                  >
                    {etapaInfo(selectedPost.etapaSeguimiento).label}
                  </span>
                </div>
                <h3 className="mt-2 text-lg font-bold text-slate-900">{selectedPost.nombre}</h3>
                <p className="text-xs font-semibold text-slate-500">
                  {selectedPost.comprador} · Inicio {formatFechaCl(selectedPost.fechaPublicacion)} · Cierre{" "}
                  {formatFechaCl(selectedPost.fechaCierre)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPost(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <p className="mb-2 text-xs font-bold text-slate-600 uppercase">Cambiar Etapa</p>
              <div className="flex flex-wrap gap-1.5">
                {ETAPAS_RADAR.map((et) => (
                  <button
                    key={et.id}
                    type="button"
                    onClick={() =>
                      void actualizarProceso(
                        selectedPost.codigo,
                        { etapaSeguimiento: et.id },
                        `Movida a ${et.label}`,
                      )
                    }
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                      selectedPost.etapaSeguimiento === et.id
                        ? et.id === "preparando"
                          ? "border-[#ca8a04] bg-[#ca8a04] text-white"
                          : et.id === "desestimada"
                            ? "border-red-600 bg-red-600 text-white"
                            : "border-blue-600 bg-blue-600 text-white"
                        : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {et.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-bold text-slate-600 uppercase">
                Checklist de Bases, Anexos y Garantías
              </p>
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                {(() => {
                  const list: CheckItem[] = (() => {
                    try {
                      return selectedPost.checklistJson
                        ? (JSON.parse(selectedPost.checklistJson) as CheckItem[])
                        : CHECKLIST_BASE;
                    } catch {
                      return CHECKLIST_BASE;
                    }
                  })();
                  return list.map((item) => (
                    <label
                      key={item.id}
                      className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-800"
                    >
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() => {
                          const next = list.map((c) =>
                            c.id === item.id ? { ...c, done: !c.done } : c,
                          );
                          void actualizarProceso(selectedPost.codigo, { checklist: next });
                        }}
                        className="h-4 w-4 accent-emerald-600"
                      />
                      <span className={item.done ? "text-slate-400 line-through" : "font-medium"}>
                        {item.label}
                      </span>
                    </label>
                  ));
                })()}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-bold text-slate-600">Folio Oferta Mercado Público</span>
                <input
                  defaultValue={selectedPost.folioOferta ?? ""}
                  placeholder="Ej. FOLIO-MP-2026-88412"
                  onBlur={(e) =>
                    void actualizarProceso(
                      selectedPost.codigo,
                      { folioOferta: e.target.value },
                      "Folio guardado",
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold text-slate-600">Resolución / Motivo Selección</span>
                <input
                  defaultValue={selectedPost.resolucion ?? ""}
                  placeholder="Ej. Res. Exenta N° 412 / Puntaje económico"
                  onBlur={(e) =>
                    void actualizarProceso(
                      selectedPost.codigo,
                      { resolucion: e.target.value },
                      "Resolución actualizada",
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() =>
                  void actualizarProceso(
                    selectedPost.codigo,
                    { enSeguimiento: false },
                    `${selectedPost.codigo} retirado de Seguimiento`,
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Retirar de Seguimiento</span>
              </button>

              <div className="flex items-center gap-2">
                <Link
                  href={`/ficha/${encodeURIComponent(selectedPost.codigo)}`}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#f97316] px-4 py-2 text-xs font-bold text-white hover:bg-[#ea580c]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Ficha Completa</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setSelectedPost(null)}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <AIEvaluatorModal
        proceso={aiModalProceso}
        onClose={() => setAiModalProceso(null)}
        onPostular={(actualizado) => {
          setRows((prev) => prev.map((p) => (p.id === actualizado.id ? actualizado : p)));
        }}
      />
    </div>
  );
}

export default function SeguimientoPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Cargando Seguimiento…" />}>
      <SeguimientoInner />
    </Suspense>
  );
}
