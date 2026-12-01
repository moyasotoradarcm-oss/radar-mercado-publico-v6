import { NextRequest } from "next/server";
import { db } from "@/db";
import { procesosMp } from "@/db/schema";
import { asegurarProcesoPorCodigo, obtenerProcesosMp } from "@/lib/queries";
import { CHECKLIST_BASE, CODIGO_MP_REGEX, buildMercadoPublicoUrl } from "@/lib/domain";
import { generarBasesMarkdownOficial } from "@/lib/mercado-publico";
import { syncAppV4Snapshot } from "@/lib/backup-v4";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const sp = new URL(request.url).searchParams;
  const q = sp.get("q") ?? "";
  const tipo = sp.get("tipo") ?? "todos";
  const soloSeguimiento = sp.get("seguimiento") === "1";

  const rows = await obtenerProcesosMp({ q, tipo, soloSeguimiento });
  const conteos = {
    total: rows.length,
    licitaciones: rows.filter((r) => r.tipo === "licitacion").length,
    convenioMarco: rows.filter((r) => r.tipo === "convenio_marco").length,
    compraAgil: rows.filter((r) => r.tipo === "compra_agil").length,
  };

  return Response.json({ data: rows, conteos });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  if (typeof body.codigo === "string" && CODIGO_MP_REGEX.test(body.codigo.trim())) {
    const row = await asegurarProcesoPorCodigo(body.codigo.trim());
    void syncAppV4Snapshot("importar_codigo_mp");
    return Response.json({ data: row }, { status: 201 });
  }

  const codigo =
    typeof body.codigo === "string" && body.codigo.trim()
      ? body.codigo.trim().toUpperCase()
      : `${Math.floor(1000 + Math.random() * 8999)}-${Math.floor(10 + Math.random() * 89)}-LP26`;
  const nombre = String(body.nombre ?? "Proceso Mercado Público").trim();
  const descripcion = String(body.descripcion ?? nombre).trim();
  const tipo =
    body.tipo === "convenio_marco" || body.tipo === "compra_agil" ? body.tipo : "licitacion";
  const subtipo = tipo === "compra_agil" ? "CA" : tipo === "convenio_marco" ? "CM" : "LP";
  const comprador = String(body.comprador ?? "Organismo Público de Chile").trim();
  const rutComprador = String(body.rutComprador ?? "60.808.000-0").trim();
  const monto = Math.max(0, Number(body.monto ?? 15000000) || 0);
  const fechaPublicacion = new Date();
  const fechaCierre = body.fechaCierre
    ? new Date(String(body.fechaCierre))
    : new Date(Date.now() + 10 * 86_400_000);

  const generated = generarBasesMarkdownOficial({
    codigo,
    nombre,
    descripcion,
    tipo,
    subtipo,
    comprador,
    rutComprador,
    monto,
    items: Number(body.items ?? 4) || 4,
    fechaPublicacion,
    fechaCierre,
    rubros: String(body.rubros ?? "Licencias, Software, Servicios"),
  });

  const [created] = await db
    .insert(procesosMp)
    .values({
      codigo,
      nombre,
      descripcion,
      tipo,
      subtipo,
      estado: tipo === "convenio_marco" ? "Vigente" : "Publicada",
      monto,
      moneda: "CLP",
      comprador,
      rutComprador,
      comuna: String(body.comuna ?? "Santiago"),
      region: String(body.region ?? "Región Metropolitana"),
      items: Number(body.items ?? 4) || 4,
      fechaPublicacion,
      fechaCierre,
      urlMercadoPublico: buildMercadoPublicoUrl(codigo, tipo),
      rubros: String(body.rubros ?? "Licencias, Software"),
      basesMarkdown: generated.markdown,
      adjuntosJson: JSON.stringify(generated.adjuntos),
      enSeguimiento: Boolean(body.enSeguimiento),
      etapaSeguimiento: "interes",
      checklistJson: JSON.stringify(CHECKLIST_BASE),
    })
    .returning();

  void syncAppV4Snapshot("crear_proceso");
  return Response.json({ data: created }, { status: 201 });
}
