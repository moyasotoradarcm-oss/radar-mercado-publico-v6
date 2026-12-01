import { NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { horariosCron, registroProcesamiento, robotsActores } from "@/db/schema";
import { obtenerRobotsYCron } from "@/lib/queries";
import { syncAppV4Snapshot } from "@/lib/backup-v4";
import {
  ejecutarCicloProcesamientoHorario,
  obtenerUltimoResultadoHorario,
} from "@/lib/hourly-processor";

export const dynamic = "force-dynamic";

async function cargarEstadoCompleto() {
  const data = await obtenerRobotsYCron();
  let registros = await db
    .select()
    .from(registroProcesamiento)
    .orderBy(desc(registroProcesamiento.createdAt))
    .limit(30);

  if (registros.length === 0) {
    await ejecutarCicloProcesamientoHorario("inicializacion_registro");
    registros = await db
      .select()
      .from(registroProcesamiento)
      .orderBy(desc(registroProcesamiento.createdAt))
      .limit(30);
  }

  return {
    ...data,
    registros,
    ultimoCicloHorario: obtenerUltimoResultadoHorario(),
  };
}

export async function GET() {
  const full = await cargarEstadoCompleto();
  return Response.json({ data: full });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  if (body.accion === "ejecutar_ciclo_horario") {
    const ciclo = await ejecutarCicloProcesamientoHorario("manual_panel_cron");
    const full = await cargarEstadoCompleto();
    return Response.json({ data: full, ciclo });
  }

  if (body.accion === "guardar_intervalo" && body.id) {
    const cronId = Number(body.id);
    const minutos = Math.max(5, Math.min(1440, Number(body.intervaloMinutos ?? 60) || 60));
    const activo = typeof body.activo === "boolean" ? body.activo : true;
    const expr = minutos === 60 ? "0 * * * *" : `*/${Math.min(59, minutos)} * * * *`;
    await db
      .update(horariosCron)
      .set({
        intervaloMinutos: minutos,
        expresionCron: expr,
        activo,
        proximaEjecucion: activo ? `Cada ${minutos} min` : "Pausado",
      })
      .where(eq(horariosCron.id, cronId));
    void syncAppV4Snapshot("guardar_intervalo_cron");
    const full = await cargarEstadoCompleto();
    return Response.json({ data: full });
  }

  if (body.accion === "ejecutar_robot" && body.id) {
    const robotId = Number(body.id);
    const [actual] = await db
      .select()
      .from(robotsActores)
      .where(eq(robotsActores.id, robotId));

    if (actual) {
      const ciclo = await ejecutarCicloProcesamientoHorario(`robot_${actual.codigo}`);
      await db
        .update(robotsActores)
        .set({
          ultimaEjecucion: new Date(),
          procesosCapturados: ciclo.procesosEvaluados,
          duracionMs: ciclo.duracionMs,
          estado: "activo",
        })
        .where(eq(robotsActores.id, robotId));
      const full = await cargarEstadoCompleto();
      return Response.json({ data: full, ciclo });
    }
  }

  if (body.accion === "toggle_cron" && body.id) {
    const cronId = Number(body.id);
    const [actual] = await db
      .select()
      .from(horariosCron)
      .where(eq(horariosCron.id, cronId));
    if (actual) {
      await db
        .update(horariosCron)
        .set({ activo: !actual.activo })
        .where(eq(horariosCron.id, cronId));
      void syncAppV4Snapshot("toggle_cron");
    }
  }

  const full = await cargarEstadoCompleto();
  return Response.json({ data: full });
}
