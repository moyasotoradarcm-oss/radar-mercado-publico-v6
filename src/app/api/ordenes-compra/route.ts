import { NextRequest } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { ordenesCompraMp } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";
import { matchesSearchQuery } from "@/lib/domain";
import { syncAppV4Snapshot } from "@/lib/backup-v4";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  await ensureSeeded();
  const sp = new URL(request.url).searchParams;
  const q = sp.get("q") ?? "";
  const desde = sp.get("desde") ?? "";
  const hasta = sp.get("hasta") ?? "";

  let rows = await db
    .select()
    .from(ordenesCompraMp)
    .orderBy(desc(ordenesCompraMp.fechaEnvio));

  if (q.trim()) {
    rows = rows.filter((r) =>
      matchesSearchQuery(
        `${r.codigo} ${r.nombre} ${r.organismo} ${r.proveedor} ${r.comuna ?? ""} ${r.contactoNombre ?? ""} ${r.contactoEmail ?? ""}`,
        q,
      ),
    );
  }
  if (desde) {
    const d0 = new Date(`${desde}T00:00:00`);
    if (!Number.isNaN(d0.getTime())) {
      rows = rows.filter((r) => new Date(r.fechaEnvio) >= d0);
    }
  }
  if (hasta) {
    const d1 = new Date(`${hasta}T23:59:59`);
    if (!Number.isNaN(d1.getTime())) {
      rows = rows.filter((r) => new Date(r.fechaEnvio) <= d1);
    }
  }

  const montoTotal = rows.reduce((acc, r) => acc + (r.montoClp || 0), 0);
  return Response.json({ data: rows, total: rows.length, montoTotal });
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export async function POST(request: NextRequest) {
  await ensureSeeded();
  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Selecciona un archivo CSV de Órdenes de Compra." }, { status: 400 });
  }

  const text = await file.text();
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return Response.json({ error: "El archivo CSV no contiene filas suficientes." }, { status: 400 });
  }

  const delimiter = lines[0].includes(";") ? ";" : ",";
  const headers = splitCsvLine(lines[0], delimiter).map((h) => h.toLowerCase());

  const idxCodigo = headers.findIndex((h) => h.includes("numero") || h.includes("codigo") || h === "id");
  const idxNombre = headers.findIndex((h) => h.includes("nombre"));
  const idxOrg = headers.findIndex((h) => h.includes("razon_social") || h.includes("organismo") || h.includes("demandante") || h.includes("unidad"));
  const idxProv = headers.findIndex((h) => h.includes("proveedor"));
  const idxComuna = headers.findIndex((h) => h.includes("comuna"));
  const idxContacto = headers.findIndex((h) => h.includes("nombre_completo") || h.includes("contacto"));
  const idxEmail = headers.findIndex((h) => h.includes("mail") || h.includes("correo"));
  const idxFono = headers.findIndex((h) => h.includes("fono") || h.includes("telefono"));
  const idxMonto = headers.findIndex((h) => h.includes("neto_clp") || h.includes("total") || h.includes("monto"));

  let importadas = 0;
  for (let i = 1; i < Math.min(lines.length, 301); i += 1) {
    const cols = splitCsvLine(lines[i], delimiter);
    const codigo = (cols[idxCodigo] || `OC-IMP-${Date.now()}-${i}`).trim();
    const nombre = (cols[idxNombre] || "Orden de Compra Importada").trim();
    const organismo = (cols[idxOrg] || "Organismo Comprador").trim();
    const proveedor = (cols[idxProv] || "Proveedor Adjudicado").trim();
    const rawMonto = (cols[idxMonto] || "0").replace(/[^\d.-]/g, "");
    const montoClp = Math.max(0, Math.round(Number(rawMonto) || 0));

    if (!codigo) continue;
    await db
      .insert(ordenesCompraMp)
      .values({
        codigo,
        nombre,
        organismo,
        unidadCompra: organismo,
        proveedor,
        comuna: idxComuna >= 0 ? cols[idxComuna] || "Santiago" : "Santiago",
        region: "Chile",
        contactoNombre: idxContacto >= 0 ? cols[idxContacto] || null : null,
        contactoEmail: idxEmail >= 0 ? cols[idxEmail] || null : null,
        contactoTelefono: idxFono >= 0 ? cols[idxFono] || null : null,
        montoClp,
        fechaEnvio: new Date(),
      })
      .onConflictDoNothing({ target: ordenesCompraMp.codigo });
    importadas += 1;
  }

  void syncAppV4Snapshot("importar_csv_ordenes_compra");
  return Response.json({ ok: true, importadas });
}
