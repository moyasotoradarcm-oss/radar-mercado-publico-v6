import { NextRequest } from "next/server";
import { db } from "@/db";
import { documentosEmpresa, miEmpresa } from "@/db/schema";
import { eq } from "drizzle-orm";
import { asegurarProcesoPorCodigo, obtenerPerfilEmpresa, obtenerProcesosMp } from "@/lib/queries";
import { convertirPdfBufferAMarkdown, cruzarEmpresaConBases } from "@/lib/mercado-publico";
import { syncAppV4Snapshot } from "@/lib/backup-v4";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const codigo = new URL(request.url).searchParams.get("codigo");
  const { empresa, documentos } = await obtenerPerfilEmpresa();
  const procesosDisponibles = await obtenerProcesosMp();

  let cruce = null;
  if (codigo) {
    const proc = await asegurarProcesoPorCodigo(codigo);
    cruce = cruzarEmpresaConBases(empresa, documentos, proc);
  } else if (procesosDisponibles[0]) {
    cruce = cruzarEmpresaConBases(empresa, documentos, procesosDisponibles[0]);
  }

  return Response.json({
    data: {
      empresa,
      documentos,
      cruce,
      procesosResumen: procesosDisponibles.slice(0, 25).map((p) => ({
        codigo: p.codigo,
        nombre: p.nombre,
        comprador: p.comprador,
        tipo: p.tipo,
        monto: p.monto,
      })),
    },
  });
}

export async function PUT(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const { empresa } = await obtenerPerfilEmpresa();

  const values = {
    razonSocial: String(body.razonSocial ?? empresa?.razonSocial ?? "Geosolve Ingeniería SpA").trim(),
    rut: String(body.rut ?? empresa?.rut ?? "76.842.910-4").trim(),
    giro: String(body.giro ?? empresa?.giro ?? "").trim(),
    region: String(body.region ?? empresa?.region ?? "Región Metropolitana").trim(),
    comuna: String(body.comuna ?? empresa?.comuna ?? "Providencia").trim(),
    sitioWeb: String(body.sitioWeb ?? empresa?.sitioWeb ?? "").trim(),
    emailContacto: String(body.emailContacto ?? empresa?.emailContacto ?? "").trim(),
    estadoChileProveedores: String(
      body.estadoChileProveedores ?? empresa?.estadoChileProveedores ?? "Hábil",
    ).trim(),
    rubrosClaves: String(body.rubrosClaves ?? empresa?.rubrosClaves ?? "").trim(),
    certificaciones: String(body.certificaciones ?? empresa?.certificaciones ?? "").trim(),
    experienciaResumen: String(body.experienciaResumen ?? empresa?.experienciaResumen ?? "").trim(),
    updatedAt: new Date(),
  };

  let saved;
  if (empresa) {
    [saved] = await db
      .update(miEmpresa)
      .set(values)
      .where(eq(miEmpresa.id, empresa.id))
      .returning();
  } else {
    [saved] = await db.insert(miEmpresa).values(values).returning();
  }

  void syncAppV4Snapshot("actualizar_mi_empresa");
  return Response.json({ data: saved });
}

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return Response.json(
      { error: "Selecciona un archivo PDF o imagen (JPG, PNG, WEBP, HEIC, etc.)." },
      { status: 400 },
    );
  }

  const categoria = String(formData.get("categoria") ?? "certificado");
  const profesional = String(formData.get("profesional") ?? "").trim() || null;
  const emisor = String(formData.get("emisor") ?? "").trim() || null;
  const etiquetas = String(formData.get("etiquetas") ?? "").trim();

  const buffer = Buffer.from(await file.arrayBuffer());
  const mime = file.type || "application/octet-stream";
  let textoExtraido = "";

  if (mime === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
    const parsed = await convertirPdfBufferAMarkdown(buffer, file.name);
    textoExtraido = parsed.markdown.slice(0, 8000);
  } else if (mime.startsWith("text/") || file.name.toLowerCase().endsWith(".md")) {
    textoExtraido = buffer.toString("utf8").slice(0, 8000);
  } else {
    textoExtraido = `Imagen / acreditación digital cargada (${file.name}, ${mime}). Etiquetas: ${etiquetas || categoria}.`;
  }

  // Guardamos vista previa en base64 si es menor a 1.5 MB (imágenes o PDFs livianos)
  const dataUrl =
    buffer.byteLength <= 1_500_000
      ? `data:${mime};base64,${buffer.toString("base64")}`
      : null;

  const [created] = await db
    .insert(documentosEmpresa)
    .values({
      nombre: file.name,
      categoria,
      mimeType: mime,
      tamanoBytes: buffer.byteLength,
      profesional,
      emisor,
      anio: new Date().getFullYear(),
      etiquetas: etiquetas || file.name.replace(/[_.-]/g, " "),
      textoExtraido,
      dataUrl,
    })
    .returning();

  void syncAppV4Snapshot("subir_documento_mi_empresa");
  return Response.json({ data: created }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const docId = Number(new URL(request.url).searchParams.get("docId"));
  if (!Number.isFinite(docId)) {
    return Response.json({ error: "ID de documento inválido" }, { status: 400 });
  }
  await db.delete(documentosEmpresa).where(eq(documentosEmpresa.id, docId));
  void syncAppV4Snapshot("eliminar_documento_mi_empresa");
  return Response.json({ ok: true });
}
