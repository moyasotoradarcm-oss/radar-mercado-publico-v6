"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Copy, Download, FileText, Store } from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import { formatClp } from "@/lib/domain";
import type { DocumentoEmpresaRow, MiEmpresaRow } from "@/db/schema";
import type { ResultadoCruceEmpresa } from "@/lib/mercado-publico";
import { LoadingBlock, useToast } from "@/components/ui";

type MiEmpresaPayload = {
  empresa: MiEmpresaRow | null;
  documentos: DocumentoEmpresaRow[];
  cruce: ResultadoCruceEmpresa | null;
  procesosResumen: Array<{
    codigo: string;
    nombre: string;
    comprador: string;
    tipo: string;
    monto: number;
  }>;
};

function renderLecturaLimpiaMarkdown(md: string) {
  return md.split("\n").map((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={i} className="h-2" />;
    if (trimmed === "---") return <hr key={i} className="my-3 border-slate-200" />;
    if (trimmed.startsWith("# ")) {
      return (
        <h3 key={i} className="mt-2 text-base font-extrabold text-slate-900">
          {trimmed.slice(2)}
        </h3>
      );
    }
    if (trimmed.startsWith("## ")) {
      return (
        <h4 key={i} className="mt-3 text-sm font-bold text-[#4285F4]">
          {trimmed.slice(3)}
        </h4>
      );
    }
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      return (
        <li key={i} className="ml-4 list-disc text-xs leading-relaxed text-slate-800">
          {trimmed.slice(2).replace(/\*\*/g, "")}
        </li>
      );
    }
    return (
      <p key={i} className="text-xs leading-relaxed text-slate-800">
        {trimmed.replace(/\*\*/g, "")}
      </p>
    );
  });
}

function MiEmpresaInner() {
  const searchParams = useSearchParams();
  const { push } = useToast();
  const inputArchivoRef = useRef<HTMLInputElement | null>(null);

  const [data, setData] = useState<MiEmpresaPayload | null>(null);
  const [codigoCruce, setCodigoCruce] = useState<string>(
    searchParams.get("codigo") ?? "1314-8-LP26",
  );
  const [form, setForm] = useState({
    razonSocial: "",
    rut: "",
    giro: "",
    region: "",
    comuna: "",
    sitioWeb: "",
    emailContacto: "",
    estadoChileProveedores: "",
    rubrosClaves: "",
    certificaciones: "",
    experienciaResumen: "",
  });

  const [archivoSeleccionado, setArchivoSeleccionado] = useState<File | null>(null);
  const [categoriaDoc, setCategoriaDoc] = useState<string>("cv");
  const [convirtiendo, setConvirtiendo] = useState(false);
  const [cruzando, setCruzando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [docEnLectura, setDocEnLectura] = useState<{ nombre: string; markdown: string } | null>(
    null,
  );

  const cargar = useCallback(
    async (cod = codigoCruce) => {
      try {
        const res = await apiFetch<{ data: MiEmpresaPayload }>(
          `/api/mi-empresa?codigo=${encodeURIComponent(cod)}`,
        );
        setData(res.data);
        if (res.data.empresa) {
          const e = res.data.empresa;
          setForm({
            razonSocial: e.razonSocial ?? "",
            rut: e.rut ?? "",
            giro: e.giro ?? "",
            region: e.region ?? "",
            comuna: e.comuna ?? "",
            sitioWeb: e.sitioWeb ?? "",
            emailContacto: e.emailContacto ?? "",
            estadoChileProveedores: e.estadoChileProveedores ?? "",
            rubrosClaves: e.rubrosClaves ?? "",
            certificaciones: e.certificaciones ?? "",
            experienciaResumen: e.experienciaResumen ?? "",
          });
        }
        if (!docEnLectura && res.data.documentos[0]?.textoExtraido) {
          setDocEnLectura({
            nombre: res.data.documentos[0].nombre.replace(/\.[^.]+$/, "") + ".md",
            markdown: res.data.documentos[0].textoExtraido,
          });
        }
      } catch (err) {
        push(errorMessage(err), "error");
      }
    },
    [codigoCruce, docEnLectura, push],
  );

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function guardarEmpresa(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    try {
      await apiFetch("/api/mi-empresa", {
        method: "PUT",
        body: JSON.stringify(form),
      });
      push(`Proveedor «${form.razonSocial}» guardado como usuario activo del Centro de Monitoreo`);
      await cargar();
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setGuardando(false);
    }
  }

  async function handleSubirYConvertir() {
    if (!archivoSeleccionado) {
      inputArchivoRef.current?.click();
      return;
    }
    setConvirtiendo(true);
    try {
      const fd = new FormData();
      fd.append("file", archivoSeleccionado);
      fd.append("categoria", categoriaDoc);
      fd.append("profesional", form.razonSocial || "GeoSolve SpA");
      fd.append("etiquetas", categoriaDoc);

      const res = await apiFetch<{ data: DocumentoEmpresaRow }>("/api/mi-empresa", {
        method: "POST",
        body: fd,
      });

      if (res.data.textoExtraido) {
        setDocEnLectura({
          nombre: res.data.nombre.replace(/\.[^.]+$/, "") + ".md",
          markdown: res.data.textoExtraido,
        });
      }
      setArchivoSeleccionado(null);
      if (inputArchivoRef.current) inputArchivoRef.current.value = "";
      push("Documento guardado en el perfil del proveedor y convertido para lectura limpia");
      await cargar(codigoCruce);
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setConvirtiendo(false);
    }
  }

  async function handleCruzarAntecedentes() {
    setCruzando(true);
    try {
      await cargar(codigoCruce);
      push(`Antecedentes de ${form.razonSocial || "GeoSolve"} cruzados con ${codigoCruce}`);
    } finally {
      setCruzando(false);
    }
  }

  async function eliminarDoc(id: number) {
    try {
      await apiFetch(`/api/mi-empresa?docId=${id}`, { method: "DELETE" });
      push("Documento eliminado del perfil del proveedor");
      await cargar();
    } catch (err) {
      push(errorMessage(err), "error");
    }
  }

  function descargarMd(nombre: string, contenido: string) {
    const blob = new Blob([contenido], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!data) return <LoadingBlock label="Cargando Ficha del Proveedor Usuario…" />;

  return (
    <div className="space-y-6 pb-12">
      {/* PASO 1: REGISTRO DEL PROVEEDOR QUE UTILIZA EL CENTRO DE MONITOREO (EJ. GEOSOLVE) */}
      <form
        onSubmit={(e) => void guardarEmpresa(e)}
        className="space-y-4 rounded-3xl border-2 border-[#FBBC05] bg-[#11182d] p-6 text-white shadow-xl"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#34A853]/20 px-3 py-1 text-xs font-extrabold text-[#34A853]">
              <Store className="h-3.5 w-3.5" />
              <span>PROVEEDOR ACTIVO QUE UTILIZA EL SERVICIO</span>
            </span>
            <h1 className="mt-2 text-xl font-extrabold text-white sm:text-2xl">
              1. Registro de Tu Empresa Proveedora ({form.razonSocial || "GeoSolve SpA"})
            </h1>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-300 sm:text-sm">
              Aquí queda registrada la empresa que utiliza este Centro de Monitoreo (por ejemplo{" "}
              <strong>GeoSolve SpA</strong>) junto con sus capacidades, certificaciones y antecedentes acreditables para postular en Mercado Público.
            </p>
          </div>

          <button
            type="submit"
            disabled={guardando}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#FBBC05] px-5 py-2.5 text-xs font-extrabold text-slate-950 shadow transition hover:brightness-105 disabled:opacity-60 sm:text-sm"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{guardando ? "Guardando…" : "Guardar Ficha del Proveedor"}</span>
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-bold text-slate-300">Razón Social del Proveedor</span>
            <input
              value={form.razonSocial}
              onChange={(e) => setForm({ ...form, razonSocial: e.target.value })}
              placeholder="Ej. GeoSolve SpA"
              className="mt-1 w-full rounded-xl border border-[#2d3b5e] bg-[#0b1120] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FBBC05]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-300">RUT Proveedor</span>
            <input
              value={form.rut}
              onChange={(e) => setForm({ ...form, rut: e.target.value })}
              placeholder="76.842.910-4"
              className="mt-1 w-full rounded-xl border border-[#2d3b5e] bg-[#0b1120] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FBBC05]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-300">Estado en ChileProveedores</span>
            <input
              value={form.estadoChileProveedores}
              onChange={(e) => setForm({ ...form, estadoChileProveedores: e.target.value })}
              className="mt-1 w-full rounded-xl border border-[#2d3b5e] bg-[#0b1120] px-3.5 py-2.5 text-sm font-semibold text-[#34A853] outline-none focus:border-[#FBBC05]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-300">Correo de Postulaciones</span>
            <input
              value={form.emailContacto}
              onChange={(e) => setForm({ ...form, emailContacto: e.target.value })}
              className="mt-1 w-full rounded-xl border border-[#2d3b5e] bg-[#0b1120] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FBBC05]"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-bold text-slate-300">Giro y Servicios que Ofrece</span>
            <input
              value={form.giro}
              onChange={(e) => setForm({ ...form, giro: e.target.value })}
              className="mt-1 w-full rounded-xl border border-[#2d3b5e] bg-[#0b1120] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FBBC05]"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-bold text-slate-300">
              Especialidades, Certificaciones y Tope de Garantías (participan en la evaluación)
            </span>
            <input
              value={form.rubrosClaves}
              onChange={(e) => setForm({ ...form, rubrosClaves: e.target.value })}
              className="mt-1 w-full rounded-xl border border-[#2d3b5e] bg-[#0b1120] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FBBC05]"
            />
          </label>
        </div>
      </form>

      {/* PASO 2: DOCUMENTOS DEL PROVEEDOR CONVERTIDOS A LECTURA LIMPIA (MARKDOWN) */}
      <section className="rounded-3xl border border-[#283556] bg-[#11182d] p-6 text-white shadow-xl sm:p-7">
        <h2 className="text-xl font-extrabold text-white sm:text-2xl">
          2. Documentos de {form.razonSocial || "GeoSolve SpA"} · Lectura Limpia (PDF a Markdown)
        </h2>
        <p className="mt-1.5 text-sm text-slate-300">
          Sube los documentos de tu empresa (CV del equipo, certificados ISO/Partner, títulos, órdenes de compra previas). Se transforman automáticamente en texto limpio y ordenado para leerlos fácilmente y usarlos al evaluar licitaciones.
        </p>

        <div className="mt-5 rounded-2xl border border-[#263354] bg-[#0e1528] p-5">
          <div className="flex flex-wrap items-center gap-3">
            <div
              onClick={() => inputArchivoRef.current?.click()}
              className="flex min-w-[260px] flex-1 cursor-pointer items-center gap-3 rounded-2xl bg-white px-3 py-2.5 text-slate-900 shadow-xs"
            >
              <input
                ref={inputArchivoRef}
                type="file"
                accept=".pdf,.txt,.md,image/*"
                onChange={(e) => setArchivoSeleccionado(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              <span className="rounded-xl bg-[#dbeafe] px-4 py-2 text-xs font-extrabold text-[#1d4ed8] transition hover:bg-blue-200 sm:text-sm">
                Seleccionar archivo PDF
              </span>
              <span className="truncate text-xs font-semibold text-slate-700 sm:text-sm">
                {archivoSeleccionado ? archivoSeleccionado.name : "Elige un CV, certificado o título…"}
              </span>
            </div>

            <select
              value={categoriaDoc}
              onChange={(e) => setCategoriaDoc(e.target.value)}
              className="h-12 rounded-2xl border border-[#33446b] bg-[#161f38] px-4 text-sm font-semibold text-white outline-none focus:border-[#4285F4]"
            >
              <option value="cv">Currículum (CV)</option>
              <option value="certificado">Certificado Vigente</option>
              <option value="titulo">Título Profesional</option>
              <option value="experiencia">Experiencia / OC</option>
              <option value="curso">Curso / Diploma</option>
            </select>

            <button
              type="button"
              disabled={convirtiendo}
              onClick={() => void handleSubirYConvertir()}
              className="h-12 cursor-pointer rounded-full bg-[#4285F4] px-6 text-sm font-bold text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
            >
              {convirtiendo ? "Procesando…" : "Subir y Convertir a Lectura Limpia"}
            </button>
          </div>

          {/* Lista de antecedentes guardados del proveedor */}
          <div className="mt-5 grid gap-2.5 border-t border-[#223052] pt-4 md:grid-cols-2">
            {data.documentos.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#2a395e] bg-[#151f38] px-3.5 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <FileText className="h-4 w-4 shrink-0 text-[#FBBC05]" />
                  <span className="rounded bg-blue-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300 uppercase">
                    {doc.categoria}
                  </span>
                  <span className="truncate font-semibold text-white">{doc.nombre}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {doc.textoExtraido ? (
                    <button
                      type="button"
                      onClick={() =>
                        setDocEnLectura({
                          nombre: doc.nombre.replace(/\.[^.]+$/, "") + ".md",
                          markdown: doc.textoExtraido ?? "",
                        })
                      }
                      className="cursor-pointer rounded-lg bg-[#4285F4] px-2.5 py-1 text-[11px] font-bold text-white hover:brightness-110"
                    >
                      Leer limpio
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void eliminarDoc(doc.id)}
                    className="cursor-pointer rounded-lg border border-rose-400/40 px-2 py-1 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Vista de lectura limpia y ordenada */}
          {docEnLectura ? (
            <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <span className="text-[10px] font-extrabold text-[#34A853] uppercase">
                    VISTA DE LECTURA LIMPIA (MARKDOWN)
                  </span>
                  <p className="text-sm font-bold text-slate-900">{docEnLectura.nombre}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(docEnLectura.markdown);
                      push("Texto copiado");
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-200"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copiar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => descargarMd(docEnLectura.nombre, docEnLectura.markdown)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#34A853] px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Descargar .md</span>
                  </button>
                </div>
              </div>
              <div className="max-h-72 space-y-1 overflow-y-auto pr-2">
                {renderLecturaLimpiaMarkdown(docEnLectura.markdown)}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* PASO 3: CRUCE AUTOMÁTICO DEL PROVEEDOR CON BASES TÉCNICAS */}
      <section className="rounded-3xl border-2 border-[#24C1E0] bg-[#11182d] p-6 text-white shadow-xl sm:p-7">
        <h2 className="text-xl font-extrabold text-[#24C1E0] sm:text-2xl">
          3. Cruzar Antecedentes de {form.razonSocial || "GeoSolve SpA"} con Bases Técnicas
        </h2>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <select
            value={codigoCruce}
            onChange={(e) => {
              setCodigoCruce(e.target.value);
              void cargar(e.target.value);
            }}
            className="h-12 flex-1 rounded-2xl border-2 border-[#4285F4] bg-white px-4 text-sm font-semibold text-slate-900 outline-none"
          >
            {data.procesosResumen.map((p) => (
              <option key={p.codigo} value={p.codigo}>
                {p.codigo} · {p.nombre} ({formatClp(p.monto)})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={cruzando}
            onClick={() => void handleCruzarAntecedentes()}
            className="h-12 shrink-0 cursor-pointer rounded-full bg-[#34A853] px-7 text-sm font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
          >
            {cruzando ? "Cruzando…" : "Cruzar antecedentes"}
          </button>
        </div>

        {data.cruce ? (
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-[#2d3e66] bg-[#0e1528] p-4 text-center">
              <p className="text-xs font-bold text-slate-400 uppercase">Compatibilidad</p>
              <p className="mt-2 text-4xl font-extrabold text-[#34A853]">{data.cruce.puntaje}%</p>
              <p className="mt-1 text-xs font-bold text-white">Nivel {data.cruce.nivel}</p>
              <Link
                href={`/ficha/${encodeURIComponent(codigoCruce)}`}
                className="mt-3 inline-block text-xs font-bold text-[#24C1E0] underline"
              >
                Ver ficha {codigoCruce} →
              </Link>
            </div>

            <div className="rounded-2xl border border-emerald-500/30 bg-[#0e1528] p-4">
              <p className="text-xs font-bold text-emerald-300 uppercase">
                Requisitos cubiertos por el proveedor
              </p>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-slate-100">
                {data.cruce.fortalezas.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-amber-400/30 bg-[#0e1528] p-4">
              <p className="text-xs font-bold text-amber-300 uppercase">
                Puntos por respaldar
              </p>
              {data.cruce.brechas.length ? (
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-slate-100">
                  {data.cruce.brechas.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-emerald-200">
                  Todos los requisitos documentales están cubiertos.
                </p>
              )}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

export default function MiEmpresaPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Cargando Proveedor Usuario…" />}>
      <MiEmpresaInner />
    </Suspense>
  );
}
