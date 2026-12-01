"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import {
  buildMercadoPublicoUrl,
  formatClp,
  formatFechaCl,
  matchesSearchQuery,
  tipoBadgeStyle,
} from "@/lib/domain";
import type { OrdenCompraMpRow, ProcesoMp } from "@/db/schema";
import { LoadingBlock, useToast } from "@/components/ui";

const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const DIAS_SEMANA = [
  "LUNES",
  "MARTES",
  "MIÉRCOLES",
  "JUEVES",
  "VIERNES",
  "SÁBADO",
  "DOMINGO",
];

export function buildGoogleCalendarLink(p: ProcesoMp): string {
  const dtClose = new Date(p.fechaCierre);
  const safeClose = Number.isNaN(dtClose.getTime())
    ? new Date(Date.now() + 2 * 86_400_000)
    : dtClose;
  const dtStart = new Date(safeClose.getTime() - 60 * 60 * 1000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const urlFicha = p.urlMercadoPublico || buildMercadoPublicoUrl(p.codigo, p.tipo);
  const title = `🚨 CIERRE LICITACIÓN: ${p.codigo} - ${p.nombre}`;
  const details = `Comprador: ${p.comprador} (RUT ${p.rutComprador})\nMonto: ${formatClp(p.monto, p.moneda)}\nFicha Oficial: ${urlFicha}`;
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${fmt(dtStart)}/${fmt(safeClose)}&details=${encodeURIComponent(details)}&location=${encodeURIComponent(urlFicha)}`;
}

type EventoCal = {
  id: string;
  codigo: string;
  titulo: string;
  organismo: string;
  fecha: Date;
  monto: number;
  esOC: boolean;
  proceso?: ProcesoMp;
};

export default function CalendarioPage() {
  const { push } = useToast();
  const [procesos, setProcesos] = useState<ProcesoMp[]>([]);
  const [ordenes, setOrdenes] = useState<OrdenCompraMpRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [cursorMes, setCursorMes] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [modo, setModo] = useState<"all" | "postulaciones" | "ordenes">("all");
  const [q, setQ] = useState("");
  const [diaSeleccionado, setDiaSeleccionado] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [resProc, resOc] = await Promise.all([
        apiFetch<{ data: ProcesoMp[] }>("/api/oportunidades"),
        apiFetch<{ data: OrdenCompraMpRow[] }>("/api/ordenes-compra"),
      ]);
      setProcesos(resProc.data);
      setOrdenes(resOc.data);
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [push]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const year = cursorMes.getFullYear();
  const month = cursorMes.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstOffset = (new Date(year, month, 1).getDay() + 6) % 7;

  const postulacionesCount = procesos.filter((p) => p.enSeguimiento).length;

  const eventosPorDia = useMemo(() => {
    const map: Record<number, EventoCal[]> = {};

    if (modo === "ordenes") {
      for (const oc of ordenes) {
        if (!matchesSearchQuery(`${oc.codigo} ${oc.nombre} ${oc.organismo}`, q)) continue;
        const d = new Date(oc.fechaEnvio);
        if (d.getFullYear() === year && d.getMonth() === month) {
          const day = d.getDate();
          if (!map[day]) map[day] = [];
          map[day].push({
            id: `oc-${oc.id}`,
            codigo: oc.codigo,
            titulo: oc.nombre,
            organismo: oc.organismo,
            fecha: d,
            monto: oc.montoClp,
            esOC: true,
          });
        }
      }
    } else {
      for (const p of procesos) {
        if (modo === "postulaciones" && !p.enSeguimiento) continue;
        if (!matchesSearchQuery(`${p.codigo} ${p.nombre} ${p.comprador}`, q)) continue;
        const d = new Date(p.fechaCierre);
        if (d.getFullYear() === year && d.getMonth() === month) {
          const day = d.getDate();
          if (!map[day]) map[day] = [];
          map[day].push({
            id: `pr-${p.id}`,
            codigo: p.codigo,
            titulo: p.nombre,
            organismo: p.comprador,
            fecha: d,
            monto: p.monto,
            esOC: false,
            proceso: p,
          });
        }
      }
    }
    return map;
  }, [procesos, ordenes, modo, q, year, month]);

  const listaVisible = useMemo(() => {
    if (diaSeleccionado !== null) return eventosPorDia[diaSeleccionado] ?? [];
    return Object.values(eventosPorDia)
      .flat()
      .sort((a, b) => a.fecha.getTime() - b.fecha.getTime());
  }, [eventosPorDia, diaSeleccionado]);

  if (loading) return <LoadingBlock label="Cargando Calendario & Google Sync…" />;

  return (
    /* CONTENEDOR PRINCIPAL ESTILIZADO EN COLOR DE FONDO PASTEL DURAZNO (#FFE8D6 / #FFF3E8) */
    <div className="space-y-6 rounded-3xl border-2 border-[#FDBA8C] bg-[#FFE8D6] p-5 text-[#2D1810] shadow-2xl sm:p-7">
      {/* Cabecera pastel durazno suave */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#F8B488] bg-[#FFF5EC] p-6 shadow-sm lg:flex-row lg:items-center">
        <div>
          <h1 className="flex items-center gap-2.5 text-xl font-extrabold text-[#3B1D11] sm:text-2xl">
            <CalendarDays className="h-6 w-6 text-[#EA580C]" />
            <span>Calendario &amp; Google Sync — Bloques de 30 Días</span>
          </h1>
          <p className="mt-1 text-xs font-medium text-[#7C442B]">
            Programación de cierres de licitación, cotizaciones y emisión de Órdenes de Compra (OC) sincronizadas con Google Calendar y Apple Mac (.ics).
          </p>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-2xl border border-[#F8B488] bg-[#FFE2CC] p-1.5 text-center text-xs font-bold">
          <button
            type="button"
            onClick={() => setModo("all")}
            className={`rounded-xl px-3 py-2 transition ${
              modo === "all"
                ? "bg-[#EA580C] text-white shadow-xs"
                : "text-[#5C2E1A] hover:bg-[#FFD4B5]"
            }`}
          >
            Todas las Oportunidades ({procesos.length})
          </button>
          <button
            type="button"
            onClick={() => setModo("postulaciones")}
            className={`rounded-xl px-3 py-2 transition ${
              modo === "postulaciones"
                ? "bg-[#EA580C] text-white shadow-xs"
                : "text-[#5C2E1A] hover:bg-[#FFD4B5]"
            }`}
          >
            Mis Postulaciones ({postulacionesCount})
          </button>
          <button
            type="button"
            onClick={() => setModo("ordenes")}
            className={`rounded-xl px-3 py-2 transition ${
              modo === "ordenes"
                ? "bg-[#34A853] text-white shadow-xs"
                : "text-[#5C2E1A] hover:bg-[#FFD4B5]"
            }`}
          >
            Órdenes de Compra ({ordenes.length})
          </button>
        </div>
      </div>

      {/* Grilla mensual en tonos pastel durazno */}
      <section className="rounded-2xl border border-[#F8B488] bg-[#FFF8F2] p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-xl border border-[#F8B488] bg-[#FFE8D6] p-1">
              <button
                type="button"
                onClick={() => {
                  setDiaSeleccionado(null);
                  setCursorMes(new Date(year, month - 1, 1));
                }}
                className="rounded-lg p-2 text-[#5C2E1A] hover:bg-[#FFF5EC]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setDiaSeleccionado(null);
                  const now = new Date();
                  setCursorMes(new Date(now.getFullYear(), now.getMonth(), 1));
                }}
                className="px-3 py-1.5 text-xs font-extrabold text-[#EA580C]"
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => {
                  setDiaSeleccionado(null);
                  setCursorMes(new Date(year, month + 1, 1));
                }}
                className="rounded-lg p-2 text-[#5C2E1A] hover:bg-[#FFF5EC]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <h2 className="text-xl font-extrabold text-[#3B1D11]">
              {MESES[month]} {year}
            </h2>

            <span className="rounded-full border border-[#FDBA8C] bg-[#FFE2CC] px-3 py-1 text-xs font-bold text-[#9A3412]">
              Sincronización Google Calendar
            </span>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9A3412]/60" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filtrar por ID, cliente o nombre..."
              className="h-10 w-full rounded-xl border border-[#F8B488] bg-white pr-4 pl-10 text-xs font-medium text-[#2D1810] outline-none placeholder:text-[#9A3412]/50 focus:border-[#EA580C]"
            />
          </div>
        </div>

        {/* Leyenda con colores Google */}
        <div className="mt-4 flex flex-wrap items-center gap-5 text-xs font-bold text-[#6E3B23]">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#4285F4]" />
            Licitación / Cierre
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#34A853]" />
            Órdenes de Compra (OC)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EA580C]" />
            En Seguimiento Activo
          </span>
        </div>

        <div className="mt-5 grid grid-cols-7 border-b border-[#F8B488] pb-2 text-center text-[11px] font-extrabold tracking-wider text-[#7C442B]">
          {DIAS_SEMANA.map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>

        <div className="mt-2 grid grid-cols-7 gap-2">
          {Array.from({ length: firstOffset }).map((_, i) => (
            <div key={`empty-${i}`} className="h-24 rounded-xl bg-[#FFEFE3]/60" />
          ))}

          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const day = idx + 1;
            const evs = eventosPorDia[day] ?? [];
            const selected = diaSeleccionado === day;
            return (
              <button
                key={day}
                type="button"
                onClick={() => setDiaSeleccionado(selected ? null : day)}
                className={`flex h-24 flex-col justify-between rounded-xl border p-2.5 text-left transition ${
                  selected
                    ? "border-2 border-[#EA580C] bg-[#FFD7BA]"
                    : evs.length > 0
                      ? "border-[#F8B488] bg-white hover:border-[#EA580C] hover:bg-[#FFF3E8]"
                      : "border-[#FBD2B6] bg-[#FFF5EC]/80 hover:bg-[#FFEAD9]"
                }`}
              >
                <span className="text-xs font-extrabold text-[#3B1D11]">{day}</span>
                {evs.length > 0 ? (
                  <div className="space-y-1">
                    {evs.slice(0, 2).map((ev) => (
                      <div
                        key={ev.id}
                        className={`truncate rounded px-1.5 py-0.5 text-[10px] font-bold text-white ${
                          ev.esOC
                            ? "bg-[#34A853]"
                            : ev.proceso?.enSeguimiento
                              ? "bg-[#EA580C]"
                              : "bg-[#4285F4]"
                        }`}
                      >
                        {ev.codigo}
                      </div>
                    ))}
                    {evs.length > 2 ? (
                      <span className="block text-[10px] font-extrabold text-[#C2410C]">
                        +{evs.length - 2} más
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {/* Tarjetas inferiores de eventos sobre pastel durazno */}
      <section className="space-y-3">
        {listaVisible.map((ev) => {
          const p = ev.proceso;
          const st = p ? tipoBadgeStyle(p.tipo) : null;
          return (
            <div
              key={ev.id}
              className="rounded-2xl border border-[#F8B488] bg-[#FFF8F2] p-4 shadow-xs sm:p-5"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {st ? (
                      <span className={`rounded px-2.5 py-0.5 text-xs font-bold ${st.pillSoft}`}>
                        {st.label}
                      </span>
                    ) : (
                      <span className="rounded bg-[#34A853] px-2.5 py-0.5 text-xs font-bold text-white">
                        Orden de Compra
                      </span>
                    )}
                    <span className="font-mono text-xs font-extrabold text-[#3B1D11]">
                      {ev.codigo}
                    </span>
                    <span className="text-xs font-semibold text-[#7C442B]">
                      {formatFechaCl(ev.fecha)}
                    </span>
                  </div>
                  {p ? (
                    <Link
                      href={`/ficha/${encodeURIComponent(p.codigo)}`}
                      className="mt-1.5 block text-sm font-bold text-[#2D1810] hover:text-[#EA580C]"
                    >
                      {ev.titulo}
                    </Link>
                  ) : (
                    <p className="mt-1.5 text-sm font-bold text-[#2D1810]">{ev.titulo}</p>
                  )}
                  <p className="text-xs font-medium text-[#7C442B]">
                    {ev.organismo} · {formatClp(ev.monto)}
                  </p>
                </div>

                {p ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <a
                      href={buildGoogleCalendarLink(p)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-xl bg-[#4285F4] px-3.5 py-2 text-xs font-bold text-white shadow hover:bg-[#1a73e8]"
                    >
                      📅 Google Calendar
                    </a>
                    <a
                      href={`/api/calendar/ics?codigo=${encodeURIComponent(p.codigo)}&titulo=${encodeURIComponent(p.nombre)}&comprador=${encodeURIComponent(p.comprador)}&fechaCierre=${encodeURIComponent(String(p.fechaCierre))}`}
                      download={`MercadoPublico_${p.codigo}.ics`}
                      className="rounded-xl border border-[#F8B488] bg-[#FFE2CC] px-3.5 py-2 text-xs font-bold text-[#5C2E1A] hover:bg-[#FFD2B0]"
                    >
                      ⬇ Mac (.ics)
                    </a>
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
