import {
  bigint,
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const procesosMp = pgTable("procesos_mp", {
  id: serial("id").primaryKey(),
  codigo: text("codigo").notNull().unique(),
  nombre: text("nombre").notNull(),
  descripcion: text("descripcion").notNull(),
  tipo: text("tipo").notNull().default("licitacion"), // licitacion | convenio_marco | compra_agil
  subtipo: text("subtipo").notNull().default("LP"), // LP | LE | LQ | LR | CM | CA
  estado: text("estado").notNull().default("Publicada"),
  monto: bigint("monto", { mode: "number" }).notNull().default(0),
  moneda: text("moneda").notNull().default("CLP"),
  comprador: text("comprador").notNull(),
  rutComprador: text("rut_comprador").notNull().default("60.000.000-0"),
  comuna: text("comuna").default("Santiago"),
  region: text("region").default("Región Metropolitana"),
  items: integer("items").notNull().default(1),
  fechaPublicacion: timestamp("fecha_publicacion", { withTimezone: true }).defaultNow().notNull(),
  fechaCierre: timestamp("fecha_cierre", { withTimezone: true }).defaultNow().notNull(),
  urlMercadoPublico: text("url_mercado_publico"),
  rubros: text("rubros").default(""),
  basesMarkdown: text("bases_markdown"),
  analisisJson: text("analisis_json"),
  adjuntosJson: text("adjuntos_json"),
  enSeguimiento: boolean("en_seguimiento").notNull().default(false),
  etapaSeguimiento: text("etapa_seguimiento").notNull().default("interes"), // interes | tdr | preparando | enviada | adjudicada | desestimada
  folioOferta: text("folio_oferta"),
  resolucion: text("resolucion"),
  checklistJson: text("checklist_json"),
  notasSeguimiento: text("notas_seguimiento"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const miEmpresa = pgTable("mi_empresa", {
  id: serial("id").primaryKey(),
  razonSocial: text("razon_social").notNull(),
  rut: text("rut").notNull(),
  giro: text("giro").notNull(),
  region: text("region").default("Región Metropolitana"),
  comuna: text("comuna").default("Providencia"),
  sitioWeb: text("sitio_web"),
  emailContacto: text("email_contacto"),
  estadoChileProveedores: text("estado_chileproveedores").default("Hábil"),
  rubrosClaves: text("rubros_claves").default(""),
  certificaciones: text("certificaciones").default(""),
  experienciaResumen: text("experiencia_resumen").default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const documentosEmpresa = pgTable("documentos_empresa", {
  id: serial("id").primaryKey(),
  nombre: text("nombre").notNull(),
  categoria: text("categoria").notNull().default("certificado"), // cv | certificado | titulo | curso | experiencia | otro
  mimeType: text("mime_type").notNull().default("application/pdf"),
  tamanoBytes: integer("tamano_bytes").notNull().default(0),
  profesional: text("profesional"),
  emisor: text("emisor"),
  anio: integer("anio"),
  etiquetas: text("etiquetas").default(""),
  textoExtraido: text("texto_extraido").default(""),
  dataUrl: text("data_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const cuentasOrganismos = pgTable("cuentas_organismos", {
  id: serial("id").primaryKey(),
  nombre: text("nombre").notNull(),
  rut: text("rut").notNull(),
  tipoCuenta: text("tipo_cuenta").notNull().default("comprador"), // comprador | municipio | empresa | proveedor
  sectorEstado: text("sector_estado").default("Gobierno Central, Universidades"),
  region: text("region").default("Región Metropolitana"),
  montoTransadoClp: bigint("monto_transado_clp", { mode: "number" }).notNull().default(0),
  ordenesCompraAnual: integer("ordenes_compra_anual").notNull().default(0),
  licitacionesPublicadas: integer("licitaciones_publicadas").notNull().default(0),
  mecanismoPrincipal: text("mecanismo_principal").default("Licitación Pública"),
  pladecoResumen: text("pladeco_resumen"),
  stackVacantes: text("stack_vacantes"),
  ganchoComercial: text("gancho_comercial"),
  contactoClave: text("contacto_clave"),
  urlFicha: text("url_ficha"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const robotsActores = pgTable("robots_actores", {
  id: serial("id").primaryKey(),
  codigo: text("codigo").notNull().unique(),
  nombre: text("nombre").notNull(),
  fuente: text("fuente").notNull(),
  descripcion: text("descripcion").notNull(),
  estado: text("estado").notNull().default("activo"),
  ultimaEjecucion: timestamp("ultima_ejecucion", { withTimezone: true }).defaultNow().notNull(),
  procesosCapturados: integer("procesos_capturados").notNull().default(0),
  duracionMs: integer("duracion_ms").notNull().default(1200),
});

export const horariosCron = pgTable("horarios_cron", {
  id: serial("id").primaryKey(),
  nombre: text("nombre").notNull(),
  expresionCron: text("expresion_cron").notNull(),
  intervaloMinutos: integer("intervalo_minutos").notNull().default(60),
  descripcion: text("descripcion").notNull(),
  moduloDestino: text("modulo_destino").notNull(),
  activo: boolean("activo").notNull().default(true),
  proximaEjecucion: text("proxima_ejecucion").notNull(),
  ultimoResultado: text("ultimo_resultado").default("OK"),
});

export const registroProcesamiento = pgTable("registro_procesamiento", {
  id: serial("id").primaryKey(),
  modulo: text("modulo").notNull(), // mercado_publico | espocrm | cruce_empresa | cierres | respaldo_v6
  estado: text("estado").notNull().default("ok"),
  cantidad: integer("cantidad").notNull().default(0),
  detalle: text("detalle").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const espoConfig = pgTable("espo_config", {
  id: serial("id").primaryKey(),
  baseUrl: text("base_url").default(""),
  apiKey: text("api_key").default(""),
  sincronizacionActiva: boolean("sincronizacion_activa").notNull().default(false),
  ultimaSincronizacion: timestamp("ultima_sincronizacion", { withTimezone: true }),
});

export const espoLeads = pgTable("espo_leads", {
  id: serial("id").primaryKey(),
  nombre: text("nombre").notNull(),
  organismo: text("organismo").notNull(),
  codigoProceso: text("codigo_proceso"),
  etapa: text("etapa").notNull().default("Interés"),
  montoClp: bigint("monto_clp", { mode: "number" }).notNull().default(0),
  probabilidad: integer("probabilidad").notNull().default(30),
  asignadoA: text("asignado_a").default("Equipo Licitaciones"),
  notaStream: text("nota_stream"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const ordenesCompraMp = pgTable("ordenes_compra_mp", {
  id: serial("id").primaryKey(),
  codigo: text("codigo").notNull().unique(),
  nombre: text("nombre").notNull(),
  organismo: text("organismo").notNull(),
  unidadCompra: text("unidad_compra"),
  proveedor: text("proveedor").notNull(),
  comuna: text("comuna").default("Santiago"),
  region: text("region").default("RM"),
  contactoNombre: text("contacto_nombre"),
  contactoEmail: text("contacto_email"),
  contactoTelefono: text("contacto_telefono"),
  montoClp: bigint("monto_clp", { mode: "number" }).notNull().default(0),
  fechaEnvio: timestamp("fecha_envio", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const alertasReglas = pgTable("alertas_reglas", {
  id: serial("id").primaryKey(),
  nombre: text("nombre").notNull(),
  palabrasClave: text("palabras_clave").notNull(), // comma-separated
  tipos: text("tipos").notNull().default("licitacion,convenio_marco,compra_agil"),
  montoMinimoClp: bigint("monto_minimo_clp", { mode: "number" }).notNull().default(0),
  activa: boolean("activa").notNull().default(true),
  coincidencias: integer("coincidencias").notNull().default(0),
  ultimaEvaluacion: timestamp("ultima_evaluacion", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const alertasNotificaciones = pgTable("alertas_notificaciones", {
  id: serial("id").primaryKey(),
  reglaNombre: text("regla_nombre").notNull(),
  codigoProceso: text("codigo_proceso").notNull(),
  titulo: text("titulo").notNull(),
  detalle: text("detalle").notNull(),
  leida: boolean("leida").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ProcesoMp = typeof procesosMp.$inferSelect;
export type MiEmpresaRow = typeof miEmpresa.$inferSelect;
export type DocumentoEmpresaRow = typeof documentosEmpresa.$inferSelect;
export type CuentaOrganismoRow = typeof cuentasOrganismos.$inferSelect;
export type RobotActorRow = typeof robotsActores.$inferSelect;
export type HorarioCronRow = typeof horariosCron.$inferSelect;
export type EspoConfigRow = typeof espoConfig.$inferSelect;
export type EspoLeadRow = typeof espoLeads.$inferSelect;
export type OrdenCompraMpRow = typeof ordenesCompraMp.$inferSelect;
export const crmPreferencias = pgTable("crm_preferencias", {
  id: serial("id").primaryKey(),
  idioma: text("idioma").notNull().default("es_CL"), // Español (Chile)
  zonaHoraria: text("zona_horaria").notNull().default("America/Santiago"),
  primerDiaSemana: text("primer_dia_semana").notNull().default("Lunes"),
  formatoFecha: text("formato_fecha").notNull().default("DD/MM/YYYY"),
  formatoHora: text("formato_hora").notNull().default("HH:mm"),
  monedaPredeterminada: text("moneda_predeterminada").notNull().default("CLP"),
  monedasActivas: text("monedas_activas").notNull().default("CLP,UF,USD"), // Sin EUR
  valorUfClp: integer("valor_uf_clp").notNull().default(38450),
  separadorMiles: text("separador_miles").notNull().default("."),
  separadorDecimal: text("separador_decimal").notNull().default(","),
  servidorLanHost: text("servidor_lan_host").notNull().default("http://192.168.1.50:3000"),
  perfilHardware: text("perfil_hardware").notNull().default("Debian 13 · Intel Core i3 · 4GB RAM · 128GB SSD"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const crmRegistros = pgTable("crm_registros", {
  id: serial("id").primaryKey(),
  modulo: text("modulo").notNull(), // contactos | correos | reuniones | llamadas | tareas | casos | conocimiento | cotizaciones
  titulo: text("titulo").notNull(),
  subtitulo: text("subtitulo").default(""),
  organismo: text("organismo").default(""),
  estado: text("estado").notNull().default("Activo"),
  moneda: text("moneda").notNull().default("CLP"), // CLP | UF | USD
  monto: bigint("monto", { mode: "number" }).notNull().default(0),
  fecha: text("fecha").default(""),
  detalle: text("detalle").default(""),
  completado: boolean("completado").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type AlertaReglaRow = typeof alertasReglas.$inferSelect;
export type AlertaNotificacionRow = typeof alertasNotificaciones.$inferSelect;
export type RegistroProcesamientoRow = typeof registroProcesamiento.$inferSelect;
export type CrmPreferenciasRow = typeof crmPreferencias.$inferSelect;
export type CrmRegistroRow = typeof crmRegistros.$inferSelect;
