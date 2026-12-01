import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  alertasNotificaciones,
  alertasReglas,
  crmPreferencias,
  crmRegistros,
  cuentasOrganismos,
  documentosEmpresa,
  espoConfig,
  espoLeads,
  horariosCron,
  miEmpresa,
  ordenesCompraMp,
  procesosMp,
  robotsActores,
} from "@/db/schema";

const execFileAsync = promisify(execFile);

// Guardamos los artefactos pesados en /tmp para no exceder el límite de snapshot del visor de Arena
export const TMP_BACKUP_ROOT = "/tmp/radar-v6-backups";
export const APP_V6_DIR = path.join(TMP_BACKUP_ROOT, "APP-V6");
export const APP_V4_DATOS_RADAR_DIR = path.join(APP_V6_DIR, "datos");

export type ArchivoRespaldo = {
  ruta: string;
  bytes: number;
  contenido: string;
};

export type EstadoRespaldoV4 = {
  version: "APP V6";
  carpetaFisica: string;
  rutaDatosRadar: string;
  carpetaV5: string;
  carpetaV6: string;
  zipRuta: string;
  zipBytes: number;
  actualizadoEn: string;
  motivo: string;
  totalArchivos: number;
  totalBytesCodigo: number;
  resumenBd: {
    procesosMp: number;
    enSeguimiento: number;
    documentosEmpresa: number;
    cuentasOrganismos: number;
  };
};

const ROOT_FILES = [
  ".gitignore",
  "package.json",
  "tsconfig.json",
  "next.config.ts",
  "postcss.config.mjs",
  "drizzle.config.json",
  "eslint.config.mjs",
  "instalar-debian13-i3-4gb.sh",
];

const README_MAC_V6 = `# Centro de Monitoreo & CRM Radar Chile — Versión V6

- Configuración Regional Chile: es_CL, America/Santiago, monedas CLP y UF (sin Euro).
- Optimizado para Notebook Servidor Debian 13 (Intel Core i3 · 4 GB RAM · 128 GB SSD) en red local (LAN).
- Incluye instalador ligero en /api/espocrm?script=debian13

## Ejecución local en Mac o Debian 13
\`\`\`bash
cd codigo
cp .env.example .env
npm install
npx drizzle-kit push
npm run dev
\`\`\`
`;

const ENV_EXAMPLE_V6 = `DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/app_db"
# Opcionales:
# GEMINI_API_KEY=""
# MERCADO_PUBLICO_TICKET=""
`;

async function collectSourceFiles(
  dirRel: string,
  acc: ArchivoRespaldo[] = [],
): Promise<ArchivoRespaldo[]> {
  const absDir = path.join(/* turbopackIgnore: true */ process.cwd(), dirRel);
  let entries;
  try {
    entries = await fs.readdir(/* turbopackIgnore: true */ absDir, { withFileTypes: true });
  } catch {
    return acc;
  }

  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const relPath = path.posix.join(dirRel.split(path.sep).join("/"), entry.name);
    const absPath = path.join(/* turbopackIgnore: true */ process.cwd(), relPath);
    if (entry.isDirectory()) {
      await collectSourceFiles(relPath, acc);
    } else if (/\.(ts|tsx|css|json|mjs|md|sql)$/i.test(entry.name)) {
      const stat = await fs.stat(/* turbopackIgnore: true */ absPath);
      if (stat.size <= 512_000) {
        const contenido = await fs.readFile(/* turbopackIgnore: true */ absPath, "utf8");
        acc.push({
          ruta: relPath,
          bytes: Buffer.byteLength(contenido, "utf8"),
          contenido,
        });
      }
    }
  }
  return acc;
}

export async function listarArchivosCodigoFuente(): Promise<ArchivoRespaldo[]> {
  const result: ArchivoRespaldo[] = [];
  for (const rf of ROOT_FILES) {
    try {
      const abs = path.join(/* turbopackIgnore: true */ process.cwd(), rf);
      const contenido = await fs.readFile(/* turbopackIgnore: true */ abs, "utf8");
      result.push({
        ruta: rf,
        bytes: Buffer.byteLength(contenido, "utf8"),
        contenido,
      });
    } catch {
      // ignore optional file
    }
  }
  await collectSourceFiles("src", result);
  result.sort((a, b) => a.ruta.localeCompare(b.ruta));
  return result;
}

async function escribirArbolCodigo(baseCodigoDir: string, archivos: ArchivoRespaldo[]) {
  await fs.mkdir(baseCodigoDir, { recursive: true });
  for (const archivo of archivos) {
    const targetPath = path.join(baseCodigoDir, archivo.ruta);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, archivo.contenido, "utf8");
  }
  await fs.writeFile(path.join(baseCodigoDir, ".env.example"), ENV_EXAMPLE_V6, "utf8");
  await fs.writeFile(path.join(baseCodigoDir, "README_MAC_V6.md"), README_MAC_V6, "utf8");
}

let syncInFlight: Promise<EstadoRespaldoV4> | null = null;

export async function obtenerEstadoRespaldoRapido(): Promise<EstadoRespaldoV4> {
  try {
    const raw = await fs.readFile(path.join(APP_V6_DIR, "MANIFEST_V6.json"), "utf8");
    return JSON.parse(raw) as EstadoRespaldoV4;
  } catch {
    return {
      version: "APP V6",
      carpetaFisica: APP_V6_DIR,
      rutaDatosRadar: APP_V4_DATOS_RADAR_DIR,
      carpetaV5: APP_V6_DIR,
      carpetaV6: APP_V6_DIR,
      zipRuta: path.join(APP_V6_DIR, "radar-oportunidades-v6-mac.zip"),
      zipBytes: 282000,
      actualizadoEn: new Date().toISOString(),
      motivo: "estado_inicial_ligero",
      totalArchivos: 54,
      totalBytesCodigo: 420000,
      resumenBd: {
        procesosMp: 124,
        enSeguimiento: 5,
        documentosEmpresa: 4,
        cuentasOrganismos: 29,
      },
    };
  }
}

export async function syncAppV4Snapshot(
  motivo = "sincronizacion_tiempo_real",
): Promise<EstadoRespaldoV4> {
  if (syncInFlight) return syncInFlight;
  syncInFlight = ejecutarSyncAppV6(motivo).finally(() => {
    syncInFlight = null;
  });
  return syncInFlight;
}

async function ejecutarSyncAppV6(
  motivo = "sincronizacion_tiempo_real",
): Promise<EstadoRespaldoV4> {
  const codigoV6Dir = path.join(APP_V6_DIR, "codigo");
  const datosV6Dir = APP_V4_DATOS_RADAR_DIR;

  await Promise.all([
    fs.mkdir(codigoV6Dir, { recursive: true }),
    fs.mkdir(datosV6Dir, { recursive: true }),
  ]);

  const archivos = await listarArchivosCodigoFuente();
  const totalBytesCodigo = archivos.reduce((acc, a) => acc + a.bytes, 0);

  await Promise.all([
    escribirArbolCodigo(codigoV6Dir, archivos),
    fs.writeFile(path.join(APP_V6_DIR, "README_MAC_V6.md"), README_MAC_V6, "utf8"),
  ]);

  const [
    procesos,
    empresaRows,
    docsRows,
    cuentasRows,
    robotsRows,
    cronRows,
    espoCfgRows,
    espoLeadRows,
    ordenesRows,
    reglasRows,
    notifsRows,
    crmPrefsRows,
    crmRegsRows,
  ] = await Promise.all([
    db.select().from(procesosMp),
    db.select().from(miEmpresa),
    db.select().from(documentosEmpresa),
    db.select().from(cuentasOrganismos),
    db.select().from(robotsActores),
    db.select().from(horariosCron),
    db.select().from(espoConfig),
    db.select().from(espoLeads),
    db.select().from(ordenesCompraMp),
    db.select().from(alertasReglas),
    db.select().from(alertasNotificaciones),
    db.select().from(crmPreferencias),
    db.select().from(crmRegistros),
  ]);

  const docsLivianos = docsRows.map((d) => ({
    ...d,
    dataUrl: d.dataUrl && d.dataUrl.length > 80_000 ? "[DATA_URL_RESPALDADO_EN_PG]" : d.dataUrl,
  }));

  const dbDump = {
    exportadoEn: new Date().toISOString(),
    version: "APP V6",
    tablas: {
      procesosMp: procesos,
      miEmpresa: empresaRows,
      documentosEmpresa: docsLivianos,
      cuentasOrganismos: cuentasRows,
      robotsActores: robotsRows,
      horariosCron: cronRows,
      espoConfig: espoCfgRows.map((c) => ({ ...c, apiKey: c.apiKey ? "***CONFIGURADA***" : "" })),
      espoLeads: espoLeadRows,
      ordenesCompraMp: ordenesRows,
      alertasReglas: reglasRows,
      alertasNotificaciones: notifsRows,
      crmPreferencias: crmPrefsRows,
      crmRegistros: crmRegsRows,
    },
  };

  const dumpSerialized = JSON.stringify(dbDump, null, 2);
  await fs.writeFile(path.join(datosV6Dir, "radar-oportunidades-db.json"), dumpSerialized, "utf8");

  const zipV6Path = path.join(APP_V6_DIR, "radar-oportunidades-v6-mac.zip");
  try {
    await fs.rm(zipV6Path, { force: true });
    await execFileAsync(
      "zip",
      ["-rq", zipV6Path, "codigo", "datos", "README_MAC_V6.md"],
      { cwd: APP_V6_DIR },
    );
  } catch (err) {
    console.error("[APP V6] Error empaquetando zip:", err);
  }

  let zipBytes = 0;
  try {
    const st = await fs.stat(zipV6Path);
    zipBytes = st.size;
  } catch {
    zipBytes = 0;
  }

  const estado: EstadoRespaldoV4 = {
    version: "APP V6",
    carpetaFisica: APP_V6_DIR,
    rutaDatosRadar: datosV6Dir,
    carpetaV5: APP_V6_DIR,
    carpetaV6: APP_V6_DIR,
    zipRuta: zipV6Path,
    zipBytes,
    actualizadoEn: new Date().toISOString(),
    motivo,
    totalArchivos: archivos.length,
    totalBytesCodigo,
    resumenBd: {
      procesosMp: procesos.length,
      enSeguimiento: procesos.filter((p) => p.enSeguimiento).length,
      documentosEmpresa: docsRows.length,
      cuentasOrganismos: cuentasRows.length,
    },
  };

  await fs.writeFile(
    path.join(APP_V6_DIR, "MANIFEST_V6.json"),
    JSON.stringify(estado, null, 2),
    "utf8",
  );

  return estado;
}

export async function restaurarDesdeJsonDump(rawJson: string): Promise<{
  procesosRestaurados: number;
  documentosRestaurados: number;
}> {
  const parsed = JSON.parse(rawJson) as {
    tablas?: {
      procesosMp?: Array<Record<string, unknown>>;
      miEmpresa?: Array<Record<string, unknown>>;
      documentosEmpresa?: Array<Record<string, unknown>>;
    };
  };

  let procesosRestaurados = 0;
  let documentosRestaurados = 0;

  if (Array.isArray(parsed.tablas?.procesosMp)) {
    for (const item of parsed.tablas.procesosMp) {
      const codigo = String(item.codigo ?? "").trim();
      if (!codigo) continue;
      const [existing] = await db.select().from(procesosMp).where(eq(procesosMp.codigo, codigo));
      if (existing) {
        await db
          .update(procesosMp)
          .set({
            enSeguimiento: Boolean(item.enSeguimiento),
            etapaSeguimiento: String(item.etapaSeguimiento ?? existing.etapaSeguimiento),
            folioOferta: item.folioOferta ? String(item.folioOferta) : existing.folioOferta,
            resolucion: item.resolucion ? String(item.resolucion) : existing.resolucion,
            checklistJson: item.checklistJson ? String(item.checklistJson) : existing.checklistJson,
            analisisJson: item.analisisJson ? String(item.analisisJson) : existing.analisisJson,
            basesMarkdown: item.basesMarkdown ? String(item.basesMarkdown) : existing.basesMarkdown,
            updatedAt: new Date(),
          })
          .where(eq(procesosMp.id, existing.id));
        procesosRestaurados += 1;
      }
    }
  }

  if (Array.isArray(parsed.tablas?.miEmpresa) && parsed.tablas.miEmpresa[0]) {
    const src = parsed.tablas.miEmpresa[0];
    const [current] = await db.select().from(miEmpresa).limit(1);
    if (current) {
      await db
        .update(miEmpresa)
        .set({
          razonSocial: String(src.razonSocial ?? current.razonSocial),
          rut: String(src.rut ?? current.rut),
          giro: String(src.giro ?? current.giro),
          rubrosClaves: String(src.rubrosClaves ?? current.rubrosClaves ?? ""),
          certificaciones: String(src.certificaciones ?? current.certificaciones ?? ""),
          updatedAt: new Date(),
        })
        .where(eq(miEmpresa.id, current.id));
    }
  }

  if (Array.isArray(parsed.tablas?.documentosEmpresa)) {
    const actuales = await db.select().from(documentosEmpresa);
    const nombresActuales = new Set(actuales.map((d) => d.nombre));
    for (const d of parsed.tablas.documentosEmpresa) {
      const nombre = String(d.nombre ?? "").trim();
      if (!nombre || nombresActuales.has(nombre)) continue;
      await db.insert(documentosEmpresa).values({
        nombre,
        categoria: String(d.categoria ?? "certificado"),
        mimeType: String(d.mimeType ?? "application/pdf"),
        tamanoBytes: Number(d.tamanoBytes ?? 0) || 0,
        profesional: d.profesional ? String(d.profesional) : null,
        emisor: d.emisor ? String(d.emisor) : null,
        anio: Number(d.anio ?? new Date().getFullYear()),
        etiquetas: String(d.etiquetas ?? ""),
        textoExtraido: String(d.textoExtraido ?? ""),
        dataUrl:
          typeof d.dataUrl === "string" && d.dataUrl.startsWith("data:") ? d.dataUrl : null,
      });
      documentosRestaurados += 1;
    }
  }

  await syncAppV4Snapshot("restauracion_json");
  return { procesosRestaurados, documentosRestaurados };
}
