import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { registroProcesamiento } from "@/db/schema";
import { obtenerUltimoResultadoHorario } from "@/lib/hourly-processor";
import { resumenEstadoCiclo, modoDesdeOrigen, etiquetaOrigen } from "@/lib/marco-ciclo";

export const dynamic = "force-dynamic";

function parsearOrigen(delTexto: string | undefined): string | null {
  if (!delTexto) return null;
  const match = delTexto.match(/^Ciclo ejecutado desde:\s*(.+)$/);
  return match ? match[1].replace(/[.\s]+$/, "").trim() : null;
}

export async function GET() {
  let filaUltimoCiclo: {
    detalle: string;
    createdAt: Date;
  } | undefined;

  try {
    const filas = await db
      .select({
        detalle: registroProcesamiento.detalle,
        createdAt: registroProcesamiento.createdAt,
      })
      .from(registroProcesamiento)
      .where(eq(registroProcesamiento.modulo, "origen_ciclo"))
      .orderBy(desc(registroProcesamiento.createdAt))
      .limit(1);
    filaUltimoCiclo = filas[0];
  } catch {
    filaUltimoCiclo = undefined;
  }

  const memoria = obtenerUltimoResultadoHorario();
  const estado = resumenEstadoCiclo();
  const origenCompartido = parsearOrigen(filaUltimoCiclo?.detalle);

  const ultimoCicloCompartido =
    origenCompartido && filaUltimoCiclo
      ? {
          origen: origenCompartido,
          modo: modoDesdeOrigen(origenCompartido),
          ejecutadoEn: filaUltimoCiclo.createdAt.toISOString(),
          etiqueta: etiquetaOrigen(origenCompartido),
          minDesdeUltima: Math.max(
            0,
            Math.floor((Date.now() - filaUltimoCiclo.createdAt.getTime()) / 60000),
          ),
        }
      : null;

  const info = ultimoCicloCompartido ?? estado.ultimoCiclo;
  return Response.json({
    ok: true,
    estadoCiclo: {
      modoActivo: info?.modo ?? null,
      ultimoCiclo: info,
      ultimoCicloCompartido,
      estadoNube: ultimoCicloCompartido?.modo === "nube" ? "ok" : (estado.estadoNube?.estado ?? "desconocido"),
      detalleNube:
        ultimoCicloCompartido?.modo === "nube"
          ? `Último ciclo de la nube: ${ultimoCicloCompartido.etiqueta} · hace ${ultimoCicloCompartido.minDesdeUltima} min`
          : (ultimoCicloCompartido
              ? `Último ciclo LOCAL compartido: ${ultimoCicloCompartido.etiqueta} · hace ${ultimoCicloCompartido.minDesdeUltima} min`
              : "Sin información aún."),
      ultimoResultadoMemoria: memoria,
    },
  });
}
