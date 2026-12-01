import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { NextRequest } from "next/server";

const execFileAsync = promisify(execFile);

export const dynamic = "force-dynamic";

const BASE_IMPORT_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), "versiones-mac");

function sanitizeRelPath(rawPath: string): string {
  const normalized = rawPath.replace(/\\/g, "/").replace(/^\/+/, "");
  const parts = normalized.split("/").filter((seg) => seg && seg !== "." && seg !== "..");
  return parts.join("/");
}

async function listUploadedTree(
  dirAbs: string,
  prefix = "",
  acc: Array<{ ruta: string; bytes: number }> = [],
): Promise<Array<{ ruta: string; bytes: number }>> {
  let entries;
  try {
    entries = await fs.readdir(/* turbopackIgnore: true */ dirAbs, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === ".git") {
      continue;
    }
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(/* turbopackIgnore: true */ dirAbs, entry.name);
    if (entry.isDirectory()) {
      await listUploadedTree(full, rel, acc);
    } else {
      const st = await fs.stat(/* turbopackIgnore: true */ full);
      acc.push({ ruta: rel, bytes: st.size });
    }
  }
  return acc;
}

export async function GET() {
  await fs.mkdir(BASE_IMPORT_DIR, { recursive: true });
  const archivos = await listUploadedTree(BASE_IMPORT_DIR);
  archivos.sort((a, b) => a.ruta.localeCompare(b.ruta));
  return Response.json({
    data: {
      carpetaServidor: BASE_IMPORT_DIR,
      totalArchivos: archivos.length,
      archivos: archivos.slice(0, 300),
    },
  });
}

export async function POST(request: NextRequest) {
  await fs.mkdir(BASE_IMPORT_DIR, { recursive: true });
  const formData = await request.formData();
  const loteNombre = sanitizeRelPath(String(formData.get("lote") ?? "importacion-mac")) || "importacion-mac";
  const files = formData.getAll("files");
  const paths = formData.getAll("paths").map((p) => String(p));

  let guardados = 0;
  const zipsExtraidos: string[] = [];

  for (let i = 0; i < files.length; i += 1) {
    const item = files[i];
    if (!(item instanceof File)) continue;

    const rawRel = paths[i] && paths[i].trim() ? paths[i] : item.name;
    const safeRel = sanitizeRelPath(rawRel);
    if (!safeRel) continue;
    if (
      safeRel.includes("/node_modules/") ||
      safeRel.includes("/.next/") ||
      safeRel.includes("/.git/")
    ) {
      continue;
    }

    const buffer = Buffer.from(await item.arrayBuffer());

    if (item.name.toLowerCase().endsWith(".zip")) {
      const zipBaseName = item.name.replace(/\.zip$/i, "");
      const destZipFolder = path.join(
        /* turbopackIgnore: true */ BASE_IMPORT_DIR,
        sanitizeRelPath(zipBaseName) || loteNombre,
      );
      await fs.mkdir(/* turbopackIgnore: true */ destZipFolder, { recursive: true });
      const zipFilePath = path.join(
        /* turbopackIgnore: true */ BASE_IMPORT_DIR,
        sanitizeRelPath(item.name),
      );
      await fs.writeFile(/* turbopackIgnore: true */ zipFilePath, buffer);
      try {
        await execFileAsync("unzip", [
          "-oq",
          zipFilePath,
          "-d",
          destZipFolder,
          "-x",
          "*/node_modules/*",
          "node_modules/*",
          "*/.next/*",
          ".next/*",
          "__MACOSX/*",
        ]);
        zipsExtraidos.push(destZipFolder);
      } catch (err) {
        console.error("[importar-version] Error descomprimiendo zip:", err);
      }
      guardados += 1;
    } else {
      const targetPath = path.join(/* turbopackIgnore: true */ BASE_IMPORT_DIR, safeRel);
      await fs.mkdir(/* turbopackIgnore: true */ path.dirname(targetPath), { recursive: true });
      await fs.writeFile(/* turbopackIgnore: true */ targetPath, buffer);
      guardados += 1;
    }
  }

  const archivos = await listUploadedTree(BASE_IMPORT_DIR);
  archivos.sort((a, b) => a.ruta.localeCompare(b.ruta));

  await fs.writeFile(
    path.join(BASE_IMPORT_DIR, "ULTIMA_IMPORTACION.json"),
    JSON.stringify(
      {
        importadoEn: new Date().toISOString(),
        guardadosEnLote: guardados,
        zipsExtraidos,
        totalArchivosEnServidor: archivos.length,
      },
      null,
      2,
    ),
    "utf8",
  );

  return Response.json({
    data: {
      carpetaServidor: BASE_IMPORT_DIR,
      guardados,
      zipsExtraidos,
      totalArchivos: archivos.length,
      archivos: archivos.slice(0, 300),
    },
  });
}
