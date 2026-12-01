"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Building2, FileSpreadsheet, Plus, Search } from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import { formatClp } from "@/lib/domain";
import type { CuentaOrganismoRow } from "@/db/schema";
import { LoadingBlock, Modal, useToast } from "@/components/ui";

export default function CuentasPage() {
  const { push } = useToast();
  const [rows, setRows] = useState<CuentaOrganismoRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [tipo, setTipo] = useState<string>("todos");

  const [modalOpen, setModalOpen] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [form, setForm] = useState({
    nombre: "",
    rut: "",
    tipoCuenta: "comprador",
    region: "Región Metropolitana",
    montoTransadoClp: "45000000",
    contactoClave: "",
    ganchoComercial: "",
  });

  const cargar = useCallback(async () => {
    try {
      const res = await apiFetch<{ data: CuentaOrganismoRow[] }>(
        `/api/cuentas?tipo=${encodeURIComponent(tipo)}&q=${encodeURIComponent(q)}`,
      );
      setRows(res.data);
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [tipo, q, push]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function handleCrearComprador(e: React.FormEvent) {
    e.preventDefault();
    if (!form.nombre.trim()) return;
    setGuardando(true);
    try {
      await apiFetch("/api/cuentas", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          montoTransadoClp: Number(form.montoTransadoClp) || 0,
        }),
      });
      setModalOpen(false);
      setForm({
        nombre: "",
        rut: "",
        tipoCuenta: "comprador",
        region: "Región Metropolitana",
        montoTransadoClp: "45000000",
        contactoClave: "",
        ganchoComercial: "",
      });
      push("Comprador agregado al Directorio");
      await cargar();
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setGuardando(false);
    }
  }

  if (loading) return <LoadingBlock label="Cargando Directorio de Compradores…" />;

  return (
    <div className="space-y-6 pb-12">
      {/* Barra superior blanca Onebox idéntica a la Captura 5 */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscador Inteligente (Onebox): Filtra al instante por Organización, RUT (ej. 60.803.000-K), Región o Contacto..."
            className="h-11 w-full rounded-full border border-slate-300 bg-white pr-4 pl-10 text-sm font-medium text-slate-900 outline-none focus:border-blue-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
            className="h-11 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-xs font-bold text-slate-800"
          >
            <option value="todos">Todos ({rows.length})</option>
            <option value="comprador">Compradores Estado</option>
            <option value="municipio">Municipalidades</option>
            <option value="empresa">Empresas Privadas</option>
            <option value="proveedor">Proveedores</option>
          </select>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-bold text-white shadow hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            <span>Agregar Comprador</span>
          </button>

          <Link
            href="/ordenes-compra"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow hover:bg-emerald-500"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>📊 Cargar Excel / CSV Masivo</span>
          </Link>
        </div>
      </div>

      {/* Directorio poblado con datos reales de PostgreSQL */}
      {rows.length === 0 ? (
        <div className="white-sheet p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Building2 className="h-7 w-7" />
          </div>
          <p className="mt-3 text-lg font-extrabold text-slate-900">
            Sin coincidencias para «{q}»
          </p>
          <button
            type="button"
            onClick={() => {
              setQ("");
              setTipo("todos");
            }}
            className="mt-4 rounded-full bg-blue-600 px-5 py-2 text-xs font-bold text-white"
          >
            Mostrar todos los compradores
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((c) => (
            <article
              key={c.id}
              className="white-sheet flex flex-col justify-between border-2 border-cyan-500/40 p-5 transition hover:border-blue-500 hover:shadow-lg"
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="rounded-full bg-blue-600 px-3 py-0.5 text-[11px] font-bold text-white uppercase">
                      {c.tipoCuenta}
                    </span>
                    <h2 className="mt-2 text-lg font-extrabold text-slate-900">{c.nombre}</h2>
                    <p className="text-xs font-semibold text-slate-500">
                      RUT {c.rut} · {c.region}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-extrabold text-slate-950 tabular-nums">
                      {formatClp(c.montoTransadoClp)}
                    </p>
                    <p className="text-[11px] font-semibold text-emerald-700">
                      {c.ordenesCompraAnual} OC · {c.licitacionesPublicadas} licitaciones
                    </p>
                  </div>
                </div>

                {c.contactoClave ? (
                  <p className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-800">
                    <strong>Contacto Adquisiciones:</strong> {c.contactoClave}
                  </p>
                ) : null}

                {c.pladecoResumen ? (
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-700">
                    <strong>Demanda / Foco:</strong> {c.pladecoResumen}
                  </p>
                ) : null}

                {c.ganchoComercial ? (
                  <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-xs text-slate-900">
                    <strong className="text-indigo-800">Gancho comercial IA:</strong>{" "}
                    {c.ganchoComercial}
                  </div>
                ) : null}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs">
                <span className="font-semibold text-slate-600">{c.mecanismoPrincipal}</span>
                <div className="flex items-center gap-3">
                  <Link
                    href="/datos-abiertos"
                    className="font-bold text-slate-600 hover:text-blue-600"
                  >
                    Comparar en Datos Abiertos
                  </Link>
                  <Link
                    href={`/oportunidades?q=${encodeURIComponent(c.nombre.split("—")[0].split("(")[0].trim())}`}
                    className="font-extrabold text-[#d946ef] hover:underline"
                  >
                    Ver Oportunidades →
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title="Agregar Comprador u Organismo al Directorio"
        subtitle="Se guarda en PostgreSQL y se sincroniza con EspoCRM y Datos Abiertos."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={(e) => void handleCrearComprador(e)} className="space-y-3">
          <input
            value={form.nombre}
            onChange={(e) => setForm({ ...form, nombre: e.target.value })}
            placeholder="Nombre del Organismo / Municipalidad / Empresa"
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              value={form.rut}
              onChange={(e) => setForm({ ...form, rut: e.target.value })}
              placeholder="RUT (ej. 69.070.300-9)"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
            />
            <input
              type="number"
              value={form.montoTransadoClp}
              onChange={(e) => setForm({ ...form, montoTransadoClp: e.target.value })}
              placeholder="Monto anual CLP"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
            />
          </div>
          <input
            value={form.contactoClave}
            onChange={(e) => setForm({ ...form, contactoClave: e.target.value })}
            placeholder="Contacto Adquisiciones (Nombre · email · teléfono)"
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
          />
          <textarea
            rows={2}
            value={form.ganchoComercial}
            onChange={(e) => setForm({ ...form, ganchoComercial: e.target.value })}
            placeholder="Notas o gancho comercial..."
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl px-4 py-2 text-xs font-bold text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white"
            >
              {guardando ? "Guardando…" : "Guardar Comprador"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
