"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import {
  SECTORES_GOBIERNO,
  formatClp,
  inferSectorGobierno,
  scoreSearchProximity,
} from "@/lib/domain";
import type { CuentaOrganismoRow, OrdenCompraMpRow, ProcesoMp } from "@/db/schema";
import { LoadingBlock, useToast } from "@/components/ui";

const MESES_NOMBRES = [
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

const ANIOS_HISTORICOS = [2026, 2025, 2024, 2023, 2022];

type IndexacionIaResp = {
  termino: string;
  sector: string;
  totalProcesos: number;
  montoAcumulado: number;
  resumenIa: string;
  oportunidades: ProcesoMp[];
  organismos: CuentaOrganismoRow[];
};

export default function DatosAbiertosPage() {
  const { push } = useToast();
  const fichaVistaRef = useRef<HTMLDivElement | null>(null);

  const [cuentas, setCuentas] = useState<CuentaOrganismoRow[]>([]);
  const [procesos, setProcesos] = useState<ProcesoMp[]>([]);
  const [ordenes, setOrdenes] = useState<OrdenCompraMpRow[]>([]);
  const [loading, setLoading] = useState(true);

  // 1. Indexador IA previo por palabra clave (ej. software, licencia, salud)
  const [terminoIa, setTerminoIa] = useState("");
  const [indexandoIa, setIndexandoIa] = useState(false);
  const [resultadoIa, setResultadoIa] = useState<IndexacionIaResp | null>(null);

  // 2. Buscador superior con desplegable autocomplete (Imagen 7: Comprador/Proveedor + contraloria + Ver ficha)
  const [tipoPerfil, setTipoPerfil] = useState<"comprador" | "proveedor">("comprador");
  const [busquedaFicha, setBusquedaFicha] = useState("");
  const [dropdownAbierto, setDropdownAbierto] = useState(false);
  const [fichaActiva, setFichaActiva] = useState<CuentaOrganismoRow | null>(null);

  // 3. Tabla oficial (Imágenes 5 y 6): SECTOR DEL ESTADO + Buscar + Paginación + Descargar Datos
  const [sectorTabla, setSectorTabla] = useState<string>("Todos");
  const [buscarTabla, setBuscarTabla] = useState("");
  const [pagina, setPagina] = useState(1);
  const [mostrarComparador, setMostrarComparador] = useState(false);
  const [compAId, setCompAId] = useState<number | null>(null);
  const [compBId, setCompBId] = useState<number | null>(null);

  // 4. Datos históricos al final mediante botones desplegables por Año
  const [anioDesplegado, setAnioDesplegado] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [resCuentas, resProc, resOc] = await Promise.all([
        apiFetch<{ data: CuentaOrganismoRow[] }>("/api/cuentas"),
        apiFetch<{ data: ProcesoMp[] }>("/api/oportunidades"),
        apiFetch<{ data: OrdenCompraMpRow[] }>("/api/ordenes-compra"),
      ]);
      setCuentas(resCuentas.data);
      setProcesos(resProc.data);
      setOrdenes(resOc.data);
      if (resCuentas.data.length >= 2) {
        setCompAId(resCuentas.data[0].id);
        setCompBId(resCuentas.data[1].id);
      }
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [push]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  function obtenerSector(c: CuentaOrganismoRow): string {
    if (c.tipoCuenta === "proveedor") return "Proveedor Habilitado";
    if (c.sectorEstado && c.sectorEstado !== "Gobierno Central, Universidades") {
      return c.sectorEstado;
    }
    return inferSectorGobierno(c.nombre, c.pladecoResumen ?? "");
  }

  // Sugerencias desplegables del buscador principal (Imagen 7)
  const sugerenciasFicha = useMemo(() => {
    const base = cuentas.filter((c) =>
      tipoPerfil === "proveedor" ? c.tipoCuenta === "proveedor" : c.tipoCuenta !== "proveedor",
    );
    if (!busquedaFicha.trim()) return base.slice(0, 6);
    return base
      .map((c) => ({
        c,
        score: scoreSearchProximity(`${c.nombre} ${c.rut}`, busquedaFicha),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.c)
      .slice(0, 7);
  }, [cuentas, tipoPerfil, busquedaFicha]);

  // Filtrado de la tabla oficial por Sector del Estado + Buscar (Imágenes 5 y 6)
  const filasTabla = useMemo(() => {
    return cuentas
      .filter((c) =>
        tipoPerfil === "proveedor" ? c.tipoCuenta === "proveedor" : c.tipoCuenta !== "proveedor",
      )
      .filter((c) => {
        if (sectorTabla !== "Todos" && obtenerSector(c) !== sectorTabla) return false;
        if (!buscarTabla.trim()) return true;
        return scoreSearchProximity(`${c.nombre} ${c.rut} ${obtenerSector(c)}`, buscarTabla) > 0;
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [cuentas, tipoPerfil, sectorTabla, buscarTabla]);

  const POR_PAGINA = 10;
  const totalPaginas = Math.max(1, Math.ceil(filasTabla.length / POR_PAGINA));
  const filasPaginadas = filasTabla.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

  useEffect(() => {
    setPagina(1);
  }, [tipoPerfil, sectorTabla, buscarTabla]);

  function abrirFichaOrganismo(c: CuentaOrganismoRow) {
    setFichaActiva(c);
    setBusquedaFicha(c.nombre);
    setDropdownAbierto(false);
    setTimeout(() => {
      fichaVistaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  async function handleIndexarConIa(e: React.FormEvent) {
    e.preventDefault();
    if (!terminoIa.trim() && sectorTabla === "Todos") {
      push("Escribe una palabra (ej. software, licencia, salud, contraloría) para indexar", "error");
      return;
    }
    setIndexandoIa(true);
    try {
      const res = await apiFetch<{ data: IndexacionIaResp }>("/api/indexar-ia", {
        method: "POST",
        body: JSON.stringify({ termino: terminoIa.trim(), sector: sectorTabla }),
      });
      setResultadoIa(res.data);
      push(`IA indexó ${res.data.totalProcesos} procesos seleccionados`);
      await cargar();
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setIndexandoIa(false);
    }
  }

  function descargarDatosTablaCsv() {
    const header = ["Nombre_Organismo", "RUT", "Perfil", "Sector_Estado", "Region", "Monto_Transado_CLP", "OC_Anuales", "Licitaciones"];
    const lines = filasTabla.map((c) =>
      [
        `"${c.nombre.replace(/"/g, '""')}"`,
        c.rut,
        c.tipoCuenta,
        `"${obtenerSector(c)}"`,
        `"${c.region ?? ""}"`,
        c.montoTransadoClp,
        c.ordenesCompraAnual,
        c.licitacionesPublicadas,
      ].join(";"),
    );
    const csv = "\uFEFF" + [header.join(";"), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `datos-abiertos-organismos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    push("Datos descargados en formato CSV");
  }

  if (loading) return <LoadingBlock label="Cargando Portal Datos Abiertos ChileCompra…" />;

  const procesosDeFicha = fichaActiva
    ? procesos.filter(
        (p) =>
          scoreSearchProximity(
            p.comprador,
            fichaActiva.nombre.split("—")[0].split("(")[0].trim(),
          ) > 0,
      )
    : [];

  const ordenesDeFicha = fichaActiva
    ? ordenes.filter(
        (o) =>
          scoreSearchProximity(
            `${o.organismo} ${o.proveedor}`,
            fichaActiva.nombre.split("—")[0].split("(")[0].trim(),
          ) > 0,
      )
    : [];

  const compA = cuentas.find((c) => c.id === compAId) ?? null;
  const compB = cuentas.find((c) => c.id === compBId) ?? null;

  return (
    <div className="space-y-6 pb-12">
      {/* BLOQUE PREVIO: INDEXADOR IA POR PALABRA CLAVE (ej. software, licencia, salud) */}
      <section className="rounded-2xl border-2 border-[#A142F4] bg-[#121a30] p-5 text-white shadow-xl sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#A142F4]/20 px-3 py-1 text-xs font-extrabold text-[#d8b4fe]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>INDEXADOR INTELIGENTE IA · COMPRA PÚBLICA</span>
          </span>
          <span className="text-xs text-slate-300">
            Teclea un rubro (ej. <strong>software</strong>, <strong>licencia</strong>,{" "}
            <strong>salud</strong>, <strong>educación</strong>, <strong>contraloría</strong>) para indexar y ver la selección
          </span>
        </div>

        <form
          onSubmit={(e) => void handleIndexarConIa(e)}
          className="mt-3.5 flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <input
            value={terminoIa}
            onChange={(e) => setTerminoIa(e.target.value)}
            placeholder="Escribe ej: software, licencia, salud, contraloría, vehículos, obras..."
            className="h-11 flex-1 rounded-xl bg-white px-4 text-sm font-medium text-slate-900 outline-none focus:ring-2 focus:ring-[#A142F4]"
          />
          <select
            value={sectorTabla}
            onChange={(e) => setSectorTabla(e.target.value)}
            className="h-11 rounded-xl border border-slate-700 bg-[#0b1120] px-3.5 text-xs font-bold text-white"
          >
            {SECTORES_GOBIERNO.map((sec) => (
              <option key={sec} value={sec}>
                Sector: {sec}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={indexandoIa}
            className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-[#A142F4] px-6 text-xs font-extrabold text-white shadow transition hover:brightness-110 disabled:opacity-60 sm:text-sm"
          >
            <Sparkles className="h-4 w-4" />
            <span>{indexandoIa ? "Indexando…" : "Indexar con IA y Mostrar"}</span>
          </button>
        </form>

        {resultadoIa ? (
          <div className="mt-4 space-y-3 rounded-2xl border border-[#A142F4]/40 bg-[#0b1120] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#e9d5ff]">{resultadoIa.resumenIa}</p>
              <button
                type="button"
                onClick={() => setResultadoIa(null)}
                className="text-xs font-bold text-slate-400 hover:text-white"
              >
                Cerrar selección ✕
              </button>
            </div>
            <div className="grid gap-2.5 md:grid-cols-2">
              {resultadoIa.oportunidades.slice(0, 6).map((op) => (
                <Link
                  key={op.id}
                  href={`/ficha/${encodeURIComponent(op.codigo)}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#141e36] px-3.5 py-2.5 text-xs transition hover:border-[#A142F4]"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-[#FBBC05]">{op.codigo}</span>
                    <p className="truncate font-bold text-white">{op.nombre}</p>
                    <p className="truncate text-[11px] text-slate-400">{op.comprador}</p>
                  </div>
                  <span className="shrink-0 font-extrabold text-[#34A853]">
                    {formatClp(op.monto, op.moneda)}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {/* PORTAL DATOS ABIERTOS CHILECOMPRA (Idéntico a tus capturas 5, 6 y 7) */}
      <div className="overflow-hidden rounded-2xl border border-slate-300 bg-[#f6f8fb] text-slate-900 shadow-2xl">
        {/* Cabecera azul oscuro Ficha Comprador y Proveedor */}
        <section className="bg-[#002868] px-6 pt-9 pb-16 text-white sm:px-10">
          <p className="text-xs font-bold text-[#7dd3fc]">
            Ficha organismo comprador y proveedor
          </p>
          <div className="mt-2 grid gap-6 lg:grid-cols-2">
            <div>
              <h1 className="text-2xl leading-tight font-extrabold text-white sm:text-3xl">
                Información de cada comprador y proveedor del Estado
              </h1>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-200 sm:text-sm">
                Ingresa el nombre del organismo comprador o proveedor que deseas consultar (por ejemplo{" "}
                <strong>Contraloría</strong>, <strong>Salud</strong>, <strong>Educación</strong> o{" "}
                <strong>GeoSolve</strong>) y accede a su ficha de Datos Abiertos.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              <button
                type="button"
                onClick={() => {
                  setTipoPerfil("comprador");
                  setFichaActiva(null);
                }}
                className={`cursor-pointer rounded-full px-5 py-2 text-xs font-extrabold transition ${
                  tipoPerfil === "comprador"
                    ? "bg-[#4285F4] text-white shadow"
                    : "bg-white/15 text-white hover:bg-white/25"
                }`}
              >
                Compradores ({cuentas.filter((c) => c.tipoCuenta !== "proveedor").length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setTipoPerfil("proveedor");
                  setFichaActiva(null);
                }}
                className={`cursor-pointer rounded-full px-5 py-2 text-xs font-extrabold transition ${
                  tipoPerfil === "proveedor"
                    ? "bg-[#34A853] text-white shadow"
                    : "bg-white/15 text-white hover:bg-white/25"
                }`}
              >
                Proveedores ({cuentas.filter((c) => c.tipoCuenta === "proveedor").length})
              </button>
            </div>
          </div>
        </section>

        {/* BUSCADOR CON AUTOCOMPLETADO DESPLEGABLE EXACTO DE LA IMAGEN 7 */}
        <div className="relative z-20 mx-auto -mt-9 max-w-4xl px-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xl">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (sugerenciasFicha[0]) abrirFichaOrganismo(sugerenciasFicha[0]);
              }}
              className="flex flex-col gap-3 sm:flex-row sm:items-center"
            >
              <select
                value={tipoPerfil}
                onChange={(e) => {
                  setTipoPerfil(e.target.value as "comprador" | "proveedor");
                  setBusquedaFicha("");
                  setFichaActiva(null);
                }}
                className="h-11 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 outline-none focus:border-[#0059ff]"
              >
                <option value="comprador">Comprador</option>
                <option value="proveedor">Proveedor</option>
              </select>

              <div className="relative flex-1">
                <input
                  type="text"
                  value={busquedaFicha}
                  onFocus={() => setDropdownAbierto(true)}
                  onChange={(e) => {
                    setBusquedaFicha(e.target.value);
                    setDropdownAbierto(true);
                  }}
                  placeholder={
                    tipoPerfil === "comprador"
                      ? "Escribe ej: contraloria, salud, educacion, municipalidad..."
                      : "Escribe ej: geosolve, activa, opciones, constructora..."
                  }
                  className="h-11 w-full rounded-lg border-2 border-[#4285F4]/60 bg-white pr-9 pl-4 text-sm font-medium text-slate-900 outline-none focus:border-[#0059ff]"
                />
                {busquedaFicha ? (
                  <button
                    type="button"
                    onClick={() => {
                      setBusquedaFicha("");
                      setFichaActiva(null);
                    }}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}

                {/* Lista flotante autocompletada idéntica a la Imagen 7 */}
                {dropdownAbierto && sugerenciasFicha.length > 0 ? (
                  <div className="absolute right-0 left-0 z-30 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1.5 shadow-2xl">
                    {sugerenciasFicha.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => abrirFichaOrganismo(item)}
                        className="flex w-full cursor-pointer items-center justify-between px-4 py-2.5 text-left text-xs font-bold text-slate-800 uppercase hover:bg-blue-50 hover:text-[#0059ff]"
                      >
                        <span>{item.nombre}</span>
                        <span className="ml-2 shrink-0 text-[10px] font-semibold text-slate-400">
                          {obtenerSector(item)}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <button
                type="submit"
                className="h-11 cursor-pointer rounded-full bg-[#0059ff] px-8 text-sm font-bold text-white shadow transition hover:bg-[#0046cc]"
              >
                Ver ficha
              </button>
            </form>
          </div>
        </div>

        {/* VISTA DE FICHA DE DATOS ABIERTOS CUANDO SE SELECCIONA UN ORGANISMO O PROVEEDOR */}
        <div ref={fichaVistaRef} className="px-6 pt-8 sm:px-10">
          {fichaActiva ? (
            <section className="mb-8 rounded-2xl border-2 border-[#0059ff] bg-white p-6 shadow-lg">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#0059ff] px-3 py-0.5 text-xs font-bold text-white uppercase">
                      Ficha Datos Abiertos · {fichaActiva.tipoCuenta}
                    </span>
                    <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs font-bold text-slate-700">
                      Sector: {obtenerSector(fichaActiva)}
                    </span>
                  </div>
                  <h2 className="mt-2 text-2xl font-extrabold text-[#002868]">
                    {fichaActiva.nombre}
                  </h2>
                  <p className="text-xs font-semibold text-slate-600">
                    RUT {fichaActiva.rut} · {fichaActiva.region} ·{" "}
                    {fichaActiva.contactoClave ?? "Mercado Público Chile"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setFichaActiva(null)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  Cerrar ficha ✕
                </button>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-4">
                <div className="rounded-xl bg-blue-50/70 p-4">
                  <p className="text-[11px] font-bold text-slate-500 uppercase">Monto Transado</p>
                  <p className="mt-1 text-xl font-extrabold text-[#002868]">
                    {formatClp(fichaActiva.montoTransadoClp)}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50/70 p-4">
                  <p className="text-[11px] font-bold text-slate-500 uppercase">Órdenes Emitidas</p>
                  <p className="mt-1 text-xl font-extrabold text-[#34A853]">
                    {fichaActiva.ordenesCompraAnual}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50/70 p-4">
                  <p className="text-[11px] font-bold text-slate-500 uppercase">Licitaciones</p>
                  <p className="mt-1 text-xl font-extrabold text-[#d97706]">
                    {fichaActiva.licitacionesPublicadas}
                  </p>
                </div>
                <div className="rounded-xl bg-purple-50/70 p-4">
                  <p className="text-[11px] font-bold text-slate-500 uppercase">Mecanismo</p>
                  <p className="mt-1 text-xs font-extrabold text-slate-900">
                    {fichaActiva.mecanismoPrincipal}
                  </p>
                </div>
              </div>

              {procesosDeFicha.length > 0 ? (
                <div className="mt-5">
                  <p className="text-xs font-extrabold text-slate-700 uppercase">
                    Procesos asociados en este Centro de Monitoreo ({procesosDeFicha.length}):
                  </p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {procesosDeFicha.slice(0, 6).map((pr) => (
                      <Link
                        key={pr.id}
                        href={`/ficha/${encodeURIComponent(pr.codigo)}`}
                        className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs hover:border-[#0059ff] hover:bg-blue-50/40"
                      >
                        <span className="truncate font-bold text-[#0059ff]">
                          {pr.codigo} · {pr.nombre}
                        </span>
                        <span className="ml-2 shrink-0 font-extrabold text-slate-900">
                          {formatClp(pr.monto)}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}

              {ordenesDeFicha.length > 0 ? (
                <div className="mt-4">
                  <p className="text-xs font-extrabold text-slate-700 uppercase">
                    Órdenes de Compra registradas ({ordenesDeFicha.length}):
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {ordenesDeFicha.map((oc) => (
                      <div
                        key={oc.id}
                        className="flex items-center justify-between rounded-lg bg-slate-100 px-3 py-2 text-xs"
                      >
                        <span>
                          <strong>{oc.codigo}</strong> · {oc.nombre}
                        </span>
                        <span className="font-bold text-[#34A853]">{formatClp(oc.montoClp)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* LISTADO DE TODOS LOS ORGANISMOS COMPRADORES / PROVEEDORES (Imágenes 5 y 6) */}
          <div className="grid items-center gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h2 className="text-2xl font-extrabold text-slate-800 sm:text-3xl">
                Listado de todos los{" "}
                {tipoPerfil === "comprador" ? "organismos compradores" : "proveedores del Estado"}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                Haz clic sobre el nombre en azul de cualquier institución para abrir su ficha completa de Datos Abiertos, o filtra por <strong>Sector del Estado</strong> (Salud, Educación, Contraloría, Gobierno Central, Municipalidades, Obras).
              </p>
            </div>

            <div className="lg:col-span-5">
              <button
                type="button"
                onClick={() => setMostrarComparador((v) => !v)}
                className="flex w-full cursor-pointer items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-[#0059ff] hover:shadow-md"
              >
                <div className="rounded-full bg-blue-50 p-3 text-[#0059ff]">
                  <Search className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-slate-900">
                    Comparador de organismos compradores
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Conoce la diferencia de las compras realizadas entre distintos organismos.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {mostrarComparador && compA && compB ? (
            <div className="mt-5 rounded-2xl border-2 border-[#0059ff] bg-white p-5 shadow">
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                <select
                  value={compAId ?? ""}
                  onChange={(e) => setCompAId(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-900"
                >
                  {cuentas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
                <span className="text-xs font-extrabold text-slate-400">VS</span>
                <select
                  value={compBId ?? ""}
                  onChange={(e) => setCompBId(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-900"
                >
                  {cuentas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {[compA, compB].map((org) => (
                  <div key={org.id} className="rounded-xl bg-slate-50 p-4">
                    <p className="font-extrabold text-slate-900">{org.nombre}</p>
                    <p className="text-xs text-slate-500">
                      {obtenerSector(org)} · RUT {org.rut}
                    </p>
                    <p className="mt-2 text-lg font-extrabold text-[#0059ff]">
                      {formatClp(org.montoTransadoClp)}
                    </p>
                    <p className="text-xs text-slate-600">
                      {org.ordenesCompraAnual} OC · {org.licitacionesPublicadas} licitaciones
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* TABLA BLANCA CON SELECTOR "SECTOR DEL ESTADO" + BUSCAR + DESCARGAR DATOS + PAGINACIÓN (Imágenes 5 y 6) */}
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <label className="block text-[11px] font-extrabold tracking-wider text-slate-700 uppercase">
                  SECTOR DEL ESTADO
                </label>
                <select
                  value={sectorTabla}
                  onChange={(e) => setSectorTabla(e.target.value)}
                  className="mt-1.5 h-10 min-w-[230px] rounded-lg border-2 border-[#4285F4]/60 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-[#0059ff]"
                >
                  {SECTORES_GOBIERNO.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="text-sm font-bold text-slate-700">Buscar</span>
                <div className="relative w-64">
                  <input
                    value={buscarTabla}
                    onChange={(e) => setBuscarTabla(e.target.value)}
                    placeholder="Nombre o RUT..."
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-9 pl-3 text-sm text-slate-900 outline-none focus:border-[#0059ff]"
                  />
                  <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#0059ff]" />
                </div>
              </div>
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-extrabold text-slate-700">
                    <th className="py-3 pr-4">Nombre ▾</th>
                    <th className="px-4 py-3">Sector</th>
                    <th className="px-4 py-3 text-right">Monto Transado</th>
                    <th className="py-3 pl-4 text-right">Ficha</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filasPaginadas.map((item, idx) => (
                    <tr
                      key={item.id}
                      className={idx % 2 === 1 ? "bg-slate-50/80 hover:bg-blue-50/50" : "bg-white hover:bg-blue-50/50"}
                    >
                      <td className="py-3.5 pr-4 font-bold">
                        <button
                          type="button"
                          onClick={() => abrirFichaOrganismo(item)}
                          className="cursor-pointer text-left text-[#0059ff] uppercase hover:underline"
                        >
                          {item.nombre}
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                        {obtenerSector(item)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-slate-900 tabular-nums">
                        {formatClp(item.montoTransadoClp)}
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        <button
                          type="button"
                          onClick={() => abrirFichaOrganismo(item)}
                          className="cursor-pointer rounded-full bg-blue-50 px-3 py-1 text-xs font-extrabold text-[#0059ff] hover:bg-[#0059ff] hover:text-white"
                        >
                          Ver ficha
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pie de tabla exacto de la Imagen 5: DESCARGAR DATOS + Paginación */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={descargarDatosTablaCsv}
                className="inline-flex cursor-pointer items-center gap-2 text-xs font-extrabold tracking-wider text-slate-800 uppercase hover:text-[#0059ff]"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-400">
                  <Download className="h-3.5 w-3.5" />
                </span>
                <span>DESCARGAR DATOS ({filasTabla.length})</span>
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pagina <= 1}
                  onClick={() => setPagina((p) => Math.max(1, p - 1))}
                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                {Array.from({ length: totalPaginas }).map((_, idx) => {
                  const num = idx + 1;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setPagina(num)}
                      className={`h-8 w-8 rounded text-xs font-bold ${
                        pagina === num
                          ? "bg-[#0059ff] text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {num}
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={pagina >= totalPaginas}
                  onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* AL FINAL: DATOS HISTÓRICOS MEDIANTE BOTONES DESPLEGABLES POR AÑO (Sin tabla larga fija) */}
        <section className="mt-8 border-t border-slate-200 bg-white px-6 py-8 sm:px-10">
          <p className="text-xs font-bold text-[#0059ff] uppercase">
            Descarga Histórica Oficial por Año
          </p>
          <h3 className="mt-1 text-xl font-extrabold text-slate-900">
            Archivos Históricos ChileCompra — Selecciona el Año para Desplegar y Descargar
          </h3>
          <p className="mt-1 text-xs text-slate-600">
            Haz clic en el botón del año histórico que necesitas consultar para desplegar sus paquetes mensuales de Licitaciones (`Lic-DA`) y Órdenes de Compra (`OC-DA`).
          </p>

          {/* Botones de Años Históricos */}
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            {ANIOS_HISTORICOS.map((yr) => {
              const abierto = anioDesplegado === yr;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setAnioDesplegado(abierto ? null : yr)}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border-2 px-5 py-2.5 text-sm font-extrabold transition ${
                    abierto
                      ? "border-[#0059ff] bg-[#0059ff] text-white shadow-md"
                      : "border-slate-300 bg-slate-50 text-slate-800 hover:border-[#0059ff] hover:bg-white"
                  }`}
                >
                  <Calendar className="h-4 w-4" />
                  <span>Histórico Año {yr}</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${abierto ? "rotate-180" : ""}`}
                  />
                </button>
              );
            })}
          </div>

          {/* Panel desplegable solo del año seleccionado */}
          {anioDesplegado ? (
            <div className="mt-5 rounded-2xl border-2 border-[#0059ff]/40 bg-slate-50 p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-base font-extrabold text-[#002868]">
                  Paquetes Mensuales Año {anioDesplegado} — Descarga Directa CSV (.zip)
                </h4>
                <a
                  href={`https://api.mercadopublico.cl/APISOCDS/ocds/listaOCDSAgnoMes/${anioDesplegado}/01/0/50`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#0059ff] underline"
                >
                  <span>Consultar API OCDS {anioDesplegado} en vivo</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {MESES_NOMBRES.slice(0, anioDesplegado === 2026 ? 11 : 12).map((mesNombre, idx) => {
                  const mesNum = idx + 1;
                  const ym = `${anioDesplegado}-${mesNum}`;
                  return (
                    <div
                      key={ym}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                    >
                      <p className="text-xs font-extrabold text-slate-900">
                        {mesNombre} {anioDesplegado}
                      </p>
                      <div className="mt-2.5 flex flex-col gap-1.5">
                        <a
                          href={`https://transparenciachc.blob.core.windows.net/lic-da/${ym}.zip`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-between rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#0059ff] hover:bg-[#0059ff] hover:text-white"
                        >
                          <span>⬇ Licitaciones</span>
                          <span className="font-mono text-[10px]">lic-da/{ym}.zip</span>
                        </a>
                        <a
                          href={`https://transparenciachc.blob.core.windows.net/oc-da/${ym}.zip`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-[#34A853] hover:bg-[#34A853] hover:text-white"
                        >
                          <span>⬇ Órdenes OC</span>
                          <span className="font-mono text-[10px]">oc-da/{ym}.zip</span>
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
