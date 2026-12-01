"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, FileSpreadsheet, RotateCcw, Search } from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import { formatClp } from "@/lib/domain";
import type { OrdenCompraMpRow } from "@/db/schema";
import { LoadingBlock, useToast } from "@/components/ui";

export default function OrdenesCompraPage() {
  const { push } = useToast();
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [rows, setRows] = useState<OrdenCompraMpRow[]>([]);
  const [montoTotal, setMontoTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [subiendo, setSubiendo] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (desde) params.set("desde", desde);
      if (hasta) params.set("hasta", hasta);
      const res = await apiFetch<{ data: OrdenCompraMpRow[]; montoTotal: number }>(
        `/api/ordenes-compra?${params.toString()}`,
      );
      setRows(res.data);
      setMontoTotal(res.montoTotal);
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [q, desde, hasta, push]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function handleUploadCsv(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubiendo(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiFetch<{ importadas: number }>("/api/ordenes-compra", {
        method: "POST",
        body: fd,
      });
      push(`${res.importadas} órdenes de compra importadas desde CSV`);
      await cargar();
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setSubiendo(false);
      e.target.value = "";
    }
  }

  if (loading) return <LoadingBlock label="Cargando Órdenes de Compra…" />;

  return (
    <div className="space-y-6 rounded-2xl border border-slate-800 bg-[#0b1325] p-6 text-white shadow-xl">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-extrabold text-white sm:text-2xl">
            <Search className="h-5 w-5 text-blue-400" />
            <span>Buscador de Órdenes de Compra</span>
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Volumen adjudicado visible:{" "}
            <strong className="text-emerald-400">{formatClp(montoTotal)} CLP</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,.txt"
            onChange={(e) => void handleUploadCsv(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={subiendo}
            onClick={() => csvInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-emerald-500 disabled:opacity-60"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>{subiendo ? "Importando…" : "Cargar CSV Órdenes de Compra"}</span>
          </button>

          {(q || desde || hasta) ? (
            <button
              type="button"
              onClick={() => {
                setQ("");
                setDesde("");
                setHasta("");
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-300 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Limpiar</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Filtros en vivo */}
      <div className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filtra al instante por código OC, producto, organismo o proveedor..."
            className="w-full rounded-xl bg-white py-2.5 pr-4 pl-10 text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <input
          type="date"
          value={desde}
          onChange={(e) => setDesde(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-white"
        />
        <input
          type="date"
          value={hasta}
          onChange={(e) => setHasta(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-white"
        />
      </div>

      <p className="text-xs font-medium text-slate-400">
        Se encontraron <strong className="text-white">{rows.length}</strong> registros
      </p>

      {/* Tarjetas oscuras idénticas a la Captura 4 */}
      <div className="space-y-3.5">
        {rows.map((oc) => {
          const fechaIso = new Date(oc.fechaEnvio).toISOString().slice(0, 10);
          const urlMp = `https://www.mercadopublico.cl/PurchaseOrder/Modules/PO/DetailsPurchaseOrder.aspx?codigoOC=${encodeURIComponent(oc.codigo)}`;
          return (
            <article
              key={oc.id}
              className="rounded-xl border border-slate-800 bg-[#111b30] p-5 transition hover:border-emerald-500/50"
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-blue-500/40 bg-blue-950 px-2.5 py-0.5 font-mono text-xs font-bold text-blue-300">
                      {oc.codigo}
                    </span>
                    <span className="rounded-md border border-emerald-500/40 bg-emerald-950 px-2.5 py-0.5 text-xs font-bold text-emerald-400">
                      Enviada a proveedor
                    </span>
                    <span className="text-xs text-slate-400">{fechaIso}</span>
                  </div>

                  <h2 className="text-base font-bold leading-snug text-white">{oc.nombre}</h2>

                  <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                    {oc.organismo} · Proveedor:{" "}
                    <span className="text-cyan-300">{oc.proveedor}</span>
                  </p>

                  {oc.contactoNombre || oc.contactoEmail ? (
                    <p className="text-xs text-slate-400">
                      Contacto: <strong className="text-slate-200">{oc.contactoNombre}</strong>
                      {oc.contactoEmail ? ` · ${oc.contactoEmail}` : ""}
                      {oc.contactoTelefono ? ` · ${oc.contactoTelefono}` : ""}
                    </p>
                  ) : null}
                </div>

                <div className="shrink-0 sm:text-right">
                  <p className="text-xl font-extrabold whitespace-nowrap text-emerald-400 tabular-nums">
                    {formatClp(oc.montoClp)} CLP
                  </p>
                  <a
                    href={urlMp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300 hover:underline"
                  >
                    <span>Ficha Mercado Público</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
