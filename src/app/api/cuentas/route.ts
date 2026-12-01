import { NextRequest } from "next/server";
import { db } from "@/db";
import { cuentasOrganismos } from "@/db/schema";
import { obtenerCuentas } from "@/lib/queries";
import { syncAppV4Snapshot } from "@/lib/backup-v4";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const sp = new URL(request.url).searchParams;
  const tipo = sp.get("tipo") ?? "todos";
  const q = sp.get("q") ?? "";
  const rows = await obtenerCuentas(tipo, q);
  return Response.json({ data: rows });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const nombre = String(body.nombre ?? "").trim();
  if (!nombre) {
    return Response.json({ error: "El nombre del organismo o empresa es obligatorio" }, { status: 400 });
  }

  const [created] = await db
    .insert(cuentasOrganismos)
    .values({
      nombre,
      rut: String(body.rut ?? "60.000.000-0").trim(),
      tipoCuenta: String(body.tipoCuenta ?? "comprador"),
      region: String(body.region ?? "Región Metropolitana"),
      montoTransadoClp: Math.max(0, Number(body.montoTransadoClp ?? 0) || 0),
      ordenesCompraAnual: Math.max(0, Number(body.ordenesCompraAnual ?? 0) || 0),
      licitacionesPublicadas: Math.max(0, Number(body.licitacionesPublicadas ?? 0) || 0),
      mecanismoPrincipal: String(body.mecanismoPrincipal ?? "Licitación Pública"),
      pladecoResumen: body.pladecoResumen ? String(body.pladecoResumen) : null,
      stackVacantes: body.stackVacantes ? String(body.stackVacantes) : null,
      ganchoComercial: body.ganchoComercial ? String(body.ganchoComercial) : null,
      contactoClave: body.contactoClave ? String(body.contactoClave) : null,
      urlFicha: "https://datos-abiertos.chilecompra.cl",
    })
    .returning();

  void syncAppV4Snapshot("crear_cuenta_organismo");
  return Response.json({ data: created }, { status: 201 });
}
