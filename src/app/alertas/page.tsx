"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiFetch, errorMessage } from "@/lib/client";
import { formatClp, formatFechaCl } from "@/lib/domain";
import type { AlertaNotificacionRow, AlertaReglaRow } from "@/db/schema";
import { LoadingBlock, useToast } from "@/components/ui";

type AlertasPayload = {
  reglas: AlertaReglaRow[];
  notificaciones: AlertaNotificacionRow[];
  sinLeer: number;
};

export default function AlertasPage() {
  const { push } = useToast();
  const [data, setData] = useState<AlertasPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [evaluando, setEvaluando] = useState(false);

  const [nombre, setNombre] = useState("");
  const [palabrasClave, setPalabrasClave] = useState("");
  const [montoMinimoClp, setMontoMinimoClp] = useState("10000000");

  const cargar = useCallback(async () => {
    try {
      const res = await apiFetch<{ data: AlertasPayload }>("/api/alertas");
      setData(res.data);
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [push]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function crearRegla(e: React.FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return;
    try {
      await apiFetch("/api/alertas", {
        method: "POST",
        body: JSON.stringify({
          accion: "crear_regla",
          nombre,
          palabrasClave,
          montoMinimoClp: Number(montoMinimoClp) || 0,
        }),
      });
      setNombre("");
      setPalabrasClave("");
      push("Alerta creada y evaluada contra el índice actual");
      await cargar();
    } catch (err) {
      push(errorMessage(err), "error");
    }
  }

  async function evaluarAhora() {
    setEvaluando(true);
    try {
      await apiFetch("/api/alertas", {
        method: "POST",
        body: JSON.stringify({ accion: "evaluar_ahora" }),
      });
      push("Procesamiento horario aplicado sobre todas las reglas activas");
      await cargar();
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setEvaluando(false);
    }
  }

  async function toggleRegla(id: number) {
    await apiFetch("/api/alertas", {
      method: "POST",
      body: JSON.stringify({ accion: "toggle_regla", id }),
    });
    await cargar();
  }

  async function marcarLeidas() {
    await apiFetch("/api/alertas", {
      method: "POST",
      body: JSON.stringify({ accion: "marcar_todas_leidas" }),
    });
    push("Notificaciones marcadas como leídas");
    await cargar();
  }

  if (loading || !data) return <LoadingBlock label="Cargando alertas y notificaciones…" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold tracking-[0.18em] text-[#facc15] uppercase">
            MONITOREO AUTOMÁTICO CADA 1 HORA
          </p>
          <h1 className="mt-1.5 text-3xl font-bold text-white">
            Alertas Personalizadas & Notificaciones
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            El motor Cron horario evalúa estas reglas cada 60 minutos y detecta cierres en ≤ 72 horas.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void evaluarAhora()}
            disabled={evaluando}
            className="rounded-full bg-[#3b82f6] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#2563eb] disabled:opacity-60"
          >
            {evaluando ? "Procesando…" : "⚡ Ejecutar barrido ahora"}
          </button>
          {data.sinLeer > 0 ? (
            <button
              type="button"
              onClick={() => void marcarLeidas()}
              className="rounded-full border border-emerald-400/50 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200"
            >
              ✓ Marcar {data.sinLeer} leídas
            </button>
          ) : null}
        </div>
      </div>

      {/* Crear nueva regla */}
      <form onSubmit={(e) => void crearRegla(e)} className="radar-box space-y-4 p-5 sm:p-6">
        <h2 className="text-base font-bold text-white">Nueva Regla de Alerta Automática</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Nombre de alerta (ej. Visores GIS Municipales)"
            className="rounded-xl border border-[#33446b] bg-[#121a2f] px-3.5 py-2.5 text-xs text-white"
          />
          <input
            value={palabrasClave}
            onChange={(e) => setPalabrasClave(e.target.value)}
            placeholder="Palabras clave separadas por coma (ej. gis, google maps, cloud)"
            className="rounded-xl border border-[#33446b] bg-[#121a2f] px-3.5 py-2.5 text-xs text-white"
          />
          <div className="flex gap-2">
            <input
              type="number"
              value={montoMinimoClp}
              onChange={(e) => setMontoMinimoClp(e.target.value)}
              placeholder="Monto mín. CLP"
              className="w-full rounded-xl border border-[#33446b] bg-[#121a2f] px-3 py-2.5 text-xs text-white"
            />
            <button
              type="submit"
              className="shrink-0 rounded-xl bg-[#eab308] px-4 py-2.5 text-xs font-bold text-slate-950"
            >
              + Crear
            </button>
          </div>
        </div>
      </form>

      {/* Reglas activas */}
      <div className="grid gap-4 md:grid-cols-3">
        {data.reglas.map((r) => (
          <div key={r.id} className="radar-box flex flex-col justify-between p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                  {r.coincidencias} coincidencias
                </span>
                <button
                  type="button"
                  onClick={() => void toggleRegla(r.id)}
                  className={`rounded-full px-3 py-0.5 text-[11px] font-bold ${
                    r.activa ? "bg-[#22c55e] text-slate-950" : "bg-slate-700 text-slate-300"
                  }`}
                >
                  {r.activa ? "Activa" : "Pausada"}
                </button>
              </div>
              <h3 className="mt-2.5 text-sm font-bold text-white">{r.nombre}</h3>
              <p className="mt-1 text-xs text-sky-300">Claves: {r.palabrasClave}</p>
            </div>
            <p className="mt-3 border-t border-[#2b395c] pt-2 text-[11px] text-slate-400">
              Mínimo: {formatClp(r.montoMinimoClp)} · Evaluada {formatFechaCl(r.ultimaEvaluacion)}
            </p>
          </div>
        ))}
      </div>

      {/* Notificaciones detectadas */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold tracking-wider text-slate-200 uppercase">
          Notificaciones Generadas por el Procesador Horario ({data.notificaciones.length})
        </h2>
        <div className="space-y-2.5">
          {data.notificaciones.map((n) => (
            <Link
              key={n.id}
              href={`/ficha/${encodeURIComponent(n.codigoProceso)}`}
              className={`white-sheet block p-4 transition hover:shadow-lg ${
                !n.leida ? "border-l-4 border-[#2563eb]" : "opacity-85"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-900">
                  {n.reglaNombre}
                </span>
                <span className="text-xs text-slate-500">{formatFechaCl(n.createdAt)}</span>
              </div>
              <p className="mt-1.5 text-sm font-bold text-slate-900">{n.titulo}</p>
              <p className="mt-0.5 text-xs text-slate-600">{n.detalle}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
