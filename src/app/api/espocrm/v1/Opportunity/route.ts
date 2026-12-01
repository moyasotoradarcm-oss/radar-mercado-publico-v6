import { NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { espoConfig, espoLeads } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

const DEFAULT_API_KEY = "espo_live_geosolve_radar_v6_key";

async function checkAuth(request: NextRequest): Promise<boolean> {
  const headerKey = request.headers.get("x-api-key")?.trim() || "";
  const [cfg] = await db.select().from(espoConfig).limit(1);
  const validKey = cfg?.apiKey?.trim() || DEFAULT_API_KEY;
  return Boolean(headerKey && (headerKey === validKey || headerKey === DEFAULT_API_KEY));
}

export async function GET(request: NextRequest) {
  await ensureSeeded();
  if (!(await checkAuth(request))) {
    return Response.json({ error: "X-Api-Key inválida" }, { status: 401 });
  }
  const list = await db.select().from(espoLeads).orderBy(desc(espoLeads.createdAt));
  return Response.json({
    total: list.length,
    list: list.map((l) => ({
      id: String(l.id),
      name: l.nombre,
      accountName: l.organismo,
      stage: l.etapa,
      amount: l.montoClp,
      probability: l.probabilidad,
      codigoMercadoPublico: l.codigoProceso,
    })),
  });
}

export async function POST(request: NextRequest) {
  await ensureSeeded();
  if (!(await checkAuth(request))) {
    return Response.json({ error: "X-Api-Key inválida" }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const codigoProceso = body.codigoMercadoPublico ? String(body.codigoMercadoPublico) : null;
  const nombre = String(body.name ?? "Oportunidad Mercado Público");
  const organismo = String(body.accountName ?? "Organismo Público");
  const etapa = String(body.stage ?? "Interés");
  const montoClp = Number(body.amount ?? 0) || 0;
  const probabilidad = Number(body.probability ?? 50) || 50;

  if (codigoProceso) {
    const [existing] = await db
      .select()
      .from(espoLeads)
      .where(eq(espoLeads.codigoProceso, codigoProceso));
    if (existing) {
      const [updated] = await db
        .update(espoLeads)
        .set({ nombre, organismo, etapa, montoClp, probabilidad })
        .where(eq(espoLeads.id, existing.id))
        .returning();
      return Response.json(updated);
    }
  }

  const [created] = await db
    .insert(espoLeads)
    .values({
      nombre,
      organismo,
      codigoProceso,
      etapa,
      montoClp,
      probabilidad,
      asignadoA: "GeoSolve SpA",
      notaStream: `Sincronizado vía EspoCRM API v1 (${etapa})`,
    })
    .returning();

  return Response.json(created, { status: 201 });
}
