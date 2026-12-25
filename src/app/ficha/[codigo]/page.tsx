"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ExternalLink, FileText } from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import {
  ETAPAS_RADAR,
  buildMercadoPublicoUrl,
  diasHastaCierre,
  formatClp,
  formatFechaCl,
  montoMultiMoneda,
  tipoBadgeStyle,
  type AnalisisCincoBloques,
} from "@/lib/domain";
import type { ProcesoMp } from "@/db/schema";
import type { ResultadoCruceEmpresa } from "@/lib/mercado-publico";
import { buildGoogleCalendarLink } from "@/app/calendario/page";
import { LoadingBlock, useToast } from "@/components/ui";

type DocOriginalMp = {
  id: string;
  titulo: string;
  tipo: string;
  formato: string;
  url: string;
};

export default function FichaProcesoPage() {
  const params = useParams<{ codigo: string }>();
  const codigo = decodeURIComponent(params.codigo ?? "");
  const { push } = useToast();

  const [proceso, setProceso] = useState<ProcesoMp | null>(null);
  const [cruce, setCruce] = useState<ResultadoCruceEmpresa | null>(null);
  const [documentosOriginales, setDocumentosOriginales] = useState<DocOriginalMp[]>([]);
  const [loading, setLoading] = useState(true);
  const [analizando, setAnalizando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const res = await apiFetch<{
        data: ProcesoMp;
        cruce: ResultadoCruceEmpresa;
        documentosOriginales?: DocOriginalMp[];
      }>(`/api/procesos/${encodeURIComponent(codigo)}`);
      setProceso(res.data);
      setCruce(res.cruce);
      setDocumentosOriginales(res.documentosOriginales ?? []);
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [codigo, push]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  if (loading || !proceso) {
    return <LoadingBlock label={`Abriendo ficha oficial ${codigo}…`} />;
  }

  const badge = tipoBadgeStyle(proceso.tipo);
  const cierre = diasHastaCierre(proceso.fechaCierre);
  const multimoneda = montoMultiMoneda(proceso.monto, proceso.moneda);
  const urlOficialMp =
    proceso.urlMercadoPublico ?? buildMercadoPublicoUrl(proceso.codigo, proceso.tipo);

  const analisis: AnalisisCincoBloques | null = (() => {
    if (!proceso.analisisJson) return null;
    try {
      return JSON.parse(proceso.analisisJson) as AnalisisCincoBloques;
    } catch {
      return null;
    }
  })();

  async function handleAgregarEmbudo(etapa?: string) {
    if (!proceso) return;
    try {
      const payload = etapa
        ? { enSeguimiento: true, etapaSeguimiento: etapa }
        : { enSeguimiento: !proceso.enSeguimiento };
      const res = await apiFetch<{ data: ProcesoMp; cruce: ResultadoCruceEmpresa }>(
        `/api/procesos/${encodeURIComponent(proceso.codigo)}`,
        { method: "PATCH", body: JSON.stringify(payload) },
      );
      setProceso(res.data);
      setCruce(res.cruce);
      push(
        res.data.enSeguimiento
          ? `Proceso en embudo (${res.data.etapaSeguimiento.toUpperCase()})`
          : "Retirado del embudo",
      );
    } catch (err) {
      push(errorMessage(err), "error");
    }
  }

  async function handleAnalizarFicha() {
    if (!proceso) return;
    setAnalizando(true);
    try {
      const res = await apiFetch<{ data: ProcesoMp; cruce: ResultadoCruceEmpresa }>(
        `/api/procesos/${encodeURIComponent(proceso.codigo)}`,
        { method: "PATCH", body: JSON.stringify({ accion: "analizar" }) },
      );
      setProceso(res.data);
      setCruce(res.cruce);
      push("Análisis en 5 bloques generado correctamente");
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setAnalizando(false);
    }
  }

  return (
    <div className="space-y-4 pb-12">
      {/* Encabezado de Ficha */}
      <div>
        <p className="text-sm font-bold text-[#FBBC05]">{proceso.codigo}</p>
        <h1 className="mt-1 text-2xl leading-snug font-bold text-white sm:text-3xl">
          {proceso.nombre}
        </h1>
        <p className="mt-1 text-sm text-slate-200">{proceso.comprador}</p>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleAgregarEmbudo()}
            className={`rounded-full px-6 py-2.5 text-sm font-bold shadow transition ${
              proceso.enSeguimiento
                ? "bg-[#34A853] text-white hover:brightness-110"
                : "bg-white text-slate-950 hover:bg-slate-100"
            }`}
          >
            {proceso.enSeguimiento ? "✓ En el embudo (quitar)" : "Agregar al embudo"}
          </button>

          <a
            href={buildGoogleCalendarLink(proceso)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-[#4285F4] bg-[#4285F4]/20 px-4 py-2 text-xs font-bold text-sky-200 hover:bg-[#4285F4]/35"
          >
            📅 Google Calendar
          </a>

          <a
            href={`/api/calendar/ics?codigo=${encodeURIComponent(proceso.codigo)}&titulo=${encodeURIComponent(proceso.nombre)}&comprador=${encodeURIComponent(proceso.comprador)}&fechaCierre=${encodeURIComponent(String(proceso.fechaCierre))}&url=${encodeURIComponent(urlOficialMp)}`}
            download={`MercadoPublico_${proceso.codigo}.ics`}
            className="rounded-full border border-[#33446b] bg-[#172036] px-4 py-2 text-xs font-bold text-slate-200 hover:border-slate-400"
          >
            ⬇ Calendario Mac (.ics)
          </a>

          {proceso.enSeguimiento ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {ETAPAS_RADAR.map((et) => (
                <button
                  key={et.id}
                  type="button"
                  onClick={() => void handleAgregarEmbudo(et.id)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                    proceso.etapaSeguimiento === et.id
                      ? "border-white bg-white text-slate-950"
                      : "border-[#33446b] bg-[#19223a] text-slate-200 hover:border-slate-400"
                  }`}
                >
                  {et.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {/* Barra 1: Tipo · Monto · Inicio · Cierre · Estado · Ítems */}
      <div className="radar-box flex flex-wrap items-center gap-x-6 gap-y-2 rounded-full px-5 py-3.5 text-sm">
        <span className={`rounded-full px-3.5 py-1 text-xs font-bold ${badge.pillSoft}`}>
          {badge.label}
        </span>
        <span className="whitespace-nowrap">
          <strong className="text-slate-300">Monto</strong>{" "}
          <span className="font-bold text-white">{multimoneda.original}</span>
          {(multimoneda.uf && multimoneda.uf !== multimoneda.original) ||
          (multimoneda.clp && multimoneda.clp !== multimoneda.original) ||
          (multimoneda.usd && multimoneda.usd !== multimoneda.original) ? (
            <span className="ml-2 text-xs text-slate-400">
              (
              {[
                multimoneda.uf !== multimoneda.original ? multimoneda.uf : null,
                multimoneda.clp !== multimoneda.original ? multimoneda.clp : null,
                multimoneda.usd !== multimoneda.original ? multimoneda.usd : null,
              ]
                .filter(Boolean)
                .join(" · ")}
              )
            </span>
            ) : null}
        </span>
        <span className="whitespace-nowrap">
          <strong className="text-slate-300">Publicación</strong>{" "}
          <span className="text-white">{formatFechaCl(proceso.fechaPublicacion)}</span>
        </span>
        <span className="whitespace-nowrap">
          <strong className="text-slate-300">Cierre</strong>{" "}
          <span className="text-white">{formatFechaCl(proceso.fechaCierre)}</span>{" "}
          <span className="font-bold text-[#FBBC05]">{cierre.texto}</span>
        </span>
        <span className="whitespace-nowrap">
          <strong className="text-slate-300">Estado</strong>{" "}
          <span className="text-white">{proceso.estado}</span>
        </span>
        <span className="whitespace-nowrap">
          <strong className="text-slate-300">Ítems</strong>{" "}
          <span className="text-white">{proceso.items}</span>
        </span>
      </div>

      {/* Barra 2: Comprador Oficial */}
      <div className="radar-box flex items-center justify-between gap-4 rounded-full px-5 py-3.5 text-sm">
        <p className="min-w-0 truncate text-slate-100">
          <strong>Comprador:</strong> {proceso.comprador} · RUT {proceso.rutComprador} ·{" "}
          {proceso.comuna ?? "Santiago"}
        </p>
        <a
          href={urlOficialMp}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 font-bold whitespace-nowrap text-[#7dd3fc] hover:underline"
        >
          Abrir en Mercado Público →
        </a>
      </div>

      {/* ANÁLISIS DE FICHA (5 bloques intactos y completos) */}
      <section className="radar-box p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-[0.16em] text-[#fb7185] uppercase">
              ANÁLISIS DE FICHA
            </p>
            <h2 className="mt-1.5 text-lg font-bold text-white sm:text-xl">
              Administrativo · Técnico · Comercial · Garantía · Plazo
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-200 sm:text-sm">
              Lee la ficha pública de Mercado Público y arma el diagnóstico completo de bases administrativas, técnicas, presupuesto, garantías, anexos obligatorios y plazos de inicio y cierre.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleAnalizarFicha()}
            disabled={analizando}
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-[#4285F4] px-5 text-sm font-bold whitespace-nowrap text-white shadow transition hover:bg-[#1a73e8] disabled:opacity-60"
          >
            <span>✨</span>
            <span>{analizando ? "Analizando…" : analisis ? "Re-analizar ficha" : "Analizar ficha"}</span>
          </button>
        </div>

        {analisis ? (
          <div className="mt-5 space-y-4 border-t border-[#2d3c60] pt-5">
            <div className="rounded-xl border border-sky-400/40 bg-[#121a2f] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-sky-300 uppercase">Resumen Ejecutivo</span>
                <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[11px] font-bold text-sky-200">
                  Motor: {analisis.fuente === "gemini" ? "Gemini AI + Ficha Oficial" : "Estructurado Oficial"}
                </span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-white">{analisis.resumenEjecutivo}</p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="flex h-full flex-col justify-between rounded-xl border border-[#33446b] bg-[#121a2f] p-4">
                <div>
                  <h3 className="text-sm font-bold text-[#FBBC05]">{analisis.administrativo.titulo}</h3>
                  <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-100">
                    {analisis.administrativo.puntos.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                  {analisis.administrativo.anexosExigidos?.length ? (
                    <div className="mt-3 border-t border-[#263557] pt-2">
                      <p className="text-[11px] font-bold text-amber-200 uppercase">
                        Anexos exigidos:
                      </p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-slate-200">
                        {analisis.administrativo.anexosExigidos.map((ax, idx) => (
                          <li key={idx}>{ax}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
                <p className="mt-3 text-xs font-semibold text-amber-300">
                  Riesgo formal: {analisis.administrativo.riesgo}
                </p>
              </div>

              <div className="flex h-full flex-col justify-between rounded-xl border border-[#33446b] bg-[#121a2f] p-4">
                <div>
                  <h3 className="text-sm font-bold text-[#34d399]">{analisis.tecnico.titulo}</h3>
                  <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-100">
                    {analisis.tecnico.puntos.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </div>
                <p className="mt-3 text-[11px] font-bold text-teal-300">
                  Perfiles clave: {analisis.tecnico.perfilesRequeridos.join(" · ")}
                </p>
              </div>

              <div className="flex h-full flex-col justify-between rounded-xl border border-[#33446b] bg-[#121a2f] p-4">
                <div>
                  <h3 className="text-sm font-bold text-[#60a5fa]">{analisis.comercial.titulo}</h3>
                  <p className="mt-2 text-xs text-white">
                    <strong>Presupuesto:</strong> {analisis.comercial.presupuestoTexto}
                  </p>
                  <p className="mt-1 text-xs text-slate-200">
                    <strong>Pago:</strong> {analisis.comercial.modalidadPago}
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-100">
                    {analisis.comercial.criteriosEvaluacion.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex h-full flex-col justify-between rounded-xl border border-[#33446b] bg-[#121a2f] p-4">
                <div>
                  <h3 className="text-sm font-bold text-[#d8b4fe]">{analisis.garantia.titulo}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-100">
                    <strong>Seriedad de la oferta:</strong> {analisis.garantia.seriedadOferta}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-100">
                    <strong>Fiel cumplimiento:</strong> {analisis.garantia.fielCumplimiento}
                  </p>
                </div>
                <p className="mt-3 text-[11px] text-purple-200">
                  <strong>Glosa sugerida:</strong> {analisis.garantia.glosa}
                </p>
              </div>

              <div className="rounded-xl border border-[#33446b] bg-[#121a2f] p-4 md:col-span-2">
                <h3 className="text-sm font-bold text-[#4ade80]">{analisis.plazo.titulo}</h3>
                <p className="mt-1.5 text-xs text-white">
                  <strong>Inicio:</strong>{" "}
                  {analisis.plazo.fechaInicio ?? formatFechaCl(proceso.fechaPublicacion)} ·{" "}
                  <strong>Cierre:</strong>{" "}
                  {analisis.plazo.fechaCierre ?? formatFechaCl(proceso.fechaCierre)} ·{" "}
                  <strong>Duración:</strong> {analisis.plazo.duracionContrato}
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {analisis.plazo.hitosEntrega.map((hito, idx) => (
                    <div key={idx} className="rounded-lg bg-[#19223a] p-3 text-xs text-slate-100">
                      <span className="font-bold text-emerald-300">Hito {idx + 1}:</span> {hito}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {/* DOCUMENTOS ORIGINALES DE LA FICHA EN MERCADO PÚBLICO (Sin convertir PDF a Markdown aquí) */}
      <section className="radar-box p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-bold tracking-[0.16em] text-[#60a5fa] uppercase">
              EXPEDIENTE OFICIAL CHILECOMPRA
            </p>
            <h2 className="mt-1 text-lg font-bold text-white">
              Documentos de la Ficha Original en Mercado Público
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Acceso directo a los documentos originales, bases y anexos publicados en el portal oficial para el proceso {proceso.codigo}.
            </p>
          </div>

          <a
            href={urlOficialMp}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 w-fit shrink-0 items-center gap-2 rounded-full bg-[#4285F4] px-5 text-xs font-bold text-white shadow hover:bg-[#1a73e8]"
          >
            <ExternalLink className="h-4 w-4" />
            <span>Ver Ficha y Anexos en Mercado Público</span>
          </a>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {documentosOriginales.map((doc) => (
            <a
              key={doc.id}
              href={doc.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col justify-between rounded-xl border border-[#33446b] bg-[#121a2f] p-4 transition hover:border-[#4285F4] hover:bg-[#182340]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-[#4285F4]/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                    <FileText className="h-3 w-3" />
                    {doc.formato}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                </div>
                <p className="mt-2.5 text-xs font-bold leading-snug text-white">{doc.titulo}</p>
                <p className="mt-1 text-[11px] text-slate-400">{doc.tipo}</p>
              </div>
              <span className="mt-3 text-xs font-bold text-sky-300">
                Abrir documento original ↗
              </span>
            </a>
          ))}
        </div>
      </section>

      {/* CRUCE CON ANTECEDENTES DEL PROVEEDOR */}
      {cruce ? (
        <section className="radar-box border-2 border-[#2dd4bf]/60 p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-bold tracking-[0.16em] text-[#5eead4] uppercase">
                CRUCE CON BASES TÉCNICAS
              </p>
              <h2 className="mt-1 text-lg font-bold text-white">
                Compatibilidad con Antecedentes del Proveedor: {cruce.puntaje}% ({cruce.nivel})
              </h2>
              <p className="mt-1 text-xs text-slate-200">{cruce.recomendacionPostulacion}</p>
            </div>
            <Link
              href={`/mi-empresa?codigo=${encodeURIComponent(proceso.codigo)}`}
              className="inline-flex h-10 w-fit shrink-0 items-center rounded-full bg-[#2dd4bf] px-4 text-xs font-extrabold whitespace-nowrap text-slate-950 hover:brightness-110"
            >
              Ir a Registro del Proveedor · PDF a Markdown →
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="h-full rounded-xl border border-emerald-500/30 bg-[#121a2f] p-4">
              <p className="text-xs font-bold text-emerald-300 uppercase">
                Fortalezas y documentos acreditados ({cruce.documentosCoincidentes.length})
              </p>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-100">
                {cruce.fortalezas.map((f, idx) => (
                  <li key={idx}>{f}</li>
                ))}
                {cruce.documentosCoincidentes.map((d) => (
                  <li key={d.id}>
                    <strong>{d.nombre}</strong> — {d.motivo}
                  </li>
                ))}
              </ul>
            </div>

            <div className="h-full rounded-xl border border-amber-400/30 bg-[#121a2f] p-4">
              <p className="text-xs font-bold text-amber-300 uppercase">
                Requisitos pendientes de respaldar
              </p>
              {cruce.brechas.length > 0 ? (
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-100">
                  {cruce.brechas.map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-emerald-200">
                  Todos los respaldos documentales están cubiertos.
                </p>
              )}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
