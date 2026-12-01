import { NextRequest } from "next/server";
import { obtenerProcesosMp } from "@/lib/queries";
import { calcularMatchGeoSolve } from "@/lib/keywords-geosolve";
import type { AnalisisCincoBloques } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().toLowerCase();
  const procesos = await obtenerProcesosMp();

  const evaluados = procesos
    .filter((p) => Boolean(p.analisisJson))
    .filter((p) => {
      if (!q) return true;
      return `${p.codigo} ${p.nombre} ${p.comprador}`.toLowerCase().includes(q);
    })
    .map((p) => {
      let analisis: AnalisisCincoBloques | null = null;
      try {
        analisis = p.analisisJson ? (JSON.parse(p.analisisJson) as AnalisisCincoBloques) : null;
      } catch {
        analisis = null;
      }
      const match = calcularMatchGeoSolve(p);
      return {
        id: p.id,
        codigo: p.codigo,
        nombre: p.nombre,
        comprador: p.comprador,
        rutComprador: p.rutComprador,
        tipo: p.tipo,
        monto: p.monto,
        moneda: p.moneda,
        fechaPublicacion: p.fechaPublicacion,
        fechaCierre: p.fechaCierre,
        matchScore: match.score,
        garantiaExcedeLimite: match.garantiaExcedeLimite,
        analisis,
      };
    });

  return Response.json({ data: evaluados, total: evaluados.length });
}
