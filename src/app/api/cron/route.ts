import { NextRequest } from "next/server";
import {
  ejecutarCicloProcesamientoHorario,
  obtenerUltimoResultadoHorario,
} from "@/lib/hourly-processor";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const esperado = process.env.CRON_SECRET;
  const recibido =
    request.headers.get("x-cron-secret") ??
    new URL(request.url).searchParams.get("secret") ??
    undefined;

  if (esperado && recibido !== esperado) {
    return Response.json({ error: "no_autorizado" }, { status: 401 });
  }

  try {
    const ciclo = await ejecutarCicloProcesamientoHorario("vercel_cron");
    return Response.json({ ok: true, ciclo });
  } catch (error) {
    console.error("[Vercel Cron] Fallo del ciclo horario:", error);
    return Response.json(
      { ok: false, error: "error_en_el_ciclo_horario" },
      { status: 500 },
    );
  }
}

export async function GET() {
  return Response.json({
    ok: true,
    ultimoResultado: obtenerUltimoResultadoHorario(),
  });
}
