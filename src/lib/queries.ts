import { db } from "@/db";
import {
  cuentasOrganismos,
  documentosEmpresa,
  espoConfig,
  espoLeads,
  horariosCron,
  miEmpresa,
  procesosMp,
  robotsActores,
} from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import {
  CHECKLIST_BASE,
  CODIGO_MP_REGEX,
  buildMercadoPublicoUrl,
  matchesSearchQuery,
  normalizeText,
} from "@/lib/domain";
import {
  clasificarCodigoMP,
  consultarCodigoExternoMP,
  generarBasesMarkdownOficial,
} from "@/lib/mercado-publico";

export async function obtenerProcesosMp(opts?: {
  q?: string;
  tipo?: string;
  soloSeguimiento?: boolean;
}) {
  await ensureSeeded();
  let rows = await db
    .select()
    .from(procesosMp)
    .orderBy(desc(procesosMp.fechaPublicacion));

  if (opts?.soloSeguimiento) {
    rows = rows.filter((r) => r.enSeguimiento);
  }

  if (opts?.tipo && opts.tipo !== "todos") {
    rows = rows.filter((r) => r.tipo === opts.tipo);
  }

  const rawQ = (opts?.q ?? "").trim();
  if (rawQ) {
    // Si el usuario pegó un código de Mercado Público (ej: 1605-61-LP26) y aún no existe en índice, lo importamos al vuelo
    if (CODIGO_MP_REGEX.test(rawQ)) {
      const upper = rawQ.toUpperCase();
      const existing = rows.find((r) => r.codigo.toUpperCase() === upper);
      if (!existing) {
        const fetched = await asegurarProcesoPorCodigo(upper);
        if (fetched) {
          rows = [fetched, ...rows];
        }
      }
    }

    rows = rows.filter((r) =>
      matchesSearchQuery(
        `${r.codigo} ${r.nombre} ${r.descripcion} ${r.comprador} ${r.rutComprador} ${r.comuna ?? ""} ${r.rubros ?? ""}`,
        rawQ,
      ),
    );
  }

  return rows;
}

export async function asegurarProcesoPorCodigo(codigoInput: string) {
  await ensureSeeded();
  const codigo = decodeURIComponent(codigoInput).trim().toUpperCase();
  const [existing] = await db
    .select()
    .from(procesosMp)
    .where(eq(procesosMp.codigo, codigo));

  if (existing) {
    const { tipo, subtipo } = clasificarCodigoMP(codigo);
    if (existing.tipo !== tipo || existing.subtipo !== subtipo) {
      const [corrige] = await db
        .update(procesosMp)
        .set({
          tipo,
          subtipo,
          urlMercadoPublico: buildMercadoPublicoUrl(existing.codigo, tipo),
        })
        .where(eq(procesosMp.codigo, codigo))
        .returning();
      return corrige ?? existing;
    }
    return existing;
  }

  const externo = await consultarCodigoExternoMP(codigo);
  const generated = generarBasesMarkdownOficial(externo);

  const [inserted] = await db
    .insert(procesosMp)
    .values({
      codigo: externo.codigo,
      nombre: externo.nombre,
      descripcion: externo.descripcion,
      tipo: externo.tipo,
      subtipo: externo.subtipo,
      estado: externo.estado,
      monto: externo.monto,
      moneda: externo.moneda,
      comprador: externo.comprador,
      rutComprador: externo.rutComprador,
      comuna: externo.comuna,
      region: externo.region,
      items: externo.items,
      fechaPublicacion: externo.fechaPublicacion,
      fechaCierre: externo.fechaCierre,
      urlMercadoPublico: buildMercadoPublicoUrl(externo.codigo, externo.tipo),
      rubros: externo.rubros,
      basesMarkdown: generated.markdown,
      adjuntosJson: JSON.stringify(generated.adjuntos),
      enSeguimiento: false,
      etapaSeguimiento: "interes",
      checklistJson: JSON.stringify(CHECKLIST_BASE),
    })
    .returning();

  return inserted;
}

export async function obtenerPerfilEmpresa() {
  await ensureSeeded();
  const [empresa] = await db.select().from(miEmpresa).limit(1);
  const documentos = await db
    .select()
    .from(documentosEmpresa)
    .orderBy(desc(documentosEmpresa.createdAt));
  return { empresa: empresa ?? null, documentos };
}

export async function obtenerCuentas(tipo?: string, q?: string) {
  await ensureSeeded();
  let rows = await db
    .select()
    .from(cuentasOrganismos)
    .orderBy(desc(cuentasOrganismos.montoTransadoClp));

  if (tipo && tipo !== "todos") {
    rows = rows.filter((c) => c.tipoCuenta === tipo);
  }
  if (q && q.trim()) {
    const nq = normalizeText(q);
    rows = rows.filter((c) =>
      normalizeText(`${c.nombre} ${c.rut} ${c.region ?? ""} ${c.pladecoResumen ?? ""} ${c.stackVacantes ?? ""}`).includes(nq),
    );
  }
  return rows;
}

export async function obtenerRobotsYCron() {
  await ensureSeeded();
  const [robots, crons] = await Promise.all([
    db.select().from(robotsActores).orderBy(robotsActores.id),
    db.select().from(horariosCron).orderBy(horariosCron.id),
  ]);
  return { robots, crons };
}

export async function obtenerDatosEspo() {
  await ensureSeeded();
  const [[config], leads, seguimiento] = await Promise.all([
    db.select().from(espoConfig).limit(1),
    db.select().from(espoLeads).orderBy(desc(espoLeads.createdAt)),
    db.select().from(procesosMp).where(eq(procesosMp.enSeguimiento, true)),
  ]);
  return { config: config ?? null, leads, seguimiento };
}
