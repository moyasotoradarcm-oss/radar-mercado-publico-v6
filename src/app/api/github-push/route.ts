import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { registroProcesamiento } from "@/db/schema";
import { listarArchivosCodigoFuente, syncAppV4Snapshot } from "@/lib/backup-v4";

const execFileAsync = promisify(execFile);

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    accion?: "revisar" | "subir";
    repo?: string;
    owner?: string;
    token?: string;
  };

  const token = (
    body.token?.trim() ||
    process.env.GITHUB_TOKEN ||
    process.env.GH_TOKEN ||
    ""
  ).trim();

  if (!token) {
    return Response.json(
      {
        error:
          "Pega primero el código secreto de tu token (github_pat_...) en la primera caja blanca.",
      },
      { status: 400 },
    );
  }

  const accion = body.accion || "subir";
  const repoName = (body.repo || "radar-mercado-publico-v6").trim();
  let owner = (body.owner || "moyasotoradarcm-oss").trim();

  try {
    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
      },
    });
    if (userRes.ok) {
      const ghUser = (await userRes.json()) as { login?: string };
      if (ghUser.login) owner = ghUser.login;
    }
  } catch {
    // Usar owner por defecto
  }

  // Modo REVISAR: inspecciona el repositorio privado o público con el token sin guardar el token
  if (accion === "revisar") {
    const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repoName}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
      },
    });

    if (!repoRes.ok) {
      return Response.json(
        {
          error: `GitHub respondió HTTP ${repoRes.status}: verifica que el repositorio '${owner}/${repoName}' exista y esté incluido en el permiso de tu token.`,
        },
        { status: 400 },
      );
    }

    const repoInfo = (await repoRes.json()) as {
      full_name: string;
      private: boolean;
      default_branch: string;
      updated_at: string;
      pushed_at: string;
      size: number;
    };

    const contentsRes = await fetch(
      `https://api.github.com/repos/${owner}/${repoName}/contents`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
        },
      },
    );

    let itemsRaiz: string[] = [];
    if (contentsRes.ok) {
      const arr = (await contentsRes.json()) as Array<{ name: string; type: string }>;
      if (Array.isArray(arr)) {
        itemsRaiz = arr.map((x) => `${x.name}${x.type === "dir" ? "/" : ""}`);
      }
    }

    const resumen = `Repositorio ${repoInfo.full_name} (${repoInfo.private ? "Privado" : "Público"}) · Rama: ${repoInfo.default_branch} · Tamaño: ${repoInfo.size} KB · Raíz (${itemsRaiz.length}): ${itemsRaiz.join(", ") || "vacío"}`;

    await db.insert(registroProcesamiento).values({
      modulo: "revision_github_v6",
      estado: "ok",
      cantidad: itemsRaiz.length,
      detalle: resumen,
    });

    return Response.json({
      ok: true,
      url: `https://github.com/${repoInfo.full_name}`,
      diagnostico: resumen,
      vacio: itemsRaiz.length === 0,
      itemsRaiz,
    });
  }

  // Modo SUBIR: empaqueta los archivos limpios + respaldo BD y hace git push
  const estado = await syncAppV4Snapshot("push_github_v6");
  const workDir = "/tmp/gh-push-v6";
  await fs.rm(workDir, { recursive: true, force: true });
  await fs.mkdir(path.join(workDir, "datos"), { recursive: true });

  const archivos = await listarArchivosCodigoFuente();
  for (const a of archivos) {
    const dest = path.join(workDir, a.ruta);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, a.contenido, "utf8");
  }

  try {
    await fs.copyFile(
      path.join(estado.rutaDatosRadar, "radar-oportunidades-db.json"),
      path.join(workDir, "datos", "radar-oportunidades-v6-db.json"),
    );
  } catch {
    // opcional
  }

  await fs.writeFile(
    path.join(workDir, ".env.example"),
    'DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/app_db"\n',
    "utf8",
  );

  try {
    const remoteUrl = `https://x-access-token:${encodeURIComponent(token)}@github.com/${owner}/${repoName}.git`;
    await execFileAsync("git", ["init", "-b", "main"], { cwd: workDir });
    await execFileAsync("git", ["config", "user.name", "Radar Comercial V6"], { cwd: workDir });
    await execFileAsync("git", ["config", "user.email", "radar@geosolve.cl"], { cwd: workDir });
    await execFileAsync("git", ["add", "."], { cwd: workDir });
    await execFileAsync(
      "git",
      [
        "commit",
        "-m",
        "Versión V6 completa: Radar Comercial + CRM Chile (es_CL, CLP/UF, 9 colores Google, Debian 13 LAN)",
      ],
      { cwd: workDir },
    );
    await execFileAsync("git", ["push", "--force", remoteUrl, "main"], { cwd: workDir });
  } catch (err) {
    await fs.rm(workDir, { recursive: true, force: true });
    return Response.json(
      {
        error:
          "No se pudo subir a GitHub. Verifica que el token tenga 'Contents: Read and write' sobre 'radar-mercado-publico-v6'.",
        detalle: err instanceof Error ? err.message.replace(token, "***") : "Error git push",
      },
      { status: 400 },
    );
  }

  await fs.rm(workDir, { recursive: true, force: true });

  await db.insert(registroProcesamiento).values({
    modulo: "subida_github_v6",
    estado: "ok",
    cantidad: archivos.length,
    detalle: `Subidos ${archivos.length} archivos + respaldo BD a ${owner}/${repoName}.`,
  });

  return Response.json({
    ok: true,
    url: `https://github.com/${owner}/${repoName}`,
    archivosSubidos: archivos.length,
  });
}
