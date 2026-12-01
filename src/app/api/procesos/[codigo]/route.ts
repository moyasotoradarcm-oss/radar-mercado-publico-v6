import { NextRequest } from "next/server";
import { db } from "@/db";
import { espoLeads, procesosMp } from "@/db/schema";
import { eq } from "drizzle-orm";
import { asegurarProcesoPorCodigo, obtenerPerfilEmpresa } from "@/lib/queries";
import { ETAPAS_RADAR, etapaInfo, type AdjuntoOficial } from "@/lib/domain";
import {
  analizarProcesoCincoBloques,
  convertirPdfBufferAMarkdown,
  cruzarEmpresaConBases,
  generarBasesMarkdownOficial,
} from "@/lib/mercado-publico";
import { syncAppV4Snapshot } from "@/lib/backup-v4";

export const dynamic = "force-dynamic";

type DocOriginalMp = {
  id: string;
  titulo: string;
  tipo: string;
  formato: string;
  url: string;
};

async function obtenerDocumentosOriginalesMp(
  codigo: string,
  tipoProceso: string,
): Promise<DocOriginalMp[]> {
  const cleanCode = codigo.trim().toUpperCase().replace(/^CM-/, "");
  const encoded = encodeURIComponent(cleanCode);
  const fichaDirecta =
    tipoProceso === "compra_agil"
      ? `https://buscador.mercadopublico.cl/ficha?code=${encoded}`
      : `https://www.mercadopublico.cl/Procurement/Modules/RFB/DetailsAcquisition.aspx?idlicitacion=${encoded}`;

  const docs: DocOriginalMp[] = [
    {
      id: "ficha-oficial",
      titulo: `Ficha Oficial y Anexos Adjuntos (${cleanCode})`,
      tipo: "Expediente Oficial Mercado Público",
      formato: "Portal ChileCompra",
      url: fichaDirecta,
    },
    {
      id: "bases-anexos",
      titulo: `Bases Administrativas, Técnicas y Anexos Originales (${cleanCode})`,
      tipo: "Repositorio de Adjuntos Originales",
      formato: "PDF / Anexos Oficiales",
      url: `https://www.mercadopublico.cl/BuscarLicitacion?codigo=${encoded}`,
    },
    {
      id: "ocds-record",
      titulo: `Registro Público OCDS ChileCompra (${cleanCode})`,
      tipo: "Datos Estructurados Oficiales",
      formato: "OCDS JSON",
      url: `https://api.mercadopublico.cl/APISOCDS/OCDS/tender/${encoded}`,
    },
  ];

  try {
    const res = await fetch(
      `https://api.mercadopublico.cl/APISOCDS/OCDS/tender/${encoded}`,
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(3000) },
    );
    if (res.ok) {
      const ocds = (await res.json()) as {
        releases?: Array<{
          tender?: {
            documents?: Array<{
              id?: string;
              title?: string;
              documentType?: string;
              format?: string;
              url?: string;
            }>;
          };
        }>;
      };
      const remoteDocs = ocds.releases?.[0]?.tender?.documents ?? [];
      for (const rd of remoteDocs) {
        if (rd?.url) {
          docs.unshift({
            id: rd.id || `doc-${docs.length}`,
            titulo: rd.title || "Documento Oficial Publicado",
            tipo: rd.documentType || "Adjunto Oficial",
            formato: rd.format || "PDF Oficial",
            url: rd.url,
          });
        }
      }
    }
  } catch {
    // Si OCDS no responde en 3s conservamos los enlaces oficiales directos a Mercado Público
  }

  return docs;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ codigo: string }> },
) {
  const { codigo } = await params;
  const proceso = await asegurarProcesoPorCodigo(codigo);
  const [{ empresa, documentos }, documentosOriginales] = await Promise.all([
    obtenerPerfilEmpresa(),
    obtenerDocumentosOriginalesMp(proceso.codigo, proceso.tipo),
  ]);
  const cruce = cruzarEmpresaConBases(empresa, documentos, proceso);
  return Response.json({ data: proceso, cruce, documentosOriginales });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ codigo: string }> },
) {
  const { codigo } = await params;
  const actual = await asegurarProcesoPorCodigo(codigo);
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  const patch: Record<string, unknown> = { updatedAt: new Date() };

  if (body.accion === "analizar") {
    const analisis = await analizarProcesoCincoBloques(actual);
    patch.analisisJson = JSON.stringify(analisis);
  }

  if (body.accion === "extraer_bases") {
    const generated = generarBasesMarkdownOficial({
      codigo: actual.codigo,
      nombre: actual.nombre,
      descripcion: actual.descripcion,
      tipo: actual.tipo,
      subtipo: actual.subtipo,
      comprador: actual.comprador,
      rutComprador: actual.rutComprador,
      comuna: actual.comuna,
      region: actual.region,
      monto: actual.monto,
      moneda: actual.moneda,
      items: actual.items,
      fechaPublicacion: actual.fechaPublicacion,
      fechaCierre: actual.fechaCierre,
      rubros: actual.rubros,
    });
    patch.basesMarkdown = generated.markdown;
    patch.adjuntosJson = JSON.stringify(generated.adjuntos);
  }

  if (typeof body.enSeguimiento === "boolean") {
    patch.enSeguimiento = body.enSeguimiento;
  }

  if (
    typeof body.etapaSeguimiento === "string" &&
    ETAPAS_RADAR.some((e) => e.id === body.etapaSeguimiento)
  ) {
    patch.etapaSeguimiento = body.etapaSeguimiento;
    patch.enSeguimiento = true;
  }

  if ("folioOferta" in body) {
    patch.folioOferta = body.folioOferta ? String(body.folioOferta).trim() : null;
  }
  if ("resolucion" in body) {
    patch.resolucion = body.resolucion ? String(body.resolucion).trim() : null;
  }
  if ("notasSeguimiento" in body) {
    patch.notasSeguimiento = body.notasSeguimiento ? String(body.notasSeguimiento) : null;
  }
  if ("checklist" in body && Array.isArray(body.checklist)) {
    patch.checklistJson = JSON.stringify(body.checklist);
  }

  const [updated] = await db
    .update(procesosMp)
    .set(patch)
    .where(eq(procesosMp.id, actual.id))
    .returning();

  // Si entró en seguimiento o cambió etapa, sincronizamos con CRM Radar (EspoCRM local)
  if (updated.enSeguimiento) {
    const [existingLead] = await db
      .select()
      .from(espoLeads)
      .where(eq(espoLeads.codigoProceso, updated.codigo));

    const etapaLabel = etapaInfo(updated.etapaSeguimiento).label;
    if (existingLead) {
      await db
        .update(espoLeads)
        .set({
          etapa: etapaLabel,
          notaStream: `Etapa actualizada a ${etapaLabel}${updated.folioOferta ? ` · Folio ${updated.folioOferta}` : ""}`,
        })
        .where(eq(espoLeads.id, existingLead.id));
    } else {
      await db.insert(espoLeads).values({
        nombre: updated.nombre,
        organismo: updated.comprador,
        codigoProceso: updated.codigo,
        etapa: etapaLabel,
        montoClp: updated.monto,
        probabilidad: updated.etapaSeguimiento === "adjudicada" ? 100 : 45,
        asignadoA: "Equipo Licitaciones",
        notaStream: `Agregado desde Ficha ${updated.codigo} en etapa ${etapaLabel}.`,
      });
    }
  }

  void syncAppV4Snapshot(`actualizar_proceso_${actual.codigo}`);
  const { empresa, documentos } = await obtenerPerfilEmpresa();
  const cruce = cruzarEmpresaConBases(empresa, documentos, updated);

  return Response.json({ data: updated, cruce });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ codigo: string }> },
) {
  const { codigo } = await params;
  const actual = await asegurarProcesoPorCodigo(codigo);
  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return Response.json({ error: "Selecciona un archivo PDF o texto para convertir a Markdown." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  let nuevoMd = "";
  let paginas = 1;

  if (file.name.toLowerCase().endsWith(".md") || file.type.startsWith("text/")) {
    nuevoMd = `# ${file.name}\n\n${buffer.toString("utf8")}`;
  } else {
    const parsed = await convertirPdfBufferAMarkdown(buffer, file.name);
    nuevoMd = parsed.markdown;
    paginas = parsed.paginas;
  }

  const prevAdjuntos: AdjuntoOficial[] = (() => {
    try {
      return actual.adjuntosJson ? (JSON.parse(actual.adjuntosJson) as AdjuntoOficial[]) : [];
    } catch {
      return [];
    }
  })();

  const nuevoAdjunto: AdjuntoOficial = {
    id: `${actual.codigo}-up-${Date.now()}`,
    nombre: file.name.replace(/\.[^.]+$/, "") + ".md",
    categoria: "Bases Técnicas / TDR",
    paginas,
    tamano: `${Math.max(1, Math.round(file.size / 1024))} KB`,
    contenidoMd: nuevoMd,
  };

  const adjuntosActualizados = [nuevoAdjunto, ...prevAdjuntos];
  const combinadoMd = `${nuevoMd}\n\n---\n\n${actual.basesMarkdown ?? ""}`;

  const [updated] = await db
    .update(procesosMp)
    .set({
      basesMarkdown: combinadoMd,
      adjuntosJson: JSON.stringify(adjuntosActualizados),
      updatedAt: new Date(),
    })
    .where(eq(procesosMp.id, actual.id))
    .returning();

  void syncAppV4Snapshot(`convertir_pdf_md_${actual.codigo}`);
  const { empresa, documentos } = await obtenerPerfilEmpresa();
  const cruce = cruzarEmpresaConBases(empresa, documentos, updated);

  return Response.json({ data: updated, cruce, adjuntoConvertido: nuevoAdjunto });
}
