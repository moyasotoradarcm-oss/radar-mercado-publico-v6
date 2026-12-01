"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import { formatClp, formatFechaCl, type AnalisisCincoBloques } from "@/lib/domain";
import { calcularMatchGeoSolve } from "@/lib/keywords-geosolve";
import type { ProcesoMp } from "@/db/schema";
import { buildGoogleCalendarLink } from "@/app/calendario/page";

export function AIEvaluatorModal({
  proceso,
  onClose,
  onPostular,
}: {
  proceso: ProcesoMp | null;
  onClose: () => void;
  onPostular?: (actualizado: ProcesoMp) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [analisis, setAnalisis] = useState<AnalisisCincoBloques | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!proceso) return;
    setError(null);
    if (proceso.analisisJson) {
      try {
        setAnalisis(JSON.parse(proceso.analisisJson) as AnalisisCincoBloques);
        setLoading(false);
        return;
      } catch {
        // continúa a analizar
      }
    }

    let mounted = true;
    setLoading(true);
    apiFetch<{ data: ProcesoMp }>(`/api/procesos/${encodeURIComponent(proceso.codigo)}`, {
      method: "PATCH",
      body: JSON.stringify({ accion: "analizar" }),
    })
      .then((res) => {
        if (!mounted) return;
        if (res.data.analisisJson) {
          setAnalisis(JSON.parse(res.data.analisisJson) as AnalisisCincoBloques);
        }
      })
      .catch((err) => {
        if (mounted) setError(errorMessage(err));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [proceso]);

  if (!proceso) return null;

  const match = calcularMatchGeoSolve(proceso);

  async function handleAddPostulacion() {
    if (!proceso) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ data: ProcesoMp }>(
        `/api/procesos/${encodeURIComponent(proceso.codigo)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ enSeguimiento: true, etapaSeguimiento: "preparando" }),
        },
      );
      onPostular?.(res.data);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-xs">
      <div className="relative max-h-[90vh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl">
        {/* Header estilo Google AI Studio */}
        <div className="flex items-start justify-between border-b border-slate-200 pb-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
                {proceso.codigo}
              </span>
              <span className="flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-800">
                <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                <span>Análisis Términos de Referencia TDR con Gemini AI</span>
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                Match GeoSolve {match.score}%
              </span>
            </div>
            <h3 className="text-base font-bold text-slate-900 sm:text-lg">{proceso.nombre}</h3>
            <p className="text-xs font-semibold text-slate-500">
              {proceso.comprador} · RUT {proceso.rutComprador} · {formatClp(proceso.monto, proceso.moneda)} · Cierre{" "}
              {formatFechaCl(proceso.fechaCierre)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-600">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            <p className="mt-3 text-sm font-semibold">
              Auditando TDR y 5 bloques contra perfil GeoSolve SpA…
            </p>
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
            {error}
          </div>
        ) : analisis ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
              <p className="text-xs font-bold tracking-wider text-indigo-800 uppercase">
                Resumen Ejecutivo GeoSolve SpA
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-800 sm:text-sm">
                {analisis.resumenEjecutivo}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>{analisis.administrativo.titulo}</span>
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {analisis.administrativo.puntos.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
                {analisis.administrativo.anexosExigidos?.length ? (
                  <div className="mt-2.5 border-t border-slate-200 pt-2">
                    <p className="text-[11px] font-bold text-indigo-800 uppercase">
                      Anexos Obligatorios Detectados:
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-slate-700">
                      {analisis.administrativo.anexosExigidos.map((ax, idx) => (
                        <li key={idx}>{ax}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <UserCheck className="h-4 w-4 text-blue-600" />
                  <span>{analisis.tecnico.titulo}</span>
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {analisis.tecnico.puntos.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-xs font-bold text-slate-900">{analisis.comercial.titulo}</p>
                <p className="mt-1.5 text-xs text-slate-700">
                  <strong>Presupuesto:</strong> {analisis.comercial.presupuestoTexto}
                </p>
                <p className="mt-1 text-xs text-slate-700">
                  <strong>Pago:</strong> {analisis.comercial.modalidadPago}
                </p>
              </div>

              <div
                className={`rounded-xl border p-3.5 ${
                  match.garantiaExcedeLimite
                    ? "border-rose-300 bg-rose-50"
                    : "border-slate-200 bg-slate-50"
                }`}
              >
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <AlertTriangle
                    className={`h-4 w-4 ${
                      match.garantiaExcedeLimite ? "text-rose-600" : "text-amber-600"
                    }`}
                  />
                  <span>{analisis.garantia.titulo}</span>
                </p>
                <p className="mt-1.5 text-xs text-slate-700">{analisis.garantia.fielCumplimiento}</p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-xs font-bold text-slate-900">{analisis.plazo.titulo}</p>
              <div className="mt-1.5 flex flex-wrap gap-3 text-xs font-semibold text-slate-800">
                <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-900">
                  Inicio / Publicación:{" "}
                  {analisis.plazo.fechaInicio ?? formatFechaCl(proceso.fechaPublicacion)}
                </span>
                <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-900">
                  Cierre Ofertas:{" "}
                  {analisis.plazo.fechaCierre ?? formatFechaCl(proceso.fechaCierre)}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-700">{analisis.plazo.duracionContrato}</p>
            </div>
          </div>
        ) : null}

        {/* Footer de acciones idéntico a AIEvaluatorModal de Google AI Studio */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={buildGoogleCalendarLink(proceso)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <CalendarDays className="h-3.5 w-3.5 text-blue-600" />
              <span>Agendar Google Calendar</span>
            </a>
            <Link
              href={`/ficha/${encodeURIComponent(proceso.codigo)}`}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-orange-500"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Ficha + Bases Markdown (.md)</span>
            </Link>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleAddPostulacion()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow hover:bg-blue-700 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            <span>{submitting ? "Guardando…" : "Añadir a Mis Postulaciones"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
