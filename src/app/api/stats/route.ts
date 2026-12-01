import { db } from "@/db";
import { alertasNotificaciones, ordenesCompraMp } from "@/db/schema";
import {
  obtenerCuentas,
  obtenerDatosEspo,
  obtenerPerfilEmpresa,
  obtenerProcesosMp,
  obtenerRobotsYCron,
} from "@/lib/queries";
import { ETAPAS_RADAR } from "@/lib/domain";
import { obtenerEstadoRespaldoRapido } from "@/lib/backup-v4";
import { obtenerUltimoResultadoHorario } from "@/lib/hourly-processor";

export const dynamic = "force-dynamic";

export async function GET() {
  const [procesos, perfil, cuentas, robotsCron, espo, backup, ordenesRows, notifsRows] =
    await Promise.all([
      obtenerProcesosMp(),
      obtenerPerfilEmpresa(),
      obtenerCuentas(),
      obtenerRobotsYCron(),
      obtenerDatosEspo(),
      obtenerEstadoRespaldoRapido(),
      db.select().from(ordenesCompraMp),
      db.select().from(alertasNotificaciones),
    ]);

  const licitacionesArr = procesos.filter((p) => p.tipo === "licitacion");
  const convenioArr = procesos.filter((p) => p.tipo === "convenio_marco");
  const compraAgilArr = procesos.filter((p) => p.tipo === "compra_agil");

  const enSeguimiento = procesos.filter((p) => p.enSeguimiento);
  const etapas = ETAPAS_RADAR.map((et) => {
    const items = enSeguimiento.filter((p) => p.etapaSeguimiento === et.id);
    const leadsEtapa = espo.leads.filter(
      (l) => l.etapa.toLowerCase() === et.label.toLowerCase(),
    );
    const idsProcesos = new Set(items.map((p) => p.codigo));
    const extraLeads = leadsEtapa.filter(
      (l) => !l.codigoProceso || !idsProcesos.has(l.codigoProceso),
    );
    const cantidad = items.length + extraLeads.length;
    const montoTotal =
      items.reduce((acc, p) => acc + (p.monto || 0), 0) +
      extraLeads.reduce((acc, l) => acc + (l.montoClp || 0), 0);

    return {
      ...et,
      cantidad,
      montoTotal,
    };
  });

  const pipelineVentasTotal = etapas
    .filter((e) => e.id !== "desestimada")
    .reduce((acc, e) => acc + e.montoTotal, 0);

  const evaluacionesIaTotal = procesos.filter((p) => Boolean(p.analisisJson)).length;
  const alertasSinLeer = notifsRows.filter((n) => !n.leida).length;

  return Response.json({
    data: {
      indice: {
        total: procesos.length,
        montoTotal: procesos.reduce((acc, p) => acc + (p.monto || 0), 0),
        licitaciones: licitacionesArr.length,
        licitacionesMonto: licitacionesArr.reduce((acc, p) => acc + (p.monto || 0), 0),
        convenioMarco: convenioArr.length,
        convenioMonto: convenioArr.reduce((acc, p) => acc + (p.monto || 0), 0),
        compraAgil: compraAgilArr.length,
        compraAgilMonto: compraAgilArr.reduce((acc, p) => acc + (p.monto || 0), 0),
      },
      seguimiento: {
        total: enSeguimiento.length,
        montoTotal: enSeguimiento.reduce((acc, p) => acc + (p.monto || 0), 0),
        pipelineVentasTotal,
        etapas,
      },
      crmRadar: {
        sincronizadas: espo.leads.length,
        pipelineClp: espo.leads.reduce((acc, l) => acc + (l.montoClp || 0), 0),
      },
      miEmpresa: {
        razonSocial: perfil.empresa?.razonSocial ?? "GeoSolve SpA",
        rut: perfil.empresa?.rut ?? "",
        documentos: perfil.documentos.length,
      },
      cuentasTotal: cuentas.length,
      ordenesCompraTotal: ordenesRows.length,
      ordenesCompraMonto: ordenesRows.reduce((acc, o) => acc + (o.montoClp || 0), 0),
      evaluacionesIaTotal,
      alertasSinLeer,
      robotsActivos: robotsCron.robots.filter((r) => r.estado === "activo").length,
      cronsActivos: robotsCron.crons.filter((c) => c.activo).length,
      ultimoCicloHorario: obtenerUltimoResultadoHorario(),
      backupV4: backup,
      destacados: procesos.slice(0, 6),
    },
  });
}
