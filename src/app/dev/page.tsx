"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Zap, Cloud, Search, ExternalLink, Clock, Sun, Moon, Monitor } from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import { useToast } from "@/components/ui";
import { formatClp, formatFechaHoraCl } from "@/lib/domain";
import type { ProcesoMp } from "@/db/schema";

type ThemeMode = "automatico" | "claro" | "oscuro";

const botonesTema: { modo: ThemeMode; Icon: typeof Sun; title: string }[] = [
  { modo: "automatico", Icon: Monitor, title: "Automático" },
  { modo: "claro", Icon: Sun, title: "Claro" },
  { modo: "oscuro", Icon: Moon, title: "Oscuro" },
];

export default function DevPage() {
  const { push } = useToast();
  const [loading, setLoading] = useState(true);
  const [procesos, setProcesos] = useState<ProcesoMp[]>([]);
  const [estadoCiclo, setEstadoCiclo] = useState<any>(null);
  const [q, setQ] = useState("");
  const [ejecutando, setEjecutando] = useState(false);
  const [tema, setTema] = useState<ThemeMode>("oscuro");
  const [mediaOscuro, setMediaOscuro] = useState(false);

  useEffect(() => {
    const savedTheme = localStorage.getItem("devTheme");
    if (savedTheme === "automatico" || savedTheme === "claro" || savedTheme === "oscuro") {
      setTema(savedTheme as ThemeMode);
    }
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setMediaOscuro(mq.matches);
    const handler = (e: MediaQueryListEvent) => setMediaOscuro(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const oscuro = tema === "claro" ? false : tema === "oscuro" ? true : mediaOscuro;

  useEffect(() => {
    document.documentElement.classList.toggle("dark", oscuro);
  }, [oscuro]);

  const seleccionarTema = useCallback((modo: ThemeMode) => {
    localStorage.setItem("devTheme", modo);
    setTema(modo);
  }, []);

  const T = oscuro
    ? {
        fondo: "bg-slate-950",
        texto: "text-slate-200",
        tarjeta: "bg-slate-900 border-slate-800",
        textoCard: "text-slate-400",
        sub: "text-slate-500",
        borde: "border-slate-800",
        input: "bg-slate-900 border-slate-800",
        thead: "bg-slate-800 text-slate-400",
        rowHover: "hover:bg-slate-800/50",
        divide: "divide-slate-800",
        pill: "bg-slate-800/50",
        iconaInactiva: "text-slate-400 hover:text-white",
        chipHover: "hover:bg-slate-800",
        btnNeutro: "bg-slate-800 hover:bg-slate-700 text-white",
        monto: "text-slate-300",
        link: "text-blue-400 hover:text-blue-300",
      }
    : {
        fondo: "bg-[#FAF7F0]",
        texto: "text-black",
        tarjeta: "bg-white border-stone-200",
        textoCard: "text-stone-500",
        sub: "text-stone-400",
        borde: "border-stone-200",
        input: "bg-white border-stone-300",
        thead: "bg-stone-100 text-stone-500",
        rowHover: "hover:bg-stone-50",
        divide: "divide-stone-200",
        pill: "bg-stone-100/70",
        iconaInactiva: "text-stone-500 hover:text-black",
        chipHover: "hover:bg-stone-100",
        btnNeutro: "bg-stone-100 hover:bg-stone-200 text-black",
        monto: "text-stone-800",
        link: "text-blue-700 hover:text-blue-600",
      };

  const loadData = useCallback(async () => {
    try {
      const [oppRes, stateRes] = await Promise.all([
        apiFetch<{ data: ProcesoMp[] }>("/api/oportunidades"),
        apiFetch<{ ok: boolean; estadoCiclo: any }>("/api/estado-ciclo"),
      ]);
      setProcesos(oppRes.data.slice(0, 20));
      setEstadoCiclo(stateRes.estadoCiclo);
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [push]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const ejecutarCicloLocal = async () => {
    setEjecutando(true);
    try {
      await apiFetch("/api/robots", {
        method: "POST",
        body: JSON.stringify({ accion: "ejecutar_ciclo_horario" }),
      });
      await loadData();
      push("Ciclo local completado");
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setEjecutando(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiFetch<{ data: ProcesoMp[] }>(`/api/oportunidades?q=${encodeURIComponent(q)}`);
      setProcesos(res.data.slice(0, 50));
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`p-6 max-w-5xl mx-auto font-sans ${T.fondo} ${T.texto} min-h-screen`}>
      <header className={`flex justify-between items-center mb-8 border-b ${T.borde} pb-4`}>
        <h1 className="text-xl font-bold flex items-center gap-2">
          <Zap className="text-yellow-400 h-5 w-5" />
          Radar Mercado Público <span className={`${T.sub} font-normal`}>Dev Mode</span>
        </h1>
        <div className="flex items-center gap-2">
          <div className={`flex items-center gap-1 ${T.pill} rounded-full p-1`}>
            {botonesTema.map(({ modo, Icon, title }) => (
              <button
                key={modo}
                onClick={() => seleccionarTema(modo)}
                className={`p-2 rounded-full transition-all ${tema === modo ? "bg-cyan-400 text-slate-950" : T.iconaInactiva}`}
                title={title}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
          <button
            onClick={() => void loadData()}
            className={`p-2 ${T.chipHover} rounded-full transition-colors`}
            title="Refrescar"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      {/* Estado del Ciclo */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
        <div className={`${T.tarjeta} p-4 rounded-lg`}>
          <h2 className={`text-xs font-bold ${T.sub} uppercase tracking-wider mb-3`}>Estado del Ciclo</h2>
          {estadoCiclo ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${estadoCiclo.modoActivo === 'nube' ? 'bg-purple-500' : 'bg-green-500'}`} />
                <span className="font-bold text-sm">Modo: {estadoCiclo.modoActivo || 'Desconocido'}</span>
              </div>
              <p className={`text-xs ${T.textoCard}`}>{estadoCiclo.detalleNube}</p>
              {estadoCiclo.ultimoCiclo && (
                <div className={`text-[10px] ${T.sub} flex items-center gap-1 mt-1`}>
                  <Clock className="h-3 w-3" />
                  {formatFechaHoraCl(estadoCiclo.ultimoCiclo.ejecutadoEn)}
                </div>
              )}
            </div>
          ) : (
            <p className={`text-xs ${T.sub} italic`}>Cargando estado...</p>
          )}
        </div>

        <div className={`${T.tarjeta} p-4 rounded-lg flex items-center gap-3`}>
          <button
            onClick={() => void ejecutarCicloLocal()}
            disabled={ejecutando}
            className="flex-1 bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white font-bold py-2 px-4 rounded text-sm transition-colors flex items-center justify-center gap-2"
          >
            <Zap className={`h-4 w-4 ${ejecutando ? 'animate-pulse' : ''}`} />
            {ejecutando ? 'Ejecutando...' : 'Forzar Ciclo Local'}
          </button>
          <button
            onClick={() => void loadData()}
            className={`${T.btnNeutro} font-bold py-2 px-4 rounded text-sm transition-colors flex items-center justify-center gap-2`}
          >
            <Cloud className="h-4 w-4" />
            Estado Nube
          </button>
        </div>
      </section>

      {/* Buscador Simple */}
      <section className="mb-6">
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className={`absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 ${T.sub}`} />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar por código o nombre..."
              className={`w-full ${T.input} rounded py-2 pl-10 pr-4 text-sm focus:outline-none focus:border-blue-500`}
            />
          </div>
          <button type="submit" className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded text-sm font-bold">
            Buscar
          </button>
        </form>
      </section>

      {/* Tabla Minimalista */}
      <section className={`${T.tarjeta} rounded-lg overflow-hidden`}>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className={`${T.thead} font-bold uppercase tracking-tighter`}>
              <th className="px-4 py-2">Código</th>
              <th className="px-4 py-2">Nombre / Organismo</th>
              <th className="px-4 py-2 text-right">Monto</th>
              <th className="px-4 py-2 text-right">Acción</th>
            </tr>
          </thead>
          <tbody className={`divide-y ${T.divide}`}>
            {procesos.length === 0 ? (
              <tr>
                <td colSpan={4} className={`px-4 py-8 text-center ${T.sub}`}>
                  {loading ? 'Cargando datos...' : 'No se encontraron resultados'}
                </td>
              </tr>
            ) : (
              procesos.map((p) => (
                <tr key={p.id} className={`${T.rowHover} transition-colors`}>
                  <td className={`px-4 py-3 font-mono ${T.link} font-medium`}>{p.codigo}</td>
                  <td className="px-4 py-3">
                    <div className="font-bold line-clamp-1">{p.nombre}</div>
                    <div className={`text-[10px] ${T.sub} line-clamp-1`}>{p.comprador}</div>
                  </td>
                  <td className={`px-4 py-3 text-right font-bold ${T.monto}`}>
                    {formatClp(p.monto, p.moneda)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <a
                      href={`/ficha/${p.codigo}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1 ${T.link}`}
                    >
                      Ver <ExternalLink className="h-3 w-3" />
                    </a>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <footer className={`mt-8 text-center text-[10px] ${T.sub}`}>
        Radar Mercado Público V6 · Entorno de Desarrollo Minimalista
      </footer>
    </div>
  );
}
