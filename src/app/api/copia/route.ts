import fs from "node:fs/promises";
import { NextRequest } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import {
  listarArchivosCodigoFuente,
  restaurarDesdeJsonDump,
  syncAppV4Snapshot,
} from "@/lib/backup-v4";
import { ejecutarCicloProcesamientoHorario } from "@/lib/hourly-processor";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  await ensureSeeded();
  const sp = new URL(request.url).searchParams;
  const formato = sp.get("formato");

  const estado = await syncAppV4Snapshot("solicitud_copia_v4_v5");

  if (formato === "db") {
    const dbPath = `${estado.rutaDatosRadar}/radar-oportunidades-db.json`;
    const dbJson = await fs.readFile(dbPath, "utf8");
    return new Response(dbJson, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="radar-oportunidades-db.json"',
        "Cache-Control": "no-store",
      },
    });
  }

  if (formato === "json") {
    const archivos = await listarArchivosCodigoFuente();
    const bloqueUnico = archivos
      .map(
        (a) =>
          `// ============================================================\n// ARCHIVO: ${a.ruta} (${a.bytes} bytes)\n// ============================================================\n${a.contenido}`,
      )
      .join("\n\n");

    return Response.json({
      data: {
        estado,
        archivos: archivos.map(({ ruta, bytes }) => ({ ruta, bytes })),
        bloqueUnico,
      },
    });
  }

  try {
    const zipBuffer = await fs.readFile(estado.zipRuta);
    return new Response(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Length": String(zipBuffer.byteLength),
        "Content-Disposition": 'attachment; filename="radar-oportunidades-V6-mac.zip"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return Response.json(
      { error: "No se pudo leer el paquete ZIP de respaldo", detalle: String(err) },
      { status: 500 },
    );
  }
}

export async function POST() {
  await ensureSeeded();
  const ciclo = await ejecutarCicloProcesamientoHorario("cron_respaldo_y_procesamiento");
  const estado = await syncAppV4Snapshot("respaldo_manual_forzado");
  return Response.json({ data: estado, ciclo });
}

export async function PUT(request: NextRequest) {
  await ensureSeeded();
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return Response.json(
        { error: "Selecciona un archivo radar-oportunidades-db.json para restaurar." },
        { status: 400 },
      );
    }
    const raw = await file.text();
    const resultado = await restaurarDesdeJsonDump(raw);
    const estado = await syncAppV4Snapshot("post_restauracion");
    return Response.json({ data: estado, resultado });
  } catch (err) {
    return Response.json(
      { error: `No se pudo restaurar el respaldo JSON: ${err instanceof Error ? err.message : String(err)}` },
      { status: 400 },
    );
  }
}
