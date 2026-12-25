import { obtenerUltimoResultadoHorario } from "@/lib/hourly-processor";

export type ModoCiclo = "local" | "nube";

const ORIGENES_NUBE = ["vercel_cron"];

export function modoDesdeOrigen(origen: string): ModoCiclo {
  if (ORIGENES_NUBE.includes(origen)) return "nube";
  // En Vercel, cualquier origen no explícito de cron sale de la instancia serverless.
  if (process.env.VERCEL && !origen.includes("panel_cron")) return "nube";
  return "local";
}

export function etiquetaOrigen(origen: string): string {
  switch (origen) {
    case "manual_panel_cron":
      return "Forzado desde panel local";
    case "cron_respaldo_y_procesamiento":
      return "Respaldo V6 forzado";
    case "vercel_cron":
      return "Vercel Cron (nube)";
    case "arranque_servidor_v6":
      return "Arranque del servidor";
    case "reloj_servidor_1h":
      return "Reloj automático del servidor";
    case "inicializacion_registro":
      return "Inicialización de registro";
    case "toggle_alerta":
      return "Activación/desactivación de regla";
    case "nueva_alerta":
      return "Nueva regla de alerta creada";
    case "evaluacion_manual_alertas":
      return "Evaluación manual de alertas";
    default:
      return origen;
  }
}

export function resumenEstadoCiclo() {
  const ultimo = obtenerUltimoResultadoHorario();
  if (!ultimo) {
    return {
      ultimoCiclo: null,
      modoActivo: null as ModoCiclo | null,
      estadoNube: null as null,
    };
  }
  const modo = modoDesdeOrigen(ultimo.origen);
  const staleMinutos = Math.max(
    0,
    Math.floor((Date.now() - new Date(ultimo.ejecutadoEn).getTime()) / 60000),
  );
  return {
    ultimoCiclo: {
      origen: ultimo.origen,
      modo,
      ejecutadoEn: ultimo.ejecutadoEn,
      duracionMs: ultimo.duracionMs,
      procesosEvaluados: ultimo.procesosEvaluados,
      leadsSincronizadosCrm: ultimo.leadsSincronizadosCrm,
      etiqueta: etiquetaOrigen(ultimo.origen),
    },
    modoActivo: modo,
    estadoNube: {
      modo,
      // En Vercel cada ciclo serverless arranca en memoria vacía: se reporta "desconocido"
      // hasta que el usuario consulte la URL de producción (ver GET /api/estado-ciclo).
      estado:
        modo === "nube" ? "ok" : "desconocido",
      detalle:
        modo === "nube"
          ? `Último ciclo de la nube: ${new Date(ultimo.ejecutadoEn).toLocaleString("es-CL")} (Vercel Cron) · ${staleMinutos} min atrás`
          : "La última ejecución registrada es local. Consulta GET /api/estado-ciclo desde tu navegador para leer el ciclo que corrió en Vercel.",
      minDesdeUltima: staleMinutos,
    },
  };
}