"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, errorMessage } from "@/lib/client";
import type { EstadoRespaldoV4 } from "@/lib/backup-v4";
import { LoadingBlock, useToast } from "@/components/ui";

type CopiaPayload = {
  estado: EstadoRespaldoV4;
  archivos: Array<{ ruta: string; bytes: number }>;
  bloqueUnico: string;
};

type ImportadosPayload = {
  carpetaServidor: string;
  totalArchivos: number;
  archivos: Array<{ ruta: string; bytes: number }>;
};

export default function CopiaV4Page() {
  const { push } = useToast();
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const zipFilesInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const [data, setData] = useState<CopiaPayload | null>(null);
  const [importados, setImportados] = useState<ImportadosPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [descargandoZip, setDescargandoZip] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [restaurando, setRestaurando] = useState(false);
  const [subiendoMac, setSubiendoMac] = useState(false);
  const [progresoTexto, setProgresoTexto] = useState<string | null>(null);
  const [ghToken, setGhToken] = useState("");
  const [ghRepo, setGhRepo] = useState("radar-mercado-publico-v6");
  const [subiendoGh, setSubiendoGh] = useState(false);
  const [revisandoGh, setRevisandoGh] = useState(false);
  const [ghUrlExito, setGhUrlExito] = useState<string | null>(null);
  const [ghDiagnostico, setGhDiagnostico] = useState<string | null>(null);

  async function handleRevisarGitHub() {
    setRevisandoGh(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        url: string;
        diagnostico: string;
      }>("/api/github-push", {
        method: "POST",
        body: JSON.stringify({ accion: "revisar", repo: ghRepo, token: ghToken }),
      });
      setGhDiagnostico(res.diagnostico);
      push("Revisión de GitHub completada");
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setRevisandoGh(false);
    }
  }

  async function handlePublicarEnGitHub(e: React.FormEvent) {
    e.preventDefault();
    setSubiendoGh(true);
    try {
      const res = await apiFetch<{ ok: boolean; url: string; archivosSubidos: number }>(
        "/api/github-push",
        {
          method: "POST",
          body: JSON.stringify({ accion: "subir", repo: ghRepo, token: ghToken }),
        },
      );
      setGhToken("");
      setGhUrlExito(res.url);
      setGhDiagnostico(null);
      push(`¡Publicado en GitHub! (${res.archivosSubidos} archivos subidos)`);
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setSubiendoGh(false);
    }
  }

  const setFolderAttrs = useCallback((el: HTMLInputElement | null) => {
    folderInputRef.current = el;
    if (el) {
      el.setAttribute("webkitdirectory", "");
      el.setAttribute("directory", "");
    }
  }, []);

  const cargar = useCallback(async () => {
    try {
      const [resCopia, resImp] = await Promise.all([
        apiFetch<{ data: CopiaPayload }>("/api/copia?formato=json"),
        apiFetch<{ data: ImportadosPayload }>("/api/importar-version"),
      ]);
      setData(resCopia.data);
      setImportados(resImp.data);
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [push]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function subirListaArchivosMac(fileList: FileList | File[]) {
    const rawArr = Array.from(fileList);
    if (rawArr.length === 0) return;

    // Filtramos node_modules, .next y .git en el navegador para que suba en 1-2 segundos
    const filtrados = rawArr.filter((f) => {
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      return (
        !rel.includes("/node_modules/") &&
        !rel.startsWith("node_modules/") &&
        !rel.includes("/.next/") &&
        !rel.startsWith(".next/") &&
        !rel.includes("/.git/") &&
        !rel.includes("__MACOSX")
      );
    });

    if (filtrados.length === 0) {
      push("No se encontraron archivos útiles fuera de node_modules/.next", "error");
      return;
    }

    setSubiendoMac(true);
    try {
      const BATCH_SIZE = 20;
      let subidosAcum = 0;

      for (let i = 0; i < filtrados.length; i += BATCH_SIZE) {
        const chunk = filtrados.slice(i, i + BATCH_SIZE);
        const fd = new FormData();
        fd.append("lote", "mac-upload");
        for (const file of chunk) {
          const rel =
            (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
          fd.append("files", file);
          fd.append("paths", rel);
        }
        setProgresoTexto(
          `Subiendo ${Math.min(filtrados.length, i + chunk.length)} de ${filtrados.length} archivos al servidor…`,
        );
        await apiFetch("/api/importar-version", {
          method: "POST",
          body: fd,
        });
        subidosAcum += chunk.length;
      }

      const freshImp = await apiFetch<{ data: ImportadosPayload }>("/api/importar-version");
      setImportados(freshImp.data);
      setProgresoTexto(null);
      push(
        `¡Listo! ${subidosAcum} archivo(s) recibidos en /app/versiones-mac. Avísame en el chat para montarlos.`,
      );
    } catch (err) {
      setProgresoTexto(null);
      push(errorMessage(err), "error");
    } finally {
      setSubiendoMac(false);
    }
  }

  async function handleCopiarTodoAlPortapapeles() {
    if (!data) return;
    const promptTraspaso = `Continuar Radar de Oportunidades CRM basado en mercado-público-chile · radar & postulaciones V3, V4 y V5. Existe copia en /app/APP V4/datos/radar. No reconstruir el starter ni sustituir el diseño. Implementar primero respaldo descargable /api/copia y conservar todos los avances (${data.estado.totalArchivos} archivos):\n\n${data.bloqueUnico}`;

    try {
      await navigator.clipboard.writeText(promptTraspaso);
      setCopiado(true);
      push(`Copiados ${data.estado.totalArchivos} archivos al portapapeles`);
      window.setTimeout(() => setCopiado(false), 4000);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = promptTraspaso;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopiado(true);
      push("Código completo copiado al portapapeles");
    }
  }

  async function handleDescargarZipEnSesion() {
    setDescargandoZip(true);
    try {
      const res = await fetch("/api/copia", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "radar-oportunidades-V6-mac.zip";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      push("Versión V6 (radar-oportunidades-V6-mac.zip) descargada en tu Mac");
    } catch (err) {
      push(
        `Usa «Copiar todo el código» si tu navegador bloquea descargas: ${errorMessage(err)}`,
        "error",
      );
    } finally {
      setDescargandoZip(false);
    }
  }

  async function handleDescargarDatosJson() {
    try {
      const res = await fetch("/api/copia?formato=db", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "radar-oportunidades-db.json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      push("Base de datos radar-oportunidades-db.json descargada");
    } catch (err) {
      push(errorMessage(err), "error");
    }
  }

  async function handleRestaurarJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestaurando(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiFetch<{
        resultado: { procesosRestaurados: number; documentosRestaurados: number };
      }>("/api/copia", {
        method: "PUT",
        body: fd,
      });
      push(
        `Restaurado: ${res.resultado.procesosRestaurados} procesos y ${res.resultado.documentosRestaurados} documentos nuevos`,
      );
      await cargar();
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setRestaurando(false);
      e.target.value = "";
    }
  }

  async function handleForzarSync() {
    setSincronizando(true);
    try {
      await apiFetch("/api/copia", { method: "POST" });
      await cargar();
      push("Espejo sincronizado en /app/APP V4/datos/radar y /app/APP V5");
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setSincronizando(false);
    }
  }

  if (loading || !data) {
    return <LoadingBlock label="Cargando centro de versiones V3 · V4 · V5…" />;
  }

  const { estado, archivos } = data;

  return (
    <div className="space-y-6">
      {/* SUBIDA AUTOMÁTICA EN 1 CLIC A GITHUB (Sin Terminal) */}
      <section className="rounded-3xl border-2 border-[#34A853] bg-[#111b30] p-6 text-white shadow-xl sm:p-7">
        <p className="text-xs font-extrabold tracking-wider text-[#86efac] uppercase">
          PUBLICACIÓN AUTOMÁTICA EN GITHUB (SIN TERMINAL)
        </p>
        <h2 className="mt-1.5 text-xl font-extrabold text-white sm:text-2xl">
          Subir Versión V6 Completa a `moyasotoradarcm-oss/radar-mercado-publico-v6`
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
          Pega aquí un Token personal temporal de GitHub (nunca tu contraseña; no se guarda en disco ni en base de datos) y pulsa el botón verde: el servidor creará el repositorio público y subirá todo por ti en 3 segundos.
        </p>

        <form
          onSubmit={(e) => void handlePublicarEnGitHub(e)}
          className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center"
        >
          <input
            type="password"
            value={ghToken}
            onChange={(e) => setGhToken(e.target.value)}
            placeholder="Pega aquí tu código secreto de GitHub (github_pat_...)"
            className="h-11 flex-1 rounded-xl bg-white px-4 text-sm font-medium text-slate-900 outline-none focus:ring-2 focus:ring-[#34A853]"
          />
          <input
            value={ghRepo}
            onChange={(e) => setGhRepo(e.target.value)}
            placeholder="radar-mercado-publico-v6"
            className="h-11 w-full rounded-xl border border-slate-700 bg-[#0b1120] px-3.5 text-xs font-mono font-bold text-white lg:w-56"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={revisandoGh}
              onClick={() => void handleRevisarGitHub()}
              className="h-11 shrink-0 cursor-pointer rounded-xl bg-[#4285F4] px-4 text-xs font-extrabold text-white shadow transition hover:brightness-110 disabled:opacity-60"
            >
              {revisandoGh ? "Revisando…" : "🔍 Revisar repositorio"}
            </button>
            <button
              type="submit"
              disabled={subiendoGh}
              className="h-11 shrink-0 cursor-pointer rounded-xl bg-[#34A853] px-5 text-xs font-extrabold text-white shadow transition hover:brightness-110 disabled:opacity-60"
            >
              {subiendoGh ? "Subiendo…" : "🚀 Subir todo a GitHub"}
            </button>
          </div>
        </form>

        {ghDiagnostico ? (
          <p className="mt-3 rounded-xl border border-blue-400/40 bg-blue-500/15 px-4 py-2.5 text-xs font-bold text-sky-200">
            📋 Diagnóstico GitHub: {ghDiagnostico}
          </p>
        ) : null}

        {ghUrlExito ? (
          <p className="mt-3 rounded-xl bg-[#34A853]/20 px-4 py-2.5 text-xs font-bold text-[#86efac]">
            ✓ ¡Repositorio publicado con éxito!:{" "}
            <a href={ghUrlExito} target="_blank" rel="noopener noreferrer" className="underline">
              {ghUrlExito}
            </a>
          </p>
        ) : null}
      </section>

      {/* BLOQUE NUEVO PRIORITARIO: SUBIR VERSIONES REALES DESDE EL MAC DEL USUARIO */}
      <section
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void subirListaArchivosMac(e.dataTransfer.files);
        }}
        className="rounded-3xl border-2 border-dashed border-[#facc15] bg-[#19223a] p-6 sm:p-7"
      >
        <p className="text-xs font-bold tracking-[0.16em] text-[#fde047] uppercase">
          IMPORTAR TUS VERSIONES LOCALES DESDE TU MAC AL SERVIDOR
        </p>
        <h1 className="mt-1.5 text-xl font-bold text-white sm:text-2xl">
          Subir `resuming-radar-oportunidades-crm V5 / V4`, `mercado-público-chile---radar-&-postulacionesV3` o `backup-radar-v3-20261125-0107`
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-slate-200 sm:text-sm">
          Como el contenedor en la nube no tiene permiso para leer el disco de tu Mac directamente, selecciona aquí tu carpeta o `.zip` / `.json`. Se guardará íntegro en{" "}
          <code className="rounded bg-black/40 px-2 py-0.5 font-mono text-amber-300">
            /app/versiones-mac/
          </code>{" "}
          (ignorando `node_modules` automáticamente) para montar exactamente tu versión original sin perder nada.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            ref={setFolderAttrs}
            type="file"
            multiple
            onChange={(e) => {
              if (e.target.files) void subirListaArchivosMac(e.target.files);
              e.target.value = "";
            }}
            className="hidden"
          />
          <button
            type="button"
            disabled={subiendoMac}
            onClick={() => folderInputRef.current?.click()}
            className="rounded-full bg-[#eab308] px-5 py-3 text-xs font-bold text-slate-950 shadow transition hover:brightness-110 disabled:opacity-60 sm:text-sm"
          >
            📁 Seleccionar Carpeta desde tu Mac (V5 / V4 / V3)
          </button>

          <input
            ref={zipFilesInputRef}
            type="file"
            multiple
            accept=".zip,.json,.sql,.md,.ts,.tsx,.css"
            onChange={(e) => {
              if (e.target.files) void subirListaArchivosMac(e.target.files);
              e.target.value = "";
            }}
            className="hidden"
          />
          <button
            type="button"
            disabled={subiendoMac}
            onClick={() => zipFilesInputRef.current?.click()}
            className="rounded-full bg-[#3b82f6] px-5 py-3 text-xs font-bold text-white shadow transition hover:bg-[#2563eb] disabled:opacity-60 sm:text-sm"
          >
            📦 Subir archivo .ZIP / JSON (`backup-radar-v3-20261125-0107`)
          </button>
        </div>

        {progresoTexto ? (
          <p className="mt-3 text-xs font-bold text-emerald-300">{progresoTexto}</p>
        ) : null}

        {importados && importados.totalArchivos > 0 ? (
          <div className="mt-4 rounded-2xl border border-emerald-400/40 bg-[#121a2f] p-4">
            <p className="text-xs font-bold text-emerald-300">
              ✓ {importados.totalArchivos} archivo(s) de tu Mac ya recibidos en{" "}
              <code>{importados.carpetaServidor}</code> — escríbeme «Ya subí la versión» en el chat para aplicarla de inmediato:
            </p>
            <div className="mt-2 max-h-40 overflow-y-auto grid gap-1.5 sm:grid-cols-2">
              {importados.archivos.slice(0, 40).map((f) => (
                <div
                  key={f.ruta}
                  className="truncate rounded bg-[#19223a] px-2.5 py-1 font-mono text-[11px] text-slate-200"
                >
                  {f.ruta} ({Math.max(1, Math.round(f.bytes / 1024))} KB)
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {/* BLOQUE 2: RESPALDO EN TIEMPO REAL ACTUAL */}
      <section className="tornasol-card p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 px-3.5 py-1 text-xs font-bold text-emerald-300">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            ESPEJO EN TIEMPO REAL ACTIVO (/api/copia)
          </span>
          <span className="font-mono text-xs text-slate-300">
            Última escritura: {new Date(estado.actualizadoEn).toLocaleString("es-CL")}
          </span>
        </div>

        <h2 className="mt-3 text-xl font-bold text-white sm:text-2xl">
          Descargar Versión V6 para tu Mac (`/api/copia` · APP V6)
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
          Sincronizado en{" "}
          <code className="rounded bg-black/40 px-2 py-0.5 font-mono text-emerald-300">
            {estado.rutaDatosRadar}
          </code>{" "}
          y{" "}
          <code className="rounded bg-black/40 px-2 py-0.5 font-mono text-amber-300">
            {estado.carpetaV5}
          </code>
          .
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void handleDescargarZipEnSesion()}
            disabled={descargandoZip}
            className="rounded-full bg-[#3b82f6] px-5 py-2.5 text-xs font-bold text-white shadow transition hover:bg-[#2563eb] disabled:opacity-60 sm:text-sm"
          >
            {descargandoZip
              ? "Preparando ZIP…"
              : `⬇ Descargar /api/copia (.zip · ${Math.max(1, Math.round(estado.zipBytes / 1024))} KB)`}
          </button>

          <button
            type="button"
            onClick={() => void handleCopiarTodoAlPortapapeles()}
            className="rounded-full bg-[#eab308] px-5 py-2.5 text-xs font-bold text-slate-950 shadow transition hover:brightness-110 sm:text-sm"
          >
            {copiado
              ? "✓ ¡Código copiado!"
              : `📋 Copiar todo el código (${estado.totalArchivos} archivos)`}
          </button>

          <button
            type="button"
            onClick={() => void handleDescargarDatosJson()}
            className="rounded-full border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
          >
            🗄 Bajar radar-oportunidades-db.json
          </button>

          <input
            ref={restoreInputRef}
            type="file"
            accept=".json"
            onChange={(e) => void handleRestaurarJson(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => restoreInputRef.current?.click()}
            disabled={restaurando}
            className="rounded-full border border-purple-400/50 bg-purple-500/15 px-4 py-2.5 text-xs font-bold text-purple-200 hover:bg-purple-500/25"
          >
            {restaurando ? "Restaurando…" : "⬆ Restaurar BD desde .json"}
          </button>

          <button
            type="button"
            onClick={() => void handleForzarSync()}
            disabled={sincronizando}
            className="rounded-full border border-emerald-400/50 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
          >
            {sincronizando ? "Sincronizando…" : "↻ Sincronizar ahora"}
          </button>
        </div>
      </section>

      <section className="white-sheet p-6">
        <h3 className="text-base font-bold text-slate-900">
          Archivos actuales del servidor ({archivos.length})
        </h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {archivos.map((a) => (
            <div
              key={a.ruta}
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            >
              <span className="truncate font-mono font-semibold text-slate-800">{a.ruta}</span>
              <span className="ml-2 shrink-0 text-slate-500">
                {(a.bytes / 1024).toFixed(1)} KB
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
