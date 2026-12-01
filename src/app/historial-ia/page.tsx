"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FileText, Search, Sparkles } from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import {
  formatClp,
  formatFechaCl,
  tipoBadgeStyle,
  type AnalisisCincoBloques,
} from "@/lib/domain";
import { LoadingBlock, useToast } from "@/components/ui";

type EvaluacionItem = {
  id: number;
  codigo: string;
  nombre: string;
  comprador: string;
  rutComprador: string;
  tipo: string;
  monto: number;
  moneda: string;
  fechaPublicacion: string;
  fechaCierre: string;
  matchScore: number;
  garantiaExcedeLimite: boolean;
  analisis: AnalisisCincoBloques | null;
};

export default function HistorialIaPage() {
  const { push } = useToast();
  const [items, setItems] = useState<EvaluacionItem[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [procesando, setProcesando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const res = await apiFetch<{ data: EvaluacionItem[] }>(
        `/api/evaluaciones?q=${encodeURIComponent(q)}`,
      );
      setItems(res.data);
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [q, push]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function evaluarLote() {
    setProcesando(true);
    try {
      await apiFetch("/api/robots", {
        method: "POST",
        body: JSON.stringify({ accion: "ejecutar_ciclo_horario" }),
      });
      push("Nuevas fichas diagnosticadas con IA e incorporadas al historial");
      await cargar();
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setProcesando(false);
    }
  }

  if (loading) return <LoadingBlock label="Cargando Historial de Evaluaciones IA…" />;

  return (
    <div className="space-y-6 pb-12">
      {/* Cabecera blanca idéntica a la Captura 6 (sin error JSON) */}
      <div className="white-sheet p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-center">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
              <FileText className="h-6 w-6 text-indigo-600" />
              <span>Historial de Evaluaciones</span>
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Registro de todas las licitaciones diagnosticadas con IA ({items.length} evaluadas: Bases Admin, Técnicas, Garantías, Anexos, Plazo Inicio y Cierre).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar por código (ej: 587-32-LE26)..."
                className="h-10 w-full rounded-xl border border-slate-300 bg-white pr-4 pl-10 text-xs font-medium text-slate-900 outline-none focus:border-indigo-600"
              />
            </div>

            <button
              type="button"
              onClick={() => void evaluarLote()}
              disabled={procesando}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white shadow hover:bg-indigo-700 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              <span>{procesando ? "Diagnosticando…" : "Diagnosticar nuevas fichas"}</span>
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          {items.map((item) => {
            const st = tipoBadgeStyle(item.tipo);
            return (
              <Link
                key={item.id}
                href={`/ficha/${encodeURIComponent(item.codigo)}`}
                className={`block rounded-2xl bg-slate-50 p-5 transition hover:bg-white hover:shadow-md ${st.borderCard}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-md px-2.5 py-0.5 text-xs font-bold ${st.pillSoft}`}>
                      {st.label}
                    </span>
                    <span className="rounded bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                      {item.codigo}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                      ✨ Match {item.matchScore}%
                    </span>
                  </div>
                  <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                    {formatClp(item.monto, item.moneda)} · Inicio{" "}
                    {formatFechaCl(item.fechaPublicacion)} → Cierre{" "}
                    {formatFechaCl(item.fechaCierre)}
                  </span>
                </div>

                <h2 className="mt-2 text-base font-bold text-slate-900">{item.nombre}</h2>
                <p className="text-xs font-semibold text-slate-600">{item.comprador}</p>

                {item.analisis ? (
                  <div className="mt-3 grid gap-2 rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-700 md:grid-cols-2">
                    <p>
                      <strong className="text-slate-900">Bases Admin &amp; Anexos:</strong>{" "}
                      {(item.analisis.administrativo.anexosExigidos ?? [
                        "Declaración Jurada",
                        "Oferta Económica",
                      ])
                        .slice(0, 2)
                        .join(" · ")}
                    </p>
                    <p>
                      <strong className="text-slate-900">Garantía:</strong>{" "}
                      {item.analisis.garantia.fielCumplimiento.slice(0, 95)}…
                    </p>
                  </div>
                ) : null}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
