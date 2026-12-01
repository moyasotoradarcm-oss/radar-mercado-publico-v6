"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Cpu,
  DollarSign,
  Download,
  FileText,
  FolderOpen,
  LifeBuoy,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import { ETAPAS_RADAR, clpAUfTexto, formatClp } from "@/lib/domain";
import type {
  CrmPreferenciasRow,
  CrmRegistroRow,
  CuentaOrganismoRow,
  EspoLeadRow,
  ProcesoMp,
} from "@/db/schema";
import { LoadingBlock, useToast } from "@/components/ui";

type CrmPayload = {
  config: {
    id: number;
    baseUrl: string | null;
    apiKeyConfigurada: boolean;
    apiKeyMasked: string;
    sincronizacionActiva: boolean;
  } | null;
  preferencias: CrmPreferenciasRow;
  leads: EspoLeadRow[];
  seguimiento: ProcesoMp[];
  cuentas: CuentaOrganismoRow[];
  documentos: Array<{
    id: number;
    nombre: string;
    categoria: string;
    tamanoBytes: number;
    profesional: string | null;
  }>;
  registros: CrmRegistroRow[];
  sincronizadasEmbudo: number;
  totalEmbudo: number;
};

type VistaCrm =
  | "oportunidades"
  | "cuentas"
  | "contactos"
  | "prospectos"
  | "correos"
  | "calendario"
  | "reuniones"
  | "llamadas"
  | "tareas"
  | "casos"
  | "conocimiento"
  | "documentos"
  | "cotizaciones"
  | "preferencias"
  | "debian13";

export default function CrmRadarPage() {
  const { push } = useToast();
  const [data, setData] = useState<CrmPayload | null>(null);
  const [vista, setVista] = useState<VistaCrm>("oportunidades");
  const [busqueda, setBusqueda] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Estado editable de Preferencias Chile (es_CL · CLP y UF, sin Euro)
  const [prefsForm, setPrefsForm] = useState({
    idioma: "es_CL",
    zonaHoraria: "America/Santiago",
    primerDiaSemana: "Lunes",
    formatoFecha: "DD/MM/YYYY",
    formatoHora: "HH:mm",
    monedaPredeterminada: "CLP",
    valorUfClp: 38450,
    separadorMiles: ".",
    separadorDecimal: ",",
    servidorLanHost: "http://192.168.1.50:3000",
    perfilHardware: "Debian 13 · Intel Core i3 · 4GB RAM · 128GB SSD",
  });

  // Formulario rápido universal para agregar ítems en Oportunidades o en cualquier servicio
  const [nuevoTitulo, setNuevoTitulo] = useState("");
  const [nuevoOrganismo, setNuevoOrganismo] = useState("");
  const [nuevoSubtitulo, setNuevoSubtitulo] = useState("");
  const [nuevaMoneda, setNuevaMoneda] = useState<"CLP" | "UF" | "USD">("CLP");
  const [nuevoMonto, setNuevoMonto] = useState("15000000");

  const cargar = useCallback(async () => {
    try {
      const res = await apiFetch<{ data: CrmPayload }>("/api/espocrm");
      setData(res.data);
      const p = res.data.preferencias;
      if (p) {
        setPrefsForm({
          idioma: p.idioma || "es_CL",
          zonaHoraria: p.zonaHoraria || "America/Santiago",
          primerDiaSemana: p.primerDiaSemana || "Lunes",
          formatoFecha: p.formatoFecha || "DD/MM/YYYY",
          formatoHora: p.formatoHora || "HH:mm",
          monedaPredeterminada: p.monedaPredeterminada || "CLP",
          valorUfClp: p.valorUfClp || 38450,
          separadorMiles: p.separadorMiles || ".",
          separadorDecimal: p.separadorDecimal || ",",
          servidorLanHost: p.servidorLanHost || "http://192.168.1.50:3000",
          perfilHardware:
            p.perfilHardware || "Debian 13 · Intel Core i3 · 4GB RAM · 128GB SSD",
        });
      }
    } catch (err) {
      push(errorMessage(err), "error");
    }
  }, [push]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function guardarPreferencias(e: React.FormEvent) {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      const res = await apiFetch<{ data: CrmPayload; estadoConexion: string }>("/api/espocrm", {
        method: "POST",
        body: JSON.stringify({
          accion: "guardar_preferencias",
          ...prefsForm,
        }),
      });
      setData(res.data);
      push(res.estadoConexion);
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setSavingPrefs(false);
    }
  }

  async function sincronizarAhora() {
    setSyncing(true);
    try {
      const res = await apiFetch<{ data: CrmPayload; estadoConexion: string }>("/api/espocrm", {
        method: "POST",
        body: JSON.stringify({ accion: "sincronizar_embudo" }),
      });
      setData(res.data);
      push(res.estadoConexion);
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setSyncing(false);
    }
  }

  async function crearItemActual(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevoTitulo.trim()) return;
    try {
      if (vista === "oportunidades" || vista === "prospectos") {
        const res = await apiFetch<{ data: CrmPayload }>("/api/espocrm", {
          method: "POST",
          body: JSON.stringify({
            accion: "crear_lead",
            nombre: nuevoTitulo,
            organismo: nuevoOrganismo || "Cliente / Organismo",
            moneda: nuevaMoneda,
            montoClp: Number(nuevoMonto) || 0,
            etapa: vista === "prospectos" ? "Interés" : "Preparando",
          }),
        });
        setData(res.data);
      } else {
        const res = await apiFetch<{ data: CrmPayload }>("/api/espocrm", {
          method: "POST",
          body: JSON.stringify({
            accion: "crear_registro_modulo",
            modulo: vista,
            titulo: nuevoTitulo,
            subtitulo: nuevoSubtitulo,
            organismo: nuevoOrganismo || "Cliente / Organismo",
            moneda: nuevaMoneda,
            monto: Number(nuevoMonto) || 0,
          }),
        });
        setData(res.data);
      }
      setNuevoTitulo("");
      setNuevoOrganismo("");
      setNuevoSubtitulo("");
      push("Registro guardado en CRM Radar");
    } catch (err) {
      push(errorMessage(err), "error");
    }
  }

  async function toggleCheckRegistro(id: number) {
    const res = await apiFetch<{ data: CrmPayload }>("/api/espocrm", {
      method: "POST",
      body: JSON.stringify({ accion: "toggle_completado", id }),
    });
    setData(res.data);
  }

  async function eliminarRegistro(id: number) {
    const res = await apiFetch<{ data: CrmPayload }>("/api/espocrm", {
      method: "POST",
      body: JSON.stringify({ accion: "eliminar_registro_modulo", id }),
    });
    setData(res.data);
    push("Registro eliminado");
  }

  const valorUf = prefsForm.valorUfClp || 38450;

  const registrosFiltrados = useMemo(() => {
    if (!data) return [];
    const q = busqueda.trim().toLowerCase();
    return data.registros
      .filter((r) => r.modulo === vista)
      .filter((r) =>
        !q
          ? true
          : `${r.titulo} ${r.subtitulo ?? ""} ${r.organismo ?? ""} ${r.detalle ?? ""}`
              .toLowerCase()
              .includes(q),
      );
  }, [data, vista, busqueda]);

  if (!data) return <LoadingBlock label="Cargando suite CRM Radar (es_CL · CLP / UF)…" />;

  const totalPipelineClp = data.leads.reduce((s, l) => s + (l.montoClp || 0), 0);

  const MENU_SECCIONES: Array<{
    grupo: string;
    items: Array<{ id: VistaCrm; label: string; color: string; icon: typeof Users; count?: number }>;
  }> = [
    {
      grupo: "Comercial",
      items: [
        { id: "oportunidades", label: "Oportunidades", color: "#34A853", icon: DollarSign, count: data.leads.length },
        { id: "cuentas", label: "Cuentas", color: "#FBBC05", icon: Building2, count: data.cuentas.length },
        { id: "contactos", label: "Contactos", color: "#4285F4", icon: Users, count: data.registros.filter((r) => r.modulo === "contactos").length },
        { id: "prospectos", label: "Prospectos (Leads)", color: "#A142F4", icon: Sparkles, count: data.leads.filter((l) => l.etapa === "Interés").length },
      ],
    },
    {
      grupo: "Actividades",
      items: [
        { id: "correos", label: "Correos", color: "#EA4335", icon: Mail, count: data.registros.filter((r) => r.modulo === "correos").length },
        { id: "calendario", label: "Calendario", color: "#FA903E", icon: Calendar, count: data.seguimiento.length },
        { id: "reuniones", label: "Reuniones", color: "#4285F4", icon: Video, count: data.registros.filter((r) => r.modulo === "reuniones").length },
        { id: "llamadas", label: "Llamadas", color: "#34A853", icon: Phone, count: data.registros.filter((r) => r.modulo === "llamadas").length },
        { id: "tareas", label: "Tareas", color: "#FBBC05", icon: CheckSquare, count: data.registros.filter((r) => r.modulo === "tareas").length },
      ],
    },
    {
      grupo: "Soporte",
      items: [
        { id: "casos", label: "Casos", color: "#24C1E0", icon: LifeBuoy, count: data.registros.filter((r) => r.modulo === "casos").length },
        { id: "conocimiento", label: "Base de Conocimiento", color: "#A142F4", icon: BookOpen, count: data.registros.filter((r) => r.modulo === "conocimiento").length },
      ],
    },
    {
      grupo: "Negocios",
      items: [
        { id: "documentos", label: "Documentos", color: "#FBBC05", icon: FolderOpen, count: data.documentos.length },
        { id: "cotizaciones", label: "Ventas y Compras", color: "#34A853", icon: ShoppingBag, count: data.registros.filter((r) => r.modulo === "cotizaciones").length },
      ],
    },
    {
      grupo: "Configuración Chile & Red",
      items: [
        { id: "preferencias", label: "Preferencias (es_CL · CLP/UF)", color: "#4285F4", icon: Settings },
        { id: "debian13", label: "Servidor Debian 13 (i3 · 4GB)", color: "#34A853", icon: Cpu },
      ],
    },
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#14171c] text-slate-100 shadow-2xl">
      {/* Barra Superior Propia de CRM Radar (SIN logo EspoCRM) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#1c2026] px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#34A853] font-black text-white shadow">
            CR
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-extrabold text-white">
                CRM Radar · Gestión Comercial Chile
              </span>
              <span className="rounded-full bg-[#34A853]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#86efac]">
                ✓ 100% Configurado · es_CL · CLP &amp; UF
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Valor UF activo: <strong>${valorUf.toLocaleString("es-CL")} CLP</strong> · Zona:{" "}
              {prefsForm.zonaHoraria} · Servidor LAN optimizado para 4 GB RAM
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar en CRM Radar..."
              className="h-9 w-52 rounded-lg border border-slate-700 bg-[#111418] pr-3 pl-8 text-xs text-white outline-none focus:border-[#4285F4]"
            />
          </div>

          <button
            type="button"
            disabled={syncing}
            onClick={() => void sincronizarAhora()}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#34A853] px-3.5 text-xs font-extrabold text-white shadow hover:brightness-110 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            <span>Sincronizar ({data.sincronizadasEmbudo}/{data.totalEmbudo})</span>
          </button>

          <button
            type="button"
            onClick={() => setVista("preferencias")}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-[#252a32] px-3 text-xs font-bold text-slate-200 hover:border-[#4285F4]"
          >
            <Settings className="h-3.5 w-3.5 text-[#4285F4]" />
            <span>es_CL · CLP / UF</span>
          </button>
        </div>
      </div>

      {/* Cuerpo Principal: Menú Lateral en Español-Chile + Panel Central */}
      <div className="grid grid-cols-1 lg:grid-cols-[245px_minmax(0,1fr)]">
        {/* Menú de todos los servicios del CRM (Sin marca EspoCRM) */}
        <aside className="border-b border-slate-800 bg-[#181c22] p-3.5 lg:border-r lg:border-b-0">
          <div className="space-y-4">
            {MENU_SECCIONES.map((sec) => (
              <div key={sec.grupo}>
                <p className="px-2.5 text-[10px] font-extrabold tracking-wider text-slate-500 uppercase">
                  {sec.grupo}
                </p>
                <div className="mt-1.5 space-y-1">
                  {sec.items.map((it) => {
                    const IconC = it.icon;
                    const activo = vista === it.id;
                    return (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => setVista(it.id)}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-bold transition ${
                          activo
                            ? "bg-[#28303d] text-white shadow-xs"
                            : "text-slate-300 hover:bg-[#212731] hover:text-white"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <IconC className="h-4 w-4 shrink-0" style={{ color: it.color }} />
                          <span className="truncate">{it.label}</span>
                        </span>
                        {typeof it.count === "number" ? (
                          <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                            {it.count}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Área de Trabajo del Servicio Seleccionado */}
        <div className="min-h-[580px] bg-[#14171c] p-5 sm:p-6">
          {/* VISTA PREFERENCIAS CHILE (es_CL · CLP y UF, SIN EURO) */}
          {vista === "preferencias" ? (
            <form onSubmit={(e) => void guardarPreferencias(e)} className="max-w-2xl space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-white">
                    Preferencias Regionales y Monedas Chile
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Configurado en Español (Chile), zona America/Santiago y monedas CLP + UF (Euro eliminado).
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={savingPrefs}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#4285F4] px-5 py-2 text-xs font-extrabold text-white shadow hover:brightness-110"
                >
                  <Save className="h-4 w-4" />
                  <span>{savingPrefs ? "Guardando…" : "Guardar Preferencias"}</span>
                </button>
              </div>

              <div className="space-y-4 rounded-xl border border-slate-800 bg-[#1c2026] p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block sm:col-span-2">
                    <span className="text-xs font-bold text-slate-400">Idioma del Sistema</span>
                    <select
                      value={prefsForm.idioma}
                      onChange={(e) => setPrefsForm({ ...prefsForm, idioma: e.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#111418] px-3.5 py-2.5 text-sm font-semibold text-white"
                    >
                      <option value="es_CL">Predeterminado · Español (Chile) — es_CL</option>
                      <option value="es_ES">Español (Latinoamérica)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-400">Zona Horaria</span>
                    <select
                      value={prefsForm.zonaHoraria}
                      onChange={(e) => setPrefsForm({ ...prefsForm, zonaHoraria: e.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#111418] px-3.5 py-2.5 text-sm font-semibold text-white"
                    >
                      <option value="America/Santiago">America / Santiago (Chile Continental)</option>
                      <option value="America/Punta_Arenas">America / Punta Arenas (Magallanes)</option>
                      <option value="Pacific/Easter">Pacific / Easter (Rapa Nui)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-400">Primer Día de la Semana</span>
                    <select
                      value={prefsForm.primerDiaSemana}
                      onChange={(e) =>
                        setPrefsForm({ ...prefsForm, primerDiaSemana: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#111418] px-3.5 py-2.5 text-sm font-semibold text-white"
                    >
                      <option value="Lunes">Lunes</option>
                      <option value="Domingo">Domingo</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-400">Formato de Fecha</span>
                    <select
                      value={prefsForm.formatoFecha}
                      onChange={(e) => setPrefsForm({ ...prefsForm, formatoFecha: e.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#111418] px-3.5 py-2.5 text-sm font-semibold text-white"
                    >
                      <option value="DD/MM/YYYY">DD/MM/YYYY (Estándar Chile)</option>
                      <option value="DD-MM-YYYY">DD-MM-YYYY</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-400">Formato de Hora</span>
                    <select
                      value={prefsForm.formatoHora}
                      onChange={(e) => setPrefsForm({ ...prefsForm, formatoHora: e.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#111418] px-3.5 py-2.5 text-sm font-semibold text-white"
                    >
                      <option value="HH:mm">Predeterminado · HH:mm (24 hrs)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-400">
                      Moneda Predeterminada (Sin Euro)
                    </span>
                    <select
                      value={prefsForm.monedaPredeterminada}
                      onChange={(e) =>
                        setPrefsForm({ ...prefsForm, monedaPredeterminada: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-[#34A853] bg-[#111418] px-3.5 py-2.5 text-sm font-bold text-[#86efac]"
                    >
                      <option value="CLP">CLP — Peso Chileno ($)</option>
                      <option value="UF">UF — Unidad de Fomento (Chile)</option>
                      <option value="USD">USD — Dólar Estadounidense (US$)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-400">
                      Tasa de Conversión 1 UF en CLP
                    </span>
                    <input
                      type="number"
                      value={prefsForm.valorUfClp}
                      onChange={(e) =>
                        setPrefsForm({
                          ...prefsForm,
                          valorUfClp: Number(e.target.value) || 38450,
                        })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#111418] px-3.5 py-2.5 text-sm font-bold text-[#FBBC05]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-400">Separador de Miles</span>
                    <input
                      value={prefsForm.separadorMiles}
                      onChange={(e) =>
                        setPrefsForm({ ...prefsForm, separadorMiles: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#111418] px-3.5 py-2.5 text-sm font-bold text-white"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-400">Separador Decimal *</span>
                    <input
                      value={prefsForm.separadorDecimal}
                      onChange={(e) =>
                        setPrefsForm({ ...prefsForm, separadorDecimal: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#111418] px-3.5 py-2.5 text-sm font-bold text-white"
                    />
                  </label>
                </div>

                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                  ✓ Monedas habilitadas en todo el CRM: <strong>CLP ($)</strong>,{" "}
                  <strong>UF (Unidad de Fomento)</strong> y <strong>USD</strong>. La moneda{" "}
                  <strong>EUR (Euro)</strong> fue eliminada permanentemente.
                </div>
              </div>
            </form>
          ) : vista === "debian13" ? (
            /* VISTA SERVIDOR LOCAL NOTEBOOK DEBIAN 13 (i3 · 4GB RAM · 128GB SSD EN MISMA RED LAN) */
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <span className="rounded-full bg-[#34A853]/20 px-3 py-0.5 text-xs font-extrabold text-[#86efac]">
                    MODO LIGERO PARA 4 GB RAM · RED LOCAL (LAN)
                  </span>
                  <h2 className="mt-2 text-xl font-extrabold text-white">
                    Servidor Local Debian 13 (Notebook Intel i3 · 4 GB RAM · 128 GB SSD)
                  </h2>
                  <p className="mt-1 text-xs text-slate-300">
                    Al integrar el CRM directamente sobre PostgreSQL + Next.js sin contenedores pesados de PHP/Apache, todo el sistema consume solo <strong>~950 MB de RAM</strong> y ocupa <strong>&lt; 1,2 GB de SSD</strong>, ideal para tu i3 con 4 GB en la misma red Wi-Fi/LAN.
                  </p>
                </div>

                <a
                  href="/api/espocrm?script=debian13"
                  download="instalar-radar-debian13-i3-4gb.sh"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#34A853] px-5 py-2.5 text-xs font-extrabold text-white shadow hover:brightness-110"
                >
                  <Download className="h-4 w-4" />
                  <span>Descargar instalador Debian 13 (.sh)</span>
                </a>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-slate-800 bg-[#1c2026] p-4">
                  <p className="text-[11px] font-bold text-slate-400 uppercase">Consumo RAM Ajustado</p>
                  <p className="mt-1 text-lg font-extrabold text-[#34A853]">~950 MB / 4 GB</p>
                  <p className="mt-1 text-xs text-slate-400">
                    PostgreSQL limitado a 256 MB + Node.js a 768 MB + zram activo en Debian 13.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#1c2026] p-4">
                  <p className="text-[11px] font-bold text-slate-400 uppercase">Espacio en Disco SSD</p>
                  <p className="mt-1 text-lg font-extrabold text-[#4285F4]">&lt; 1,2 GB / 128 GB</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Sobra más del 95% de tu SSD de 128 GB para respaldos históricos y PDFs.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#1c2026] p-4">
                  <p className="text-[11px] font-bold text-slate-400 uppercase">Acceso desde tu Mac (LAN)</p>
                  <p className="mt-1 font-mono text-sm font-extrabold text-[#FBBC05]">
                    {prefsForm.servidorLanHost}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Servicio systemd escuchando en 0.0.0.0:3000 dentro de tu misma red.
                  </p>
                </div>
              </div>

              <form onSubmit={(e) => void guardarPreferencias(e)} className="rounded-xl border border-slate-800 bg-[#1c2026] p-5 space-y-3">
                <label className="block">
                  <span className="text-xs font-bold text-slate-300">
                    Dirección IP de tu Notebook Debian 13 en la Red Local (ej. http://192.168.1.50:3000)
                  </span>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      value={prefsForm.servidorLanHost}
                      onChange={(e) =>
                        setPrefsForm({ ...prefsForm, servidorLanHost: e.target.value })
                      }
                      className="flex-1 rounded-lg border border-slate-700 bg-[#111418] px-3.5 py-2 text-sm font-mono text-white"
                    />
                    <button
                      type="submit"
                      className="cursor-pointer rounded-lg bg-[#4285F4] px-4 py-2 text-xs font-extrabold text-white"
                    >
                      Guardar IP LAN
                    </button>
                  </div>
                </label>

                <pre className="overflow-x-auto rounded-xl bg-[#0d1014] p-4 font-mono text-xs leading-relaxed text-emerald-300">
{`# En tu Notebook con Debian 13 (en la misma red que tu Mac):
chmod +x instalar-radar-debian13-i3-4gb.sh
./instalar-radar-debian13-i3-4gb.sh
# Descomprime radar-oportunidades-V6-mac.zip en /opt/radar-crm y activa el servicio:
sudo systemctl enable --now radar-crm
# Luego en tu Mac abre Brave en: ${prefsForm.servidorLanHost}`}
                </pre>
              </form>
            </div>
          ) : vista === "oportunidades" || vista === "prospectos" ? (
            /* VISTA OPORTUNIDADES Y PROSPECTOS EN CLP + UF */
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold text-white">
                    {vista === "oportunidades"
                      ? "Oportunidades Comerciales (CLP y UF)"
                      : "Prospectos / Leads Iniciales"}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Total Pipeline:{" "}
                    <strong className="text-[#34A853]">{formatClp(totalPipelineClp)}</strong> ·
                    Equivalente a{" "}
                    <strong className="text-[#FBBC05]">
                      {clpAUfTexto(totalPipelineClp, valorUf)}
                    </strong>
                  </p>
                </div>
                <Link
                  href="/seguimiento"
                  className="rounded-lg bg-[#A142F4] px-4 py-2 text-xs font-extrabold text-white"
                >
                  Ver Tablero Kanban →
                </Link>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                {ETAPAS_RADAR.map((et) => {
                  const items = data.leads.filter(
                    (l) => l.etapa.toLowerCase() === et.label.toLowerCase(),
                  );
                  const sub = items.reduce((s, x) => s + (x.montoClp || 0), 0);
                  return (
                    <div
                      key={et.id}
                      className="rounded-xl border border-slate-800 bg-[#1c2026] p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold" style={{ color: et.color }}>
                          {et.label}
                        </span>
                        <span className="text-xs font-extrabold text-white">{items.length}</span>
                      </div>
                      <p className="mt-1.5 truncate text-xs font-extrabold text-white tabular-nums">
                        {formatClp(sub)}
                      </p>
                      <p className="truncate text-[10px] font-semibold text-[#FBBC05]">
                        {clpAUfTexto(sub, valorUf)}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Alta rápida en CLP o UF (Sin Euro) */}
              <form
                onSubmit={(e) => void crearItemActual(e)}
                className="grid gap-2.5 rounded-xl border border-slate-800 bg-[#1c2026] p-4 sm:grid-cols-5"
              >
                <input
                  value={nuevoTitulo}
                  onChange={(e) => setNuevoTitulo(e.target.value)}
                  placeholder="Nombre de la oportunidad..."
                  className="rounded-lg border border-slate-700 bg-[#111418] px-3 py-2 text-xs text-white sm:col-span-2"
                />
                <input
                  value={nuevoOrganismo}
                  onChange={(e) => setNuevoOrganismo(e.target.value)}
                  placeholder="Organismo / Cliente"
                  className="rounded-lg border border-slate-700 bg-[#111418] px-3 py-2 text-xs text-white"
                />
                <div className="flex gap-1.5">
                  <select
                    value={nuevaMoneda}
                    onChange={(e) => setNuevaMoneda(e.target.value as "CLP" | "UF" | "USD")}
                    className="rounded-lg border border-slate-700 bg-[#111418] px-2 py-2 text-xs font-bold text-[#FBBC05]"
                  >
                    <option value="CLP">CLP</option>
                    <option value="UF">UF</option>
                    <option value="USD">USD</option>
                  </select>
                  <input
                    type="number"
                    value={nuevoMonto}
                    onChange={(e) => setNuevoMonto(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#111418] px-2.5 py-2 text-xs text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#34A853] px-4 py-2 text-xs font-extrabold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Agregar</span>
                </button>
              </form>

              <div className="space-y-2.5">
                {data.leads
                  .filter((l) =>
                    !busqueda.trim()
                      ? true
                      : `${l.nombre} ${l.organismo} ${l.codigoProceso ?? ""}`
                          .toLowerCase()
                          .includes(busqueda.toLowerCase()),
                  )
                  .map((lead) => (
                    <div
                      key={lead.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#1c2026] px-4 py-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[#4285F4] px-2 py-0.5 text-[10px] font-bold text-white">
                            {lead.etapa}
                          </span>
                          {lead.codigoProceso ? (
                            <Link
                              href={`/ficha/${encodeURIComponent(lead.codigoProceso)}`}
                              className="font-mono text-xs font-bold text-[#24C1E0] underline"
                            >
                              {lead.codigoProceso}
                            </Link>
                          ) : null}
                          <span className="text-xs text-slate-400">{lead.organismo}</span>
                        </div>
                        <p className="mt-1 text-sm font-bold text-white">{lead.nombre}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-extrabold text-[#34A853] tabular-nums">
                          {formatClp(lead.montoClp)} CLP
                        </p>
                        <p className="text-xs font-bold text-[#FBBC05] tabular-nums">
                          {clpAUfTexto(lead.montoClp, valorUf)}
                        </p>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          ) : vista === "cuentas" ? (
            /* VISTA CUENTAS */
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-extrabold text-white">
                  Cuentas Registradas ({data.cuentas.length})
                </h2>
                <Link
                  href="/cuentas"
                  className="rounded-lg bg-[#4285F4] px-3.5 py-1.5 text-xs font-bold text-white"
                >
                  Administrar Directorio →
                </Link>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {data.cuentas
                  .filter((c) =>
                    !busqueda.trim()
                      ? true
                      : `${c.nombre} ${c.rut}`.toLowerCase().includes(busqueda.toLowerCase()),
                  )
                  .map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-slate-800 bg-[#1c2026] p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="rounded bg-[#24C1E0]/20 px-2 py-0.5 text-[10px] font-bold text-[#24C1E0] uppercase">
                          {c.tipoCuenta}
                        </span>
                        <span className="font-mono text-xs text-slate-400">RUT {c.rut}</span>
                      </div>
                      <p className="mt-2 text-sm font-bold text-white">{c.nombre}</p>
                      <p className="mt-1 text-xs font-bold text-[#34A853]">
                        {formatClp(c.montoTransadoClp)} ({clpAUfTexto(c.montoTransadoClp, valorUf)})
                      </p>
                      {c.contactoClave ? (
                        <p className="mt-1.5 text-[11px] text-slate-400">{c.contactoClave}</p>
                      ) : null}
                    </div>
                  ))}
              </div>
            </div>
          ) : vista === "documentos" ? (
            /* VISTA DOCUMENTOS */
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-extrabold text-white">
                  Documentos del Proveedor ({data.documentos.length})
                </h2>
                <Link
                  href="/mi-empresa"
                  className="rounded-lg bg-[#4285F4] px-3.5 py-1.5 text-xs font-bold text-white"
                >
                  Subir / Convertir PDF a Markdown →
                </Link>
              </div>
              <div className="space-y-2.5">
                {data.documentos.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#1c2026] px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <FileText className="h-4 w-4 text-[#FBBC05]" />
                      <span className="rounded bg-blue-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300 uppercase">
                        {d.categoria}
                      </span>
                      <span className="font-bold text-white">{d.nombre}</span>
                    </div>
                    <span className="text-slate-400">
                      {Math.max(1, Math.round(d.tamanoBytes / 1024))} KB
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : vista === "calendario" ? (
            /* VISTA CALENDARIO DENTRO DE CRM RADAR */
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-extrabold text-white">
                  Agenda de Cierres y Reuniones (America/Santiago)
                </h2>
                <Link
                  href="/calendario"
                  className="rounded-lg bg-[#FA903E] px-4 py-1.5 text-xs font-extrabold text-slate-950"
                >
                  Abrir Calendario Mensual &amp; Google Sync →
                </Link>
              </div>
              <div className="space-y-2.5">
                {data.seguimiento.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#1c2026] px-4 py-3 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-[#FBBC05]">{s.codigo}</span>
                      <p className="mt-0.5 font-bold text-white">{s.nombre}</p>
                      <p className="text-slate-400">{s.comprador}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-[#FA903E]">
                        {new Date(s.fechaCierre).toLocaleDateString("es-CL")}
                      </p>
                      <p className="text-slate-300">{clpAUfTexto(s.monto, valorUf)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* VISTAS OPERATIVAS DE TODOS LOS SERVICIOS RESTANTES:
               Contactos, Correos, Reuniones, Llamadas, Tareas, Casos, Base de Conocimiento, Ventas y Compras */
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-extrabold capitalize text-white">
                  {vista === "cotizaciones"
                    ? "Ventas, Propuestas y Compras (CLP y UF)"
                    : vista === "conocimiento"
                      ? "Base de Conocimiento Compras Públicas Chile"
                      : vista}
                </h2>
                <p className="text-xs text-slate-400">
                  Servicio activo en Español (Chile) · Monedas habilitadas: CLP, UF y USD (sin Euro).
                </p>
              </div>

              <form
                onSubmit={(e) => void crearItemActual(e)}
                className="grid gap-2.5 rounded-xl border border-slate-800 bg-[#1c2026] p-4 sm:grid-cols-5"
              >
                <input
                  value={nuevoTitulo}
                  onChange={(e) => setNuevoTitulo(e.target.value)}
                  placeholder={`Nuevo registro en ${vista}...`}
                  className="rounded-lg border border-slate-700 bg-[#111418] px-3 py-2 text-xs text-white sm:col-span-2"
                />
                <input
                  value={nuevoOrganismo}
                  onChange={(e) => setNuevoOrganismo(e.target.value)}
                  placeholder="Organismo / Contraparte"
                  className="rounded-lg border border-slate-700 bg-[#111418] px-3 py-2 text-xs text-white"
                />
                <div className="flex gap-1.5">
                  <select
                    value={nuevaMoneda}
                    onChange={(e) => setNuevaMoneda(e.target.value as "CLP" | "UF" | "USD")}
                    className="rounded-lg border border-slate-700 bg-[#111418] px-2 py-2 text-xs font-bold text-[#FBBC05]"
                  >
                    <option value="CLP">CLP</option>
                    <option value="UF">UF</option>
                    <option value="USD">USD</option>
                  </select>
                  <input
                    type="number"
                    value={nuevoMonto}
                    onChange={(e) => setNuevoMonto(e.target.value)}
                    placeholder="Monto"
                    className="w-full rounded-lg border border-slate-700 bg-[#111418] px-2.5 py-2 text-xs text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#4285F4] px-4 py-2 text-xs font-extrabold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Guardar</span>
                </button>
              </form>

              <div className="space-y-2.5">
                {registrosFiltrados.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-800 bg-[#1c2026] p-4"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => void toggleCheckRegistro(r.id)}
                        className={`mt-0.5 cursor-pointer rounded p-1 ${
                          r.completado
                            ? "bg-[#34A853] text-white"
                            : "border border-slate-600 text-slate-400 hover:border-[#34A853]"
                        }`}
                        title="Marcar completado"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </button>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[#4285F4]/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                            {r.estado}
                          </span>
                          <span className="text-xs font-semibold text-slate-400">
                            {r.organismo} · {r.fecha}
                          </span>
                        </div>
                        <p
                          className={`mt-1 text-sm font-bold ${
                            r.completado ? "line-through text-slate-500" : "text-white"
                          }`}
                        >
                          {r.titulo}
                        </p>
                        {r.subtitulo ? (
                          <p className="text-xs text-[#24C1E0]">{r.subtitulo}</p>
                        ) : null}
                        {r.detalle ? (
                          <p className="mt-1 text-xs leading-relaxed text-slate-300">{r.detalle}</p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {r.monto > 0 ? (
                        <div className="text-right">
                          <p className="text-xs font-extrabold text-[#34A853] tabular-nums">
                            {formatClp(r.monto, r.moneda)}
                          </p>
                          {r.moneda === "CLP" ? (
                            <p className="text-[11px] font-bold text-[#FBBC05]">
                              {clpAUfTexto(r.monto, valorUf)}
                            </p>
                          ) : r.moneda === "UF" ? (
                            <p className="text-[11px] font-bold text-slate-400">
                              {formatClp(r.monto * valorUf, "CLP")}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => void eliminarRegistro(r.id)}
                        className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/20 hover:text-rose-400"
                        title="Eliminar"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
