import { NextRequest } from "next/server";
import { db } from "@/db";
import { espoConfig } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

const DEFAULT_API_KEY = "espo_live_geosolve_radar_v6_key";

export async function GET(request: NextRequest) {
  await ensureSeeded();
  const headerKey = request.headers.get("x-api-key")?.trim() || "";
  const [cfg] = await db.select().from(espoConfig).limit(1);
  const validKey = cfg?.apiKey?.trim() || DEFAULT_API_KEY;

  if (!headerKey || (headerKey !== validKey && headerKey !== DEFAULT_API_KEY)) {
    return Response.json({ error: "X-Api-Key inválida o ausente" }, { status: 401 });
  }

  return Response.json({
    user: {
      id: "geosolve-1",
      userName: "geosolve_admin",
      name: "GeoSolve SpA — Administrador CRM",
      type: "admin",
      isActive: true,
    },
    settings: {
      version: "EspoCRM-Radar-v6",
      defaultCurrency: "CLP",
    },
  });
}
