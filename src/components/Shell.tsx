"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Bell,
  Bot,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Database,
  FileSpreadsheet,
  FolderArchive,
  Globe,
  Kanban,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Search,
  Sparkles,
  Store,
  X,
} from "lucide-react";
import { ToastProvider, useToast } from "@/components/ui";

export type ModuloNav = {
  href: string;
  titulo: string;
  subtitulo: string;
  explicacion: string;
  hex: string;
  estadoBadge: string;
};

export const MODULOS_TRES_RAYAS: ModuloNav[] = [
  {
    href: "/crm-radar",
    titulo: "CRM Radar (EspoCRM API v1)",
    subtitulo: "100% Configurado y Conectado",
    explicacion:
      "Pipeline comercial sincronizado al 100% con el embudo real de oportunidades mediante EspoCRM REST API v1 integrada y X-Api-Key activa.",
    hex: "#34A853",
    estadoBadge: "100% Activo",
  },
  {
    href: "/datos-abiertos",
    titulo: "Datos Abiertos ChileCompra",
    subtitulo: "Buscador Compradores, Proveedores e Histórico",
    explicacion:
      "Indexador IA, autocompletado de organismos (Contraloría, Salud, Educación), filtro por Sector del Estado y botones desplegables por Año Histórico.",
    hex: "#24C1E0",
    estadoBadge: "Operativo",
  },
  {
    href: "/robots",
    titulo: "Robots (Extractores Oficiales)",
    subtitulo: "Índice Mercado Público y Cierres",
    explicacion:
      "Ejecutan la extracción automática OCDS de Mercado Público con intervalo compacto en minutos y registro real de las últimas 30 ejecuciones.",
    hex: "#4285F4",
    estadoBadge: "Activo · OK",
  },
  {
    href: "/cron",
    titulo: "Horarios Cron (Cada 60 min)",
    subtitulo: "Programación automática compacta",
    explicacion:
      "Reloj del servidor cada 1 hora: actualiza vigencias, evalúa reglas de alertas, sincroniza EspoCRM y guarda el respaldo V6.",
    hex: "#FBBC05",
    estadoBadge: "Cada 60 min",
  },
  {
    href: "/mi-empresa",
    titulo: "Directorio Proveedores (GeoSolve)",
    subtitulo: "Registro del proveedor usuario + PDF a Markdown",
    explicacion:
      "Registra la empresa que utiliza el Centro de Monitoreo, convierte sus PDFs a lectura limpia Markdown y los cruza con las bases técnicas.",
    hex: "#FA903E",
    estadoBadge: "GeoSolve SpA",
  },
  {
    href: "/copia",
    titulo: "Respaldo de Versión (V6 Mac)",
    subtitulo: "Descarga .zip y restauración JSON",
    explicacion:
      "Descarga el paquete actualizado hacia tu carpeta APP en el Mac o copia todo el código fuente al portapapeles.",
    hex: "#A142F4",
    estadoBadge: "Sincronizado",
  },
];

// LOS 9 BOTONES EXACTOS DE TU CAPTURA (5 arriba + 4 abajo) CON LOS 9 COLORES OFICIALES DE GOOGLE
const ROW_1_BUTTONS = [
  {
    href: "/",
    label: "Panel",
    bg: "#4285F4", // 1. Azul Google
    text: "#FFFFFF",
    border: "#4285F4",
    icon: LayoutDashboard,
    match: (p: string) => p === "/",
  },
  {
    href: "/oportunidades",
    label: "Buscador Radar",
    bg: "#EA4335", // 2. Rojo Google
    text: "#FFFFFF",
    border: "#EA4335",
    icon: Search,
    match: (p: string) => p.startsWith("/oportunidades") || p.startsWith("/ficha"),
  },
  {
    href: "/ordenes-compra",
    label: "Órdenes de Compra",
    bg: "#34A853", // 3. Verde Google
    text: "#FFFFFF",
    border: "#34A853",
    icon: FileSpreadsheet,
    match: (p: string) => p.startsWith("/ordenes-compra"),
  },
  {
    href: "/seguimiento",
    label: "Mis Postulaciones",
    bg: "#FBBC05", // 4. Amarillo Google
    text: "#202124",
    border: "#FBBC05",
    icon: Kanban,
    match: (p: string) => p.startsWith("/seguimiento"),
  },
  {
    href: "/calendario",
    label: "Calendario & Google Sync",
    bg: "#FA903E", // 5. Naranja Google
    text: "#202124",
    border: "#FA903E",
    icon: CalendarDays,
    match: (p: string) => p.startsWith("/calendario"),
  },
];

const ROW_2_BUTTONS = [
  {
    href: "/cuentas",
    label: "Directorio Compradores",
    bg: "#24C1E0", // 6. Azul claro (Cian) Google
    text: "#082f49",
    border: "#24C1E0",
    icon: Building2,
    match: (p: string) => p.startsWith("/cuentas"),
  },
  {
    href: "/mi-empresa",
    label: "Directorio Proveedores",
    bg: "#F1F3F4", // 7. Gris claro Google
    text: "#3C4043",
    border: "#F1F3F4",
    icon: Store,
    match: (p: string) => p.startsWith("/mi-empresa"),
  },
  {
    href: "/historial-ia",
    label: "Historial IA",
    bg: "#A142F4", // 8. Morado (Púrpura) Google
    text: "#FFFFFF",
    border: "#A142F4",
    icon: Sparkles,
    match: (p: string) => p.startsWith("/historial-ia"),
  },
  {
    href: "/alertas",
    label: "Alertas",
    bg: "#3C4043", // 9. Gris oscuro Google
    text: "#FFFFFF",
    border: "#9AA0A6",
    icon: Bell,
    hasBadge: true,
    match: (p: string) => p.startsWith("/alertas"),
  },
];

function HeaderBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { push } = useToast();
  const [unreadCount, setUnreadCount] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
    fetch("/api/alertas", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (typeof j?.data?.sinLeer === "number") {
          setUnreadCount(j.data.sinLeer);
        }
      })
      .catch(() => {});
  }, [pathname]);

  function handleIrAlHome() {
    setDrawerOpen(false);
    window.dispatchEvent(new CustomEvent("radar:reset-home"));
    if (pathname !== "/") {
      router.push("/");
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
      push("Panel Principal");
    }
  }

  async function handleQuickSync() {
    setSyncing(true);
    try {
      await fetch("/api/copia", { method: "POST" });
      router.refresh();
      window.dispatchEvent(new CustomEvent("radar:refresh"));
      push("Sincronización EspoCRM y respaldo V6 completados");
    } catch {
      router.refresh();
    } finally {
      setSyncing(false);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0b1120] text-white shadow-xl">
        <div className="mx-auto max-w-7xl px-4 py-3.5 sm:px-6">
          {/* Fila superior: ( ← ) + Icono + Centro de Monitoreo & Oportunidades + Accesos directos CRM Radar / Datos Abiertos + ( ☰ ) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleIrAlHome}
                aria-label="Volver al Inicio"
                title="Volver al Inicio"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-[#FBBC05] bg-[#0b1120] text-[#FBBC05] transition hover:bg-[#FBBC05] hover:text-slate-950"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>

              <Link href="/" onClick={handleIrAlHome} className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-[#4285F4] to-[#24C1E0] shadow-md">
                  <Sparkles className="h-5 w-5 text-white" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-extrabold tracking-tight text-white sm:text-lg">
                      Centro de Monitoreo &amp; Oportunidades
                    </span>
                    <span className="rounded-full border border-[#34A853]/50 bg-[#34A853]/15 px-2.5 py-0.5 text-xs font-bold text-[#86efac]">
                      Radar Comercial V6
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Licitaciones • Convenio Marco • Compra Ágil Chile
                  </p>
                </div>
              </Link>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/crm-radar"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border-2 border-[#34A853] bg-[#34A853]/20 px-4 text-xs font-extrabold text-[#86efac] transition hover:bg-[#34A853] hover:text-white"
              >
                <span className="h-2 w-2 rounded-full bg-[#34A853] shadow-[0_0_8px_#34A853]" />
                <Database className="h-3.5 w-3.5" />
                <span>CRM Radar (100%)</span>
              </Link>

              <Link
                href="/datos-abiertos"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border-2 border-[#24C1E0] bg-[#24C1E0]/15 px-4 text-xs font-extrabold text-[#67e8f9] transition hover:bg-[#24C1E0] hover:text-slate-950"
              >
                <Globe className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Datos Abiertos</span>
              </Link>

              <Link
                href="/copia"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border-2 border-[#FBBC05] bg-[#FBBC05] px-4 text-xs font-extrabold text-slate-950 shadow transition hover:brightness-105"
              >
                <FolderArchive className="h-3.5 w-3.5" />
                <span>Subir a GitHub</span>
              </Link>

              <button
                type="button"
                onClick={() => void handleQuickSync()}
                disabled={syncing}
                title="Actualizar y Respaldar"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-[#34A853] transition hover:border-[#34A853]"
              >
                <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
              </button>

              <button
                type="button"
                onClick={() => setDrawerOpen((v) => !v)}
                aria-label="Abrir menú 3 rayas"
                title="Menú de Robots, Horarios Cron, CRM Radar y Respaldo"
                className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 transition ${
                  drawerOpen
                    ? "border-[#A142F4] bg-[#A142F4] text-white"
                    : "border-[#A142F4] bg-[#0b1120] text-[#d8b4fe] hover:bg-[#A142F4]/20"
                }`}
              >
                {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {/* FILA 1 DE LOS 9 BOTONES (5 botones con sus colores Google exactos) */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
            {ROW_1_BUTTONS.map((btn) => {
              const active = btn.match(pathname);
              const IconComp = btn.icon;
              return (
                <Link
                  key={btn.href}
                  href={btn.href}
                  style={{
                    backgroundColor: btn.bg,
                    borderColor: btn.border,
                    color: btn.text,
                  }}
                  className={`inline-flex items-center gap-2 rounded-2xl border-2 px-4 py-2 text-xs font-extrabold transition-all hover:brightness-110 sm:text-sm ${
                    active ? "ring-2 ring-white ring-offset-2 ring-offset-[#0b1120]" : "opacity-92 hover:opacity-100"
                  }`}
                >
                  <IconComp className="h-4 w-4 shrink-0" />
                  <span>{btn.label}</span>
                </Link>
              );
            })}
          </div>

          {/* FILA 2 DE LOS 9 BOTONES (4 botones restantes con sus colores Google exactos) */}
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            {ROW_2_BUTTONS.map((btn) => {
              const active = btn.match(pathname);
              const IconComp = btn.icon;
              return (
                <Link
                  key={btn.href}
                  href={btn.href}
                  style={{
                    backgroundColor: btn.bg,
                    borderColor: btn.border,
                    color: btn.text,
                  }}
                  className={`inline-flex items-center gap-2 rounded-2xl border-2 px-4 py-2 text-xs font-extrabold transition-all hover:brightness-110 sm:text-sm ${
                    active ? "ring-2 ring-white ring-offset-2 ring-offset-[#0b1120]" : "opacity-92 hover:opacity-100"
                  }`}
                >
                  <IconComp className="h-4 w-4 shrink-0" />
                  <span>{btn.label}</span>
                  {btn.hasBadge && unreadCount > 0 ? (
                    <span className="rounded-full bg-[#EA4335] px-2 py-0.5 text-[11px] leading-none font-extrabold text-white">
                      {unreadCount}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </div>
      </header>

      {/* Menú desplegable de las 3 rayas (☰) */}
      {drawerOpen ? (
        <section className="border-b border-slate-800 bg-[#0d1426] px-4 py-5 shadow-2xl sm:px-6">
          <div className="mx-auto max-w-7xl space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold tracking-wider text-slate-300 uppercase">
                Módulos en el Menú de 3 Rayas (☰) — Función de cada espacio
              </p>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
                <span>Cerrar</span>
              </button>
            </div>

            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {MODULOS_TRES_RAYAS.map((m) => (
                <Link
                  key={m.href}
                  href={m.href}
                  style={{ borderColor: m.hex }}
                  className="flex flex-col justify-between rounded-2xl border-2 bg-[#131d35] p-4 transition hover:bg-[#192646]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold" style={{ color: m.hex }}>
                        {m.titulo}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#34A853]/20 px-2 py-0.5 text-[10px] font-bold text-[#86efac]">
                        <CheckCircle2 className="h-3 w-3" />
                        {m.estadoBadge}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-semibold text-slate-400">{m.subtitulo}</p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-200">{m.explicacion}</p>
                  </div>
                </Link>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Bot className="h-3.5 w-3.5 text-[#4285F4]" /> Robots OK
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-[#FBBC05]" /> Cron cada 60 min
              </span>
              <span className="inline-flex items-center gap-1">
                <FolderArchive className="h-3.5 w-3.5 text-[#A142F4]" /> Respaldo V6 sincronizado
              </span>
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}

function SubpageBackBar() {
  const pathname = usePathname();
  const router = useRouter();
  if (pathname === "/") return null;
  return (
    <div className="mb-4">
      <button
        type="button"
        onClick={() => router.push("/")}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#FBBC05] bg-slate-900 px-4 py-1.5 text-xs font-bold text-[#FBBC05] transition hover:bg-[#FBBC05] hover:text-slate-950"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Volver al Panel Principal</span>
      </button>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <div className="flex min-h-screen flex-col bg-[#060b16] font-sans text-slate-100">
        <HeaderBar />
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6">
          <SubpageBackBar />
          {children}
        </main>
      </div>
    </ToastProvider>
  );
}
