import { NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { alertasNotificaciones, alertasReglas } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";
import { ejecutarCicloProcesamientoHorario } from "@/lib/hourly-processor";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const [reglas, notificaciones] = await Promise.all([
    db.select().from(alertasReglas).orderBy(desc(alertasReglas.id)),
    db.select().from(alertasNotificaciones).orderBy(desc(alertasNotificaciones.createdAt)),
  ]);
  const sinLeer = notificaciones.filter((n) => !n.leida).length;
  return Response.json({ data: { reglas, notificaciones, sinLeer } });
}

export async function POST(request: NextRequest) {
  await ensureSeeded();
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  if (body.accion === "crear_regla") {
    const nombre = String(body.nombre ?? "").trim();
    const palabrasClave = String(body.palabrasClave ?? "").trim();
    if (!nombre) {
      return Response.json({ error: "Ingresa un nombre para la regla de alerta." }, { status: 400 });
    }
    await db.insert(alertasReglas).values({
      nombre,
      palabrasClave: palabrasClave || "software, gis, cloud, licencias",
      tipos: String(body.tipos ?? "licitacion,convenio_marco,compra_agil"),
      montoMinimoClp: Math.max(0, Number(body.montoMinimoClp ?? 0) || 0),
      activa: true,
    });
    const ciclo = await ejecutarCicloProcesamientoHorario("nueva_alerta");
    return Response.json({ ok: true, ciclo }, { status: 201 });
  }

  if (body.accion === "toggle_regla" && body.id) {
    const id = Number(body.id);
    const [actual] = await db.select().from(alertasReglas).where(eq(alertasReglas.id, id));
    if (actual) {
      await db
        .update(alertasReglas)
        .set({ activa: !actual.activa })
        .where(eq(alertasReglas.id, id));
    }
    await ejecutarCicloProcesamientoHorario("toggle_alerta");
    return Response.json({ ok: true });
  }

  if (body.accion === "eliminar_regla" && body.id) {
    await db.delete(alertasReglas).where(eq(alertasReglas.id, Number(body.id)));
    return Response.json({ ok: true });
  }

  if (body.accion === "marcar_todas_leidas") {
    await db.update(alertasNotificaciones).set({ leida: true });
    return Response.json({ ok: true });
  }

  if (body.accion === "evaluar_ahora") {
    const ciclo = await ejecutarCicloProcesamientoHorario("evaluacion_manual_alertas");
    return Response.json({ ok: true, ciclo });
  }

  return Response.json({ ok: true });
}
