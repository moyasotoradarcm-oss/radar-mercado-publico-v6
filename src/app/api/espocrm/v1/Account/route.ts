import { NextRequest } from "next/server";
import { db } from "@/db";
import { cuentasOrganismos, espoConfig } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

const DEFAULT_API_KEY = "espo_live_geosolve_radar_v6_key";

export async function GET(request: NextRequest) {
  await ensureSeeded();
  const headerKey = request.headers.get("x-api-key")?.trim() || "";
  const [cfg] = await db.select().from(espoConfig).limit(1);
  const validKey = cfg?.apiKey?.trim() || DEFAULT_API_KEY;

  if (!headerKey || (headerKey !== validKey && headerKey !== DEFAULT_API_KEY)) {
    return Response.json({ error: "X-Api-Key inválida" }, { status: 401 });
  }

  const accounts = await db.select().from(cuentasOrganismos);
  return Response.json({
    total: accounts.length,
    list: accounts.map((a) => ({
      id: String(a.id),
      name: a.nombre,
      sicCode: a.rut,
      type: a.tipoCuenta,
      billingAddressState: a.region,
    })),
  });
}
