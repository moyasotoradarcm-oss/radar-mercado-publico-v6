import { db } from "@/db";
import {
  alertasReglas,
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
import { sql } from "drizzle-orm";
import {
  CHECKLIST_BASE,
  buildMercadoPublicoUrl,
  inferSectorGobierno,
} from "@/lib/domain";
import { generarBasesMarkdownOficial } from "@/lib/mercado-publico";

let seedPromise: Promise<void> | null = null;

function relDate(daysOffset: number, hour = 15, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hour, minute, 0, 0);
  return d;
}

const PROCESOS_INICIALES = [
  {
    codigo: "1580-44-CA26",
    nombre: "Compra Ágil: licencias de ofimática y almacenamiento en la nube",
    descripcion:
      "Adquisición de 120 suscripciones anuales de suite de ofimática colaborativa y almacenamiento en la nube con consola de administración centralizada y soporte local para direcciones municipales.",
    tipo: "compra_agil",
    subtipo: "CA",
    estado: "Publicada",
    monto: 8900000,
    comprador: "I. Municipalidad de Valparaíso",
    rutComprador: "69.080.200-K",
    comuna: "Valparaíso",
    region: "Región de Valparaíso",
    items: 6,
    pubDays: -2,
    cierreDays: 3,
    rubros: "Licencias, Ofimática, Cloud, Google Workspace, Microsoft 365",
  },
  {
    codigo: "3012-8-CM26",
    nombre: "Convenio Marco — Desarrollo de software a medida y soporte de sistemas",
    descripcion:
      "Catálogo electrónico nacional para contratación de células ágiles de desarrollo de software a medida, mantención evolutiva, QA automatizado, interoperabilidad e infraestructura cloud para organismos del Estado.",
    tipo: "convenio_marco",
    subtipo: "CM",
    estado: "Vigente",
    monto: 2450000000,
    comprador: "Dirección de Compras y Contratación Pública",
    rutComprador: "60.808.000-0",
    comuna: "Santiago",
    region: "Región Metropolitana",
    items: 18,
    pubDays: -14,
    cierreDays: 220,
    rubros: "Software, Desarrollo, Soporte, Cloud, Convenio Marco",
  },
  {
    codigo: "1605-61-LP26",
    nombre: "Suministro de licencias corporativas, seguridad cloud y soporte especializado",
    descripcion:
      "Contratación por 24 meses de licenciamiento empresarial, protección de endpoints, respaldo crítico y bolsa de horas de ingeniería certificada según bases administrativas y técnicas.",
    tipo: "licitacion",
    subtipo: "LP",
    estado: "Publicada",
    monto: 148500000,
    comprador: "Servicio de Impuestos Internos",
    rutComprador: "60.803.000-K",
    comuna: "Santiago",
    region: "Región Metropolitana",
    items: 8,
    pubDays: -4,
    cierreDays: 11,
    rubros: "Licencias, Ciberseguridad, Cloud, Software, Soporte",
  },
  {
    codigo: "1314-8-LP26",
    nombre: "LICENCIAS PERPETUAS DE SOFTWARE VEEAM BACKUP",
    descripcion:
      "Según Resolución Exenta N°1653 que aprueba bases y llama a licitación pública para contratar servicios de soporte y mantención para licencias perpetuas de Software Veeam Backup para CORFO.",
    tipo: "licitacion",
    subtipo: "LP",
    estado: "Publicada",
    monto: 64200000,
    comprador: "CORPORACION DE FOMENTO DE LA PRODUCCION",
    rutComprador: "60.706.000-2",
    comuna: "Santiago",
    region: "Región Metropolitana",
    items: 4,
    pubDays: -2,
    cierreDays: 12,
    rubros: "Licencias, Veeam Backup, Respaldo, Software",
  },
  {
    codigo: "606-29-LE26",
    nombre: "Comprar Licencias Microsoft Windows Server 2025",
    descripcion:
      "Adquirir ocho (8) licencias de Windows Server 2025 Standard con el propósito de renovar y actualizar la infraestructura tecnológica de los servidores de la Subsecretaría de Telecomunicaciones, reforzando ciberseguridad.",
    tipo: "licitacion",
    subtipo: "LE",
    estado: "Publicada",
    monto: 28900000,
    comprador: "SUBSECRETARIA DE TELECOMUNICACIONES",
    rutComprador: "60.501.000-8",
    comuna: "Santiago",
    region: "Región Metropolitana",
    items: 2,
    pubDays: -2,
    cierreDays: 10,
    rubros: "Licencias, Microsoft, Windows Server, Infraestructura",
  },
  {
    codigo: "3337-24-LE26",
    nombre: "SERVICIO RECEPCIÓN LICENCIAS MÉDICAS ELECTRÓNICAS",
    descripcion:
      "Asegurar la recepción segura, íntegra, trazable y oportuna de las Licencias Médicas Electrónicas (LME) emitidas respecto del personal institucional para su transmisión al sistema Aurora de la DIVSAL.",
    tipo: "licitacion",
    subtipo: "LE",
    estado: "Publicada",
    monto: 42500000,
    comprador: "DIVISION LOGISTICA DEL EJERCITO",
    rutComprador: "61.101.000-5",
    comuna: "Santiago",
    region: "Región Metropolitana",
    items: 3,
    pubDays: -2,
    cierreDays: 5,
    rubros: "Licencias, Salud Digital, Interoperabilidad, Software",
  },
  {
    codigo: "1300-64-LE26",
    nombre: "Licencia de Seguridad AntiSpam REQ 386",
    descripcion:
      "SENAMA requiere contratar la adquisición, implementación, soporte y mantención de una solución de seguridad y protección de correo electrónico FortiMail o similar, destinada a fortalecer la protección institucional.",
    tipo: "licitacion",
    subtipo: "LE",
    estado: "Publicada",
    monto: 19800000,
    comprador: "SERVICIO NACIONAL DEL ADULTO MAYOR",
    rutComprador: "61.979.440-2",
    comuna: "Santiago",
    region: "Región Metropolitana",
    items: 2,
    pubDays: -2,
    cierreDays: 7,
    rubros: "Licencias, Ciberseguridad, AntiSpam, Correo",
  },
  {
    codigo: "2239-19-LP26",
    nombre: "Renovación Licencias Google Workspace Enterprise y seguridad reCAPTCHA institucional",
    descripcion:
      "Suscripción anual de 650 cuentas Google Workspace Enterprise Standard, protección reCAPTCHA Enterprise para portales ciudadanos y migración asistida con partner certificado Google Cloud.",
    tipo: "licitacion",
    subtipo: "LP",
    estado: "Publicada",
    monto: 96400000,
    comprador: "Servicio de Registro Civil e Identificación",
    rutComprador: "60.806.000-K",
    comuna: "Santiago",
    region: "Región Metropolitana",
    items: 5,
    pubDays: -1,
    cierreDays: 14,
    rubros: "Google, Google Workspace, reCAPTCHA, Licencias, Cloud",
  },
  {
    codigo: "4412-11-CA26",
    nombre: "Compra Ágil: Licencias Google Cloud Platform y API Maps para catastro comunal",
    descripcion:
      "Créditos y licenciamiento anual de Google Maps Platform, geocodificación SIG y servidor cloud para el portal de obras y patentes comerciales.",
    tipo: "compra_agil",
    subtipo: "CA",
    estado: "Publicada",
    monto: 6750000,
    comprador: "I. Municipalidad de Providencia",
    rutComprador: "69.070.300-9",
    comuna: "Providencia",
    region: "Región Metropolitana",
    items: 3,
    pubDays: -1,
    cierreDays: 4,
    rubros: "Google, SIG, Geomensura, Licencias, Mapas",
  },
  {
    codigo: "5102-7-CM26",
    nombre: "Convenio Marco — Licencias de Software, Nube Pública Google / AWS / Azure y Ciberseguridad",
    descripcion:
      "Acuerdo marco nacional para adquisición directa de licencias de productividad, motores de base de datos, analítica cloud, Google Workspace y suites de protección perimetral.",
    tipo: "convenio_marco",
    subtipo: "CM",
    estado: "Vigente",
    monto: 1890000000,
    comprador: "Dirección de Compras y Contratación Pública",
    rutComprador: "60.808.000-0",
    comuna: "Santiago",
    region: "Región Metropolitana",
    items: 24,
    pubDays: -20,
    cierreDays: 185,
    rubros: "Licencias, Software, Google, Cloud, Convenio Marco",
  },
  {
    codigo: "2771-32-LQ26",
    nombre: "Levantamiento topográfico LiDAR, SIG y licencias GIS ArcGIS para borde costero",
    descripcion:
      "Servicio de aerofotogrametría con dron RTK, restitución cartográfica, actualización de catastro predial y provisión de licencias SIG para planificación territorial.",
    tipo: "licitacion",
    subtipo: "LQ",
    estado: "Publicada",
    monto: 118000000,
    comprador: "Dirección de Obras Portuarias MOP",
    rutComprador: "61.202.000-4",
    comuna: "Valparaíso",
    region: "Región de Valparaíso",
    items: 6,
    pubDays: -3,
    cierreDays: 16,
    rubros: "Geomensura, Topografía, SIG, Licencias, Ingeniería",
  },
  {
    codigo: "4890-55-LE26",
    nombre: "Licencias AutoCAD Civil 3D y software de modelamiento BIM para SECPLA",
    descripcion:
      "Renovación por 12 meses de 18 licencias Autodesk AEC Collection / AutoCAD Civil 3D con capacitación certificada para Secretaría Comunal de Planificación.",
    tipo: "licitacion",
    subtipo: "LE",
    estado: "Publicada",
    monto: 34600000,
    comprador: "I. Municipalidad de Las Condes",
    rutComprador: "69.070.400-5",
    comuna: "Las Condes",
    region: "Región Metropolitana",
    items: 4,
    pubDays: -3,
    cierreDays: 9,
    rubros: "Licencias, AutoCAD, BIM, Ingeniería, Software",
  },
];

// Generamos 34 procesos adicionales realistas de licencias, software, municipalidades y salud para alcanzar 46 procesos indexados
const ORGANISMOS_EXTRA = [
  { comprador: "FONASA", rut: "61.603.000-0", comuna: "Santiago", region: "Región Metropolitana" },
  { comprador: "Hospital Clínico Regional de Concepción", rut: "61.607.200-5", comuna: "Concepción", region: "Región del Biobío" },
  { comprador: "I. Municipalidad de Viña del Mar", rut: "69.060.600-8", comuna: "Viña del Mar", region: "Región de Valparaíso" },
  { comprador: "I. Municipalidad de Temuco", rut: "69.190.700-7", comuna: "Temuco", region: "Región de La Araucanía" },
  { comprador: "Servicio Agrícola y Ganadero (SAG)", rut: "61.308.000-7", comuna: "Santiago", region: "Región Metropolitana" },
  { comprador: "Dirección General de Aeronáutica Civil (DGAC)", rut: "61.104.000-1", comuna: "Pudahuel", region: "Región Metropolitana" },
  { comprador: "Tesorería General de la República", rut: "60.805.000-4", comuna: "Santiago", region: "Región Metropolitana" },
  { comprador: "Superintendencia de Salud", rut: "60.819.000-7", comuna: "Santiago", region: "Región Metropolitana" },
  { comprador: "I. Municipalidad de Antofagasta", rut: "69.020.400-7", comuna: "Antofagasta", region: "Región de Antofagasta" },
  { comprador: "Universidad de Chile", rut: "60.910.000-1", comuna: "Santiago", region: "Región Metropolitana" },
  { comprador: "Gobierno Regional Metropolitano", rut: "61.978.800-3", comuna: "Santiago", region: "Región Metropolitana" },
  { comprador: "Servicio Nacional de Aduanas", rut: "60.804.000-5", comuna: "Valparaíso", region: "Región de Valparaíso" },
];

const TEMAS_LICENCIAS = [
  { titulo: "Adquisición de Licencias Adobe Creative Cloud para Comunicaciones", tipo: "compra_agil", subtipo: "CA", monto: 7400000, rubros: "Licencias, Diseño, Software" },
  { titulo: "Renovación Licencias Fortinet FortiGate UTM y soporte 24x7", tipo: "licitacion", subtipo: "LE", monto: 38200000, rubros: "Licencias, Ciberseguridad, Redes" },
  { titulo: "Compra Ágil: Licencias Zoom Workplace Pro y salas de videoconferencia", tipo: "compra_agil", subtipo: "CA", monto: 5200000, rubros: "Licencias, Videoconferencia, Cloud" },
  { titulo: "Suministro de Licencias VMware vSphere y respaldo de centro de datos", tipo: "licitacion", subtipo: "LP", monto: 89500000, rubros: "Licencias, Virtualización, Software" },
  { titulo: "Licencias de Software SIG QGIS Enterprise y cartografía comunal", tipo: "licitacion", subtipo: "LE", monto: 26400000, rubros: "Licencias, SIG, Geomensura, Software" },
  { titulo: "Compra Ágil: Licencias antivirus corporativo EDR para 250 estaciones", tipo: "compra_agil", subtipo: "CA", monto: 8100000, rubros: "Licencias, Antivirus, Ciberseguridad" },
  { titulo: "Convenio Marco — Arriendo de computadores y licencias OEM corporativas", tipo: "convenio_marco", subtipo: "CM", monto: 620000000, rubros: "Licencias, Hardware, Convenio Marco" },
  { titulo: "Licencias Power BI Pro y consultoría en tableros de gestión pública", tipo: "licitacion", subtipo: "LE", monto: 22900000, rubros: "Licencias, Analítica, Microsoft, Software" },
  { titulo: "Compra Ágil: Licencias Google Workspace Business Plus para educación comunal", tipo: "compra_agil", subtipo: "CA", monto: 8750000, rubros: "Google, Licencias, Educación, Cloud" },
  { titulo: "Renovación anual de Licencias Oracle Database Standard Edition", tipo: "licitacion", subtipo: "LP", monto: 134000000, rubros: "Licencias, Base de Datos, Software" },
  { titulo: "Licencias de firma electrónica avanzada y gestor documental sin papel", tipo: "licitacion", subtipo: "LE", monto: 31500000, rubros: "Licencias, Firma Electrónica, Transformación Digital" },
  { titulo: "Compra Ágil: Licencias de monitoreo de red PRTG / SolarWinds", tipo: "compra_agil", subtipo: "CA", monto: 6300000, rubros: "Licencias, Monitoreo, TI" },
];

const PROCESOS_RUBROS_AMPLIOS = [
  { codigo: "2409-18-LP26", nombre: "Servicio de mantención integral de infraestructura, climatización y redes eléctricas", descripcion: "Contratación por 24 meses de mantención preventiva y correctiva de edificios públicos, grupos electrógenos y climatización HVAC.", tipo: "licitacion", subtipo: "LP", estado: "Publicada", monto: 165000000, comprador: "Ministerio de Obras Públicas (MOP)", rutComprador: "61.202.000-4", comuna: "Santiago", region: "Región Metropolitana", items: 9, pubDays: -2, cierreDays: 14, rubros: "Mantención, Obras Civiles, Climatización, Ingeniería, Infraestructura" },
  { codigo: "3120-41-LE26", nombre: "Consultoría de ingeniería, estudio hidrogeológico y monitoreo ambiental", descripcion: "Estudio técnico especializado en recursos hídricos, modelación SIG, geofísica, topografía con drones y tramitación ambiental.", tipo: "licitacion", subtipo: "LE", estado: "Publicada", monto: 48500000, comprador: "Dirección General de Aguas (DGA)", rutComprador: "61.202.000-4", comuna: "Santiago", region: "Región Metropolitana", items: 4, pubDays: -1, cierreDays: 11, rubros: "Geomensura, Ingeniería, Ambiental, Consultoría, SIG, Geosolve" },
  { codigo: "1985-77-CA26", nombre: "Compra Ágil: Insumos médicos, equipamiento clínico menor y sensores", descripcion: "Adquisición urgente de insumos clínicos, oxímetros, monitores multiparámetro y material estéril para atención primaria CESFAM.", tipo: "compra_agil", subtipo: "CA", estado: "Publicada", monto: 7850000, comprador: "Servicio de Salud Metropolitano Oriente", rutComprador: "61.608.100-4", comuna: "Providencia", region: "Región Metropolitana", items: 11, pubDays: -1, cierreDays: 3, rubros: "Salud, Médico, Insumos, Equipamiento, Hospital" },
  { codigo: "3012-15-CM26", nombre: "Convenio Marco — Arriendo de vehículos, camionetas 4x4 y maquinaria operativa", descripcion: "Catálogo electrónico nacional para arriendo mensual y leasing operativo de camionetas doble cabina 4x4, furgones y equipamiento terreno.", tipo: "convenio_marco", subtipo: "CM", estado: "Vigente", monto: 1420000000, comprador: "Dirección de Compras y Contratación Pública", rutComprador: "60.808.000-0", comuna: "Santiago", region: "Región Metropolitana", items: 16, pubDays: -10, cierreDays: 195, rubros: "Vehículos, Camionetas, Arriendo, Transporte, Terreno" },
  { codigo: "4108-22-LP26", nombre: "Servicio de vigilancia, guardias OS10 y circuito cerrado de cámaras CCTV IP", descripcion: "Seguridad física e instalación de cámaras de televigilancia con analítica de video IA para recintos municipales.", tipo: "licitacion", subtipo: "LP", estado: "Publicada", monto: 192000000, comprador: "I. Municipalidad de Maipú", rutComprador: "69.071.500-7", comuna: "Maipú", region: "Región Metropolitana", items: 5, pubDays: -3, cierreDays: 15, rubros: "Seguridad, Cámaras, CCTV, Guardias, Vigilancia" },
  { codigo: "2654-33-CA26", nombre: "Compra Ágil: Servicio de capacitación en IA generativa, Excel avanzado y gestión pública", descripcion: "Curso sincrónico certificado SENCE para 45 funcionarios en herramientas de inteligencia artificial, datos abiertos y ofimática.", tipo: "compra_agil", subtipo: "CA", estado: "Publicada", monto: 5900000, comprador: "Gobierno Regional de Valparaíso", rutComprador: "61.978.900-K", comuna: "Valparaíso", region: "Región de Valparaíso", items: 3, pubDays: -1, cierreDays: 4, rubros: "Capacitación, Cursos, IA, Educación, Consultoría" },
  { codigo: "3890-14-LE26", nombre: "Mejoramiento de pavimentos, veredas y señalética vial comunal", descripcion: "Ejecución de obras civiles menores, bacheo asfáltico, demarcación termoplástica y accesibilidad universal.", tipo: "licitacion", subtipo: "LE", estado: "Publicada", monto: 76400000, comprador: "I. Municipalidad de Puente Alto", rutComprador: "69.071.900-2", comuna: "Puente Alto", region: "Región Metropolitana", items: 7, pubDays: -2, cierreDays: 9, rubros: "Construcción, Obras, Vialidad, Pavimentos, Municipal" },
  { codigo: "3012-21-CM26", nombre: "Convenio Marco — Mobiliario de oficina, estaciones de trabajo y climatización", descripcion: "Adquisición estandarizada de escritorios ergonómicos, sillas certificadas, estanterías metálicas y equipamiento de oficinas públicas.", tipo: "convenio_marco", subtipo: "CM", estado: "Vigente", monto: 890000000, comprador: "Dirección de Compras y Contratación Pública", rutComprador: "60.808.000-0", comuna: "Santiago", region: "Región Metropolitana", items: 22, pubDays: -12, cierreDays: 210, rubros: "Mobiliario, Oficina, Sillas, Equipamiento" },
  { codigo: "4510-19-LP26", nombre: "Servicio de aseo industrial, higienización y mantención de áreas verdes comunales", descripcion: "Contratación por 24 meses de servicio integral de aseo de dependencias públicas, sanitización y mantención de parques y plazas.", tipo: "licitacion", subtipo: "LP", estado: "Publicada", monto: 215000000, comprador: "I. Municipalidad de La Florida", rutComprador: "69.072.000-0", comuna: "La Florida", region: "Región Metropolitana", items: 6, pubDays: -2, cierreDays: 12, rubros: "Aseo, Áreas Verdes, Mantención, Servicios Municipales" },
  { codigo: "3012-34-CM26", nombre: "Convenio Marco — Alimentos perecibles, no perecibles y raciones institucionales", descripcion: "Suministro mayorista de abarrotes, colaciones e insumos alimenticios para establecimientos públicos, hospitales y centros educativos.", tipo: "convenio_marco", subtipo: "CM", estado: "Vigente", monto: 1750000000, comprador: "JUNAEB — Junta Nacional de Auxilio Escolar y Becas", rutComprador: "60.908.000-0", comuna: "Santiago", region: "Región Metropolitana", items: 30, pubDays: -8, cierreDays: 160, rubros: "Alimentación, Alimentos, Abarrotes, Raciones, Suministros" },
  { codigo: "2840-62-LE26", nombre: "Instalación de paneles solares fotovoltaicos On-Grid en edificios públicos", descripcion: "Ingeniería de detalle, provisión e instalación certificada SEC de planta solar fotovoltaica de 85 kWp en techumbre institucional.", tipo: "licitacion", subtipo: "LE", estado: "Publicada", monto: 68900000, comprador: "Subsecretaría de Energía", rutComprador: "61.980.200-6", comuna: "Santiago", region: "Región Metropolitana", items: 5, pubDays: -1, cierreDays: 10, rubros: "Energía, Solar, Fotovoltaico, Eléctrica, Ingeniería, Obras" },
  { codigo: "5120-48-CA26", nombre: "Compra Ágil: Materiales de ferretería, pinturas e insumos de mantención", descripcion: "Adquisición de herramientas eléctricas, pinturas anticorrosivas, luminarias LED y quincallería para cuadrilla operativa.", tipo: "compra_agil", subtipo: "CA", estado: "Publicada", monto: 6450000, comprador: "SERVIU Región de Valparaíso", rutComprador: "61.812.000-7", comuna: "Valparaíso", region: "Región de Valparaíso", items: 18, pubDays: -1, cierreDays: 3, rubros: "Ferretería, Materiales, Pinturas, LED, Suministros" },
  { codigo: "3744-11-CA26", nombre: "Compra Ágil: Elementos de protección personal (EPP) y vestuario técnico", descripcion: "Calzado de seguridad dieléctrico, cascos, chalecos geólogos reflectantes y parkas térmicas certificadas.", tipo: "compra_agil", subtipo: "CA", estado: "Publicada", monto: 5380000, comprador: "Dirección de Vialidad MOP", rutComprador: "61.202.000-4", comuna: "Rancagua", region: "Región de O'Higgins", items: 9, pubDays: -1, cierreDays: 4, rubros: "EPP, Vestuario, Seguridad, Terreno, Suministros" },
  { codigo: "4922-27-LP26", nombre: "Servicio de transporte de pasajeros y traslado de personal en regiones", descripcion: "Arriendo con conductor de minibuses y vans año 2024 o superior para comisiones técnicas y operativas en terreno.", tipo: "licitacion", subtipo: "LP", estado: "Publicada", monto: 128000000, comprador: "Instituto de Desarrollo Agropecuario (INDAP)", rutComprador: "61.307.000-1", comuna: "Talca", region: "Región del Maule", items: 4, pubDays: -3, cierreDays: 13, rubros: "Transporte, Vehículos, Pasajeros, Logística, Arriendo" },
];

const PROCESOS_GITHUB_GEOSOLVE = [
  { codigo: "5802363-9487AISP", nombre: "Servicio de Integración Google Maps Platform, Visor Geográfico & GCP", descripcion: "Organismo: Subsecretaría del Ministerio de Hacienda | Contacto: María Elena Fuentes (Jefa de Unidad Digital) - Email: mfuentes@hacienda.cl - Tel: +56 2 2828 1000 - Comuna: Santiago.", tipo: "convenio_marco", subtipo: "CM", estado: "Publicada", monto: 45000000, comprador: "SUBSECRETARÍA DEL MINISTERIO DE HACIENDA", rutComprador: "60.801.000-4", comuna: "Santiago", region: "Región Metropolitana", items: 4, pubDays: -2, cierreDays: 15, rubros: "google maps, visor geografico, gcp, convenio marco, gis, desarrollo" },
  { codigo: "587-32-LE26", nombre: "Desarrollo e Interoperabilidad de Plataforma GIS y Geolocalización en Nube GCP", descripcion: "Contratación de fábrica de software especializada para rediseño, desarrollo de APIs, integración con Google Maps Platform, GeoServer y migración de módulos a GCP.", tipo: "licitacion", subtipo: "LE", estado: "Publicada", monto: 180000000, comprador: "MINISTERIO DE VIVIENDA Y URBANISMO (MINVU)", rutComprador: "61.801.000-7", comuna: "Santiago", region: "Región Metropolitana", items: 6, pubDays: -3, cierreDays: 18, rubros: "google maps, geolocalizacion, gcp, api, desarrollo, software, gis" },
  { codigo: "CM-5802363-9800AAID", nombre: "[CONVENIO MARCO] Licenciamiento Google Maps API, Créditos Cloud y Soporte Visores Territoriales", descripcion: "Cotización Convenio Marco CM-5802363 para provisión de créditos Google Maps Platform API (Geocoding, Places, Directions), desarrollo de software, soporte especializado e integración con Comisaría Virtual.", tipo: "convenio_marco", subtipo: "CM", estado: "Publicada", monto: 95000000, comprador: "CARABINEROS DE CHILE - COMISARÍA VIRTUAL", rutComprador: "61.102.000-0", comuna: "Santiago", region: "Región Metropolitana", items: 5, pubDays: -1, cierreDays: 6, rubros: "google maps, maps api, comisaria virtual, visor territorial, creditos google, software" },
  { codigo: "CM-5802363-0012", nombre: "[CONVENIO MARCO] Desarrollo a Medida, Mantención Evolutiva y Arquitectura Cloud Gemini AI", descripcion: "Grandes compras de Convenio Marco TI (CM-5802363) para desarrollo evolutivo de software, arquitectura cloud con modelos IA Gemini y SecOps para plataformas ciudadanas.", tipo: "convenio_marco", subtipo: "CM", estado: "Publicada", monto: 65000000, comprador: "GOBIERNO REGIONAL DE VALPARAÍSO", rutComprador: "61.978.900-K", comuna: "Valparaíso", region: "Región de Valparaíso", items: 5, pubDays: -2, cierreDays: 4, rubros: "desarrollo, software, mantencion evolutiva, cloud, gemini, secops, ai first" },
  { codigo: "CM-5802363-0089", nombre: "[CONVENIO MARCO] Sistema de Gestión Documental, BPM y Firma Digital Avanzada", descripcion: "Cotización de Convenio Marco CM-5802363 para implementación de gestor documental corporativo, automatización de flujos de trabajo BPM y firma digital.", tipo: "convenio_marco", subtipo: "CM", estado: "Publicada", monto: 110000000, comprador: "MINISTERIO DE OBRAS PÚBLICAS (MOP)", rutComprador: "61.202.000-4", comuna: "Santiago", region: "Región Metropolitana", items: 7, pubDays: -3, cierreDays: 9, rubros: "gestor documental, gestion documental, firma digital, bpm, digitalizacion" },
  { codigo: "5455-94-COT26", nombre: "[COMPRA ÁGIL] Licencias de Software para Desarrollo y Automatización de Procesos AI Workspace", descripcion: "Adquisición de licencias y créditos para automatización inteligente, asistentes de inteligencia artificial, modelos de lenguaje Google Workspace y APIs de integración.", tipo: "compra_agil", subtipo: "COT", estado: "Publicada", monto: 12500000, comprador: "UNIVERSIDAD DE CHILE - Vicerrectoría de Extensión", rutComprador: "60.910.000-1", comuna: "Santiago", region: "Región Metropolitana", items: 3, pubDays: -1, cierreDays: 2, rubros: "licencia de software, licenciamiento, google workspace, gemini, ai first, api" },
  { codigo: "1250-45-LR26", nombre: "Servicio de Gobernanza de Datos, Migración PowerBI a Qlik Sense y Modelos AI-First", descripcion: "Contratación de servicios de analítica de datos, migración de reportes de Power BI a Qlik Sense, tuberías ETL y gobernanza de datos institucional.", tipo: "licitacion", subtipo: "LR", estado: "Publicada", monto: 320000000, comprador: "SERVICIO DE IMPUESTOS INTERNOS (SII)", rutComprador: "60.803.000-K", comuna: "Santiago", region: "Región Metropolitana", items: 8, pubDays: -4, cierreDays: 11, rubros: "datos, bi, power bi, qlik sense, etl, gobernanza de datos, dashboard" },
  { codigo: "3201-18-COT26", nombre: "[COMPRA ÁGIL] Desarrollo y Rediseño Portal Web e Intranet Accesible con Mapa Interactivo", descripcion: "Cotización rápida para implementación de módulo web institucional responsive, reCAPTCHA v3 e integración de mapas interactivos GIS de atención ciudadana.", tipo: "compra_agil", subtipo: "COT", estado: "Publicada", monto: 8500000, comprador: "MUNICIPALIDAD DE CONCEPCIÓN", rutComprador: "69.150.200-7", comuna: "Concepción", region: "Región del Biobío", items: 4, pubDays: -1, cierreDays: 2, rubros: "desarrollo, ui ux, google maps, gis, visor geografico" },
  { codigo: "6540-12-LE26", nombre: "Modernización y Mantención Evolutiva de Aplicaciones Core, Microservicios y Cloud", descripcion: "Servicio de ingeniería y fábrica de software para modernización de arquitectura, soporte de sistemas 24/7 y mantención evolutiva de plataformas digitales de salud.", tipo: "licitacion", subtipo: "LE", estado: "Publicada", monto: 540000000, comprador: "FONDO NACIONAL DE SALUD (FONASA)", rutComprador: "61.603.000-0", comuna: "Santiago", region: "Región Metropolitana", items: 10, pubDays: -3, cierreDays: 15, rubros: "desarrollo, software, mantencion evolutiva, microservicios, cloud, soporte de sistemas" },
];

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const [{ count }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(procesosMp);

      if (count === 0) {
        const todosProcesos = [...PROCESOS_INICIALES];
        for (let i = 0; i < 34; i += 1) {
          const org = ORGANISMOS_EXTRA[i % ORGANISMOS_EXTRA.length];
          const tema = TEMAS_LICENCIAS[i % TEMAS_LICENCIAS.length];
          const codigo = `${1800 + i * 17}-${12 + i}-${tema.subtipo}26`;
          todosProcesos.push({
            codigo,
            nombre: `${tema.titulo} (${org.comuna})`,
            descripcion: `Proceso oficial ${codigo} convocado por ${org.comprador} para provisión, activación oficial y soporte técnico de ${tema.titulo.toLowerCase()}, conforme a términos de referencia adjuntos.`,
            tipo: tema.tipo,
            subtipo: tema.subtipo,
            estado: tema.tipo === "convenio_marco" ? "Vigente" : "Publicada",
            monto: tema.monto + (i % 5) * 1450000,
            comprador: org.comprador,
            rutComprador: org.rut,
            comuna: org.comuna,
            region: org.region,
            items: 2 + (i % 7),
            pubDays: -(1 + (i % 6)),
            cierreDays: 3 + ((i * 2) % 24),
            rubros: tema.rubros,
          });
        }

        for (const p of todosProcesos) {
          const fechaPublicacion = relDate(p.pubDays, 14, 20);
          const fechaCierre = relDate(p.cierreDays, 15, 1);
          const generated = generarBasesMarkdownOficial({
            ...p,
            moneda: "CLP",
            fechaPublicacion,
            fechaCierre,
          });

          await db.insert(procesosMp).values({
            codigo: p.codigo,
            nombre: p.nombre,
            descripcion: p.descripcion,
            tipo: p.tipo,
            subtipo: p.subtipo,
            estado: p.estado,
            monto: p.monto,
            moneda: "CLP",
            comprador: p.comprador,
            rutComprador: p.rutComprador,
            comuna: p.comuna,
            region: p.region,
            items: p.items,
            fechaPublicacion,
            fechaCierre,
            urlMercadoPublico: buildMercadoPublicoUrl(p.codigo, p.tipo),
            rubros: p.rubros,
            basesMarkdown: generated.markdown,
            adjuntosJson: JSON.stringify(generated.adjuntos),
            enSeguimiento: false,
            etapaSeguimiento: "interes",
            checklistJson: JSON.stringify(CHECKLIST_BASE),
          });
        }
      }

      if (count < 120) {
        const sectoresSeed = [
          { comprador: "CONTRALORÍA GENERAL DE LA REPÚBLICA", rut: "60.807.000-4", comuna: "Santiago", region: "Región Metropolitana", tema: "Auditoría de sistemas, licencias de software y control de gestión institucional", rubros: "Contraloría, Auditoría, Software, Licencias, Datos" },
          { comprador: "MINISTERIO DE SALUD (MINSAL)", rut: "61.601.000-K", comuna: "Santiago", region: "Región Metropolitana", tema: "Adquisición de equipamiento clínico, insumos médicos e interoperabilidad hospitalaria", rubros: "Salud, Médico, Insumos, Hospital, Equipamiento" },
          { comprador: "AGENCIA DE CALIDAD DE LA EDUCACIÓN", rut: "61.980.230-8", comuna: "Santiago", region: "Región Metropolitana", tema: "Plataforma de evaluación educativa, analítica de datos y soporte nacional", rubros: "Educación, Datos, Evaluación, Software, Consultoría" },
          { comprador: "MINISTERIO DE EDUCACIÓN (MINEDUC)", rut: "60.901.000-4", comuna: "Santiago", region: "Región Metropolitana", tema: "Suministro de mobiliario escolar, textos y licencias educativas digitales", rubros: "Educación, Mobiliario, Licencias, Escolar" },
          { comprador: "HOSPITAL CLÍNICO SAN BORJA ARRIARÁN", rut: "61.608.050-4", comuna: "Santiago", region: "Región Metropolitana", tema: "Mantención preventiva de climatización quirúrgica, calderas y gases clínicos", rubros: "Salud, Hospital, Mantención, Climatización, Obras" },
          { comprador: "AGENCIA NACIONAL DE CIBERSEGURIDAD", rut: "62.001.400-1", comuna: "Santiago", region: "Región Metropolitana", tema: "Monitoreo SOC 24/7, licencias EDR, pruebas de penetración y respuesta a incidentes", rubros: "Seguridad, Ciberseguridad, Licencias, Cloud" },
          { comprador: "AGENCIA CHILENA DE EFICIENCIA ENERGÉTICA", rut: "65.024.910-5", comuna: "Providencia", region: "Región Metropolitana", tema: "Instalación de generación solar fotovoltaica, recambio LED y auditoría energética", rubros: "Energía, Solar, Eléctrica, Ingeniería, Obras" },
          { comprador: "I. MUNICIPALIDAD DE SANTIAGO", rut: "69.070.100-6", comuna: "Santiago", region: "Región Metropolitana", tema: "Servicio de mantención de luminarias públicas, cámaras de seguridad y aseo comunal", rubros: "Municipalidad, Seguridad, Aseo, Mantención, Obras" },
          { comprador: "SERVIU REGIÓN DEL BIOBÍO", rut: "61.815.000-3", comuna: "Concepción", region: "Región del Biobío", tema: "Conservación de calzadas, veredas, catastro topográfico GIS y aguas lluvias", rubros: "Obras, Construcción, Pavimentos, GIS, Ingeniería" },
          { comprador: "CARABINEROS DE CHILE — DIRECCIÓN DE LOGÍSTICA", rut: "61.102.000-0", comuna: "Santiago", region: "Región Metropolitana", tema: "Arriendo y mantención de flota vehicular operativa, neumáticos y radiocomunicaciones", rubros: "Vehículos, Transporte, Seguridad, Mantención" },
        ];

        const lote30Dias = [...PROCESOS_GITHUB_GEOSOLVE, ...PROCESOS_RUBROS_AMPLIOS];
        for (let i = 0; i < 55; i += 1) {
          const s = sectoresSeed[i % sectoresSeed.length];
          const esVencida = i < 14; // 14 procesos vencidos/cerrados en los últimos 30 días
          const tipo = i % 5 === 0 ? "convenio_marco" : i % 3 === 0 ? "compra_agil" : "licitacion";
          const subtipo = tipo === "convenio_marco" ? "CM" : tipo === "compra_agil" ? "CA" : i % 2 === 0 ? "LE" : "LP";
          const codigo = `${6100 + i * 13}-${20 + i}-${subtipo}26`;
          lote30Dias.push({
            codigo,
            nombre: `${s.tema} — Lote ${(i % 6) + 1}`,
            descripcion: `Proceso de los últimos 30 días (${codigo}) publicado por ${s.comprador} para ${s.tema.toLowerCase()}, sujeto a evaluación técnica y económica según bases oficiales.`,
            tipo,
            subtipo,
            estado: esVencida ? "Cerrada" : tipo === "convenio_marco" ? "Vigente" : "Publicada",
            monto: tipo === "compra_agil" ? 4800000 + (i % 7) * 950000 : tipo === "convenio_marco" ? 380000000 + (i % 5) * 140000000 : 29000000 + (i % 9) * 18500000,
            comprador: s.comprador,
            rutComprador: s.rut,
            comuna: s.comuna,
            region: s.region,
            items: 2 + (i % 8),
            pubDays: esVencida ? -(18 + (i % 11)) : -(1 + (i % 12)),
            cierreDays: esVencida ? -(1 + (i % 14)) : 1 + ((i * 2) % 27),
            rubros: s.rubros,
          });
        }

        for (const p of lote30Dias) {
          const fechaPublicacion = relDate(p.pubDays, 14, 20);
          const fechaCierre = relDate(p.cierreDays, 15, 1);
          const generated = generarBasesMarkdownOficial({
            ...p,
            moneda: "CLP",
            fechaPublicacion,
            fechaCierre,
          });
          await db
            .insert(procesosMp)
            .values({
              codigo: p.codigo,
              nombre: p.nombre,
              descripcion: p.descripcion,
              tipo: p.tipo,
              subtipo: p.subtipo,
              estado: p.estado,
              monto: p.monto,
              moneda: "CLP",
              comprador: p.comprador,
              rutComprador: p.rutComprador,
              comuna: p.comuna,
              region: p.region,
              items: p.items,
              fechaPublicacion,
              fechaCierre,
              urlMercadoPublico: buildMercadoPublicoUrl(p.codigo, p.tipo),
              rubros: p.rubros,
              basesMarkdown: generated.markdown,
              adjuntosJson: JSON.stringify(generated.adjuntos),
              enSeguimiento: false,
              etapaSeguimiento: "interes",
              checklistJson: JSON.stringify(CHECKLIST_BASE),
            })
            .onConflictDoNothing({ target: procesosMp.codigo });
        }
      }

      const [{ empCount }] = await db
        .select({ empCount: sql<number>`count(*)::int` })
        .from(miEmpresa);

      if (empCount === 0) {
        await db.insert(miEmpresa).values({
          razonSocial: "Geosolve Ingeniería y Tecnología SpA",
          rut: "76.842.910-4",
          giro: "Ingeniería, Geomensura, Sistemas de Información Geográfica (SIG), Desarrollo de Software, Licenciamiento Cloud y Consultoría Técnica",
          region: "Región Metropolitana",
          comuna: "Providencia",
          sitioWeb: "https://geosolve.cl",
          emailContacto: "licitaciones@geosolve.cl",
          estadoChileProveedores: "Hábil — Registro Oficial ChileProveedores al día",
          rubrosClaves:
            "Licencias, Software, Google, Cloud, SIG, Geomensura, Topografía, Ciberseguridad, Soporte, Convenio Marco, BIM",
          certificaciones:
            "ISO 9001:2015 Gestión de Calidad; ISO/IEC 27001 Seguridad de la Información; Partner Cloud & SIG Certificado",
          experienciaResumen:
            "Más de 28 contratos y órdenes de compra ejecutadas en Municipalidades, MOP, Ministerios y Servicios Públicos de Chile con 100% recepción conforme.",
        });

        await db.insert(documentosEmpresa).values([
          {
            nombre: "CV_Jefe_Proyecto_Ingeniero_Civil_Informatico_SIG.pdf",
            categoria: "cv",
            mimeType: "application/pdf",
            tamanoBytes: 248300,
            profesional: "Rodrigo Valenzuela Morales",
            emisor: "Geosolve SpA",
            anio: 2026,
            etiquetas: "jefe de proyecto, software, cloud, google, licencias, sig, ciberseguridad",
            textoExtraido:
              "Ingeniero Civil en Computación e Informática, 9 años liderando proyectos de transformación digital, licenciamiento Google Workspace, Microsoft y sistemas SIG en el Estado de Chile.",
          },
          {
            nombre: "Certificado_ISO_9001_e_ISO_27001_Vigente.pdf",
            categoria: "certificado",
            mimeType: "application/pdf",
            tamanoBytes: 412000,
            profesional: "Empresa Geosolve SpA",
            emisor: "Bureau Veritas Chile",
            anio: 2026,
            etiquetas: "iso 9001, iso 27001, seguridad, calidad, soporte, cloud, respaldo",
            textoExtraido:
              "Certificación vigente en sistemas de gestión de calidad ISO 9001:2015 y seguridad de la información ISO/IEC 27001 para desarrollo de software, infraestructura cloud y geomensura.",
          },
          {
            nombre: "Titulo_Profesional_Ingenieria_Geomensura_UChile.pdf",
            categoria: "titulo",
            mimeType: "application/pdf",
            tamanoBytes: 318500,
            profesional: "Camila Arancibia Soto",
            emisor: "Universidad de Chile",
            anio: 2021,
            etiquetas: "titulo, geomensura, topografia, lidar, autocad, bim, catastro",
            textoExtraido:
              "Título profesional de Ingeniera en Geomensura y Geomática, especialista en levantamientos LiDAR, ArcGIS, AutoCAD Civil 3D y catastros municipales.",
          },
          {
            nombre: "Certificados_Recepcion_Conforme_OC_Estado_2024_2026.pdf",
            categoria: "experiencia",
            mimeType: "application/pdf",
            tamanoBytes: 524000,
            profesional: "Geosolve SpA",
            emisor: "ChileCompra / Organismos Públicos",
            anio: 2026,
            etiquetas: "experiencia, ordenes de compra, licencias, municipalidad, soporte, software",
            textoExtraido:
              "14 certificados de recepción conforme emitidos por Municipalidades y Servicios Públicos en provisión de licencias, soporte TI y consultoría territorial.",
          },
        ]);
      }

      const [{ cuentasCount }] = await db
        .select({ cuentasCount: sql<number>`count(*)::int` })
        .from(cuentasOrganismos);

      if (cuentasCount === 0) {
        await db.insert(cuentasOrganismos).values([
          {
            nombre: "I. Municipalidad de Valparaíso",
            rut: "69.080.200-K",
            tipoCuenta: "municipio",
            region: "Región de Valparaíso",
            montoTransadoClp: 18450000000,
            ordenesCompraAnual: 1420,
            licitacionesPublicadas: 168,
            mecanismoPrincipal: "Compra Ágil y Licitación Pública",
            pladecoResumen: "Modernización digital de atención vecinal, catastro SIG costero y migración a nube colaborativa.",
            ganchoComercial: "Aceleramos la habilitación de licencias cloud y catastro comunal con SLA local en 72 horas. Acreditamos recepción conforme en municipios de primera categoría.",
            contactoClave: "Dirección de Administración y Finanzas / SECPLA",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "Dirección de Compras y Contratación Pública (ChileCompra)",
            rut: "60.808.000-0",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 49200000000,
            ordenesCompraAnual: 890,
            licitacionesPublicadas: 74,
            mecanismoPrincipal: "Convenio Marco y Gran Compra",
            pladecoResumen: "Catálogos electrónicos de desarrollo de software, nube pública y licenciamiento transversal.",
            ganchoComercial: "Equipo certificado en células ágiles e ISO 27001 listo para responder Grandes Compras de Convenio Marco con cobertura nacional.",
            contactoClave: "Subdirección de Compras Estratégicas",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "Servicio de Impuestos Internos (SII)",
            rut: "60.803.000-K",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 67800000000,
            ordenesCompraAnual: 640,
            licitacionesPublicadas: 92,
            mecanismoPrincipal: "Licitación Pública Mayor (LP)",
            pladecoResumen: "Renovación continua de ciberseguridad, respaldo crítico, nube híbrida y analítica tributaria.",
            ganchoComercial: "Proveemos licenciamiento empresarial con respaldo certificado del fabricante y mesa de ingeniería 24/7 bajo norma ISO 27001.",
            contactoClave: "Subdirección de Informática — Departamento de Adquisiciones",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "I. Municipalidad de Providencia",
            rut: "69.070.300-9",
            tipoCuenta: "municipio",
            region: "Región Metropolitana",
            montoTransadoClp: 31200000000,
            ordenesCompraAnual: 1980,
            licitacionesPublicadas: 215,
            mecanismoPrincipal: "Licitación Pública (LE/LP) y Compra Ágil",
            pladecoResumen: "PLADECO enfocado en ciudad inteligente, seguridad territorial georreferenciada y trámites 100% digitales.",
            ganchoComercial: "Integramos cartografía SIG, APIs Google Maps y portales municipales sin fricción con soporte presencial en RM.",
            contactoClave: "Dirección de Innovación y Gestión de Tecnologías",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "Subsecretaría de Telecomunicaciones (SUBTEL)",
            rut: "60.501.000-8",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 14900000000,
            ordenesCompraAnual: 410,
            licitacionesPublicadas: 58,
            mecanismoPrincipal: "Licitación Pública (LE)",
            pladecoResumen: "Renovación de servidores Windows Server 2025, monitoreo de espectro y fiscalización georreferenciada.",
            ganchoComercial: "Entrega inmediata de licenciamiento Microsoft Server y consultoría de migración sin ventana de caída operativa.",
            contactoClave: "División Gerencia del Fondo de Desarrollo de las Telecomunicaciones",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "Minera y Energía Andina S.A.",
            rut: "96.512.400-3",
            tipoCuenta: "empresa",
            region: "Región de Antofagasta",
            montoTransadoClp: 24500000000,
            ordenesCompraAnual: 320,
            licitacionesPublicadas: 34,
            mecanismoPrincipal: "Licitación Privada / Portal Proveedores",
            stackVacantes: "Buscando Especialistas GIS ArcGIS, Ingenieros Geomensores LiDAR y Arquitectos Cloud",
            ganchoComercial: "Cubrimos en 10 días su demanda de topografía LiDAR y automatización GIS con cuadrilla acreditada Sernageomin.",
            contactoClave: "Gerencia de Abastecimiento y Contratos Técnicos",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "GeoSolve SpA",
            rut: "76.842.910-4",
            tipoCuenta: "proveedor",
            region: "Región Metropolitana",
            montoTransadoClp: 1850000000,
            ordenesCompraAnual: 42,
            licitacionesPublicadas: 0,
            mecanismoPrincipal: "Google Cloud Partner · GIS & Desarrollo",
            pladecoResumen: "Stack: GCP, Google Maps Platform, GIS, Visores Geográficos, Node.js, TypeScript, Supabase, PostgreSQL, Python. Boletas hasta $50.000.000 CLP.",
            ganchoComercial: "5+ años en desarrollo de visores territoriales y software público con certificación Google Cloud Partner.",
            contactoClave: "licitaciones@geosolve.cl",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
        ]);
      }

      if (cuentasCount < 29) {
        const compradoresCsvGitHub = [
          {
            nombre: "Carabineros de Chile — Dirección de Logística / Comisaría Virtual",
            rut: "61.102.000-0",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 369411661,
            ordenesCompraAnual: 64,
            licitacionesPublicadas: 28,
            mecanismoPrincipal: "Convenio Marco TI (CM-5802363) y Licitación",
            pladecoResumen: "Créditos Google Maps Platform API, geocodificación de cuadrantes, visores territoriales y Comisaría Virtual.",
            ganchoComercial: "Partner certificado Google Maps Platform & GCP para provisión inmediata de créditos API y soporte de visores 24/7.",
            contactoClave: "Sara Rosa Mendoza Arteaga · sara.mendoza@carabineros.cl · +56 2 9225724",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "Universidad de Chile — Facultad de Ciencias Físicas y Matemáticas / DSTI",
            rut: "60.910.000-1",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 191887409,
            ordenesCompraAnual: 246,
            licitacionesPublicadas: 49,
            mecanismoPrincipal: "Compra Ágil y Convenio Marco Software",
            pladecoResumen: "Licenciamiento Google Workspace, automatización IA, servidores cloud y desarrollo académico.",
            ganchoComercial: "Habilitación ágil de licencias AI Workspace, GCP y analítica de datos bajo Compra Ágil y Convenio Marco.",
            contactoClave: "Erika Leticia Rojas Cabello · erojasc@ing.uchile.cl · +56 2 9784421",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "I. Municipalidad de Temuco",
            rut: "69.190.700-7",
            tipoCuenta: "municipio",
            region: "Región de La Araucanía",
            montoTransadoClp: 154196563,
            ordenesCompraAnual: 126,
            licitacionesPublicadas: 38,
            mecanismoPrincipal: "Licitación Pública y Compra Ágil",
            pladecoResumen: "PLADECO Smart City, visores territoriales comunales, mapas de seguridad ciudadana y portales web.",
            ganchoComercial: "Implementamos visores territoriales GIS y portales ciudadanos con Google Maps API en menos de 30 días.",
            contactoClave: "Gladys Bustos Mardones · gbustos@temucochile.com · +56 45 973356",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "SENAPRED (ex ONEMI) — Servicio Nacional de Prevención y Respuesta ante Desastres",
            rut: "60.502.000-3",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 204345466,
            ordenesCompraAnual: 54,
            licitacionesPublicadas: 19,
            mecanismoPrincipal: "Licitación Pública (LE/LP)",
            pladecoResumen: "Geoprocesamiento Python, mapas de alerta temprana, visores geográficos críticos en alta disponibilidad.",
            ganchoComercial: "Arquitectura GIS resiliente sobre Google Cloud Platform con geoprocesamiento en tiempo real.",
            contactoClave: "Ricardo Arturo Herrera Tapia · compras@onemi.gov.cl · +56 2 2524627",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "Fiscalía Nacional Económica (FNE)",
            rut: "60.703.000-6",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 117388019,
            ordenesCompraAnual: 35,
            licitacionesPublicadas: 14,
            mecanismoPrincipal: "Convenio Marco y Licitación Pública",
            pladecoResumen: "Gobernanza de datos, analítica BI, gestión documental electrónica y ciberseguridad.",
            ganchoComercial: "Tuberías ETL, tableros BI y gestión documental segura sobre infraestructura certificada.",
            contactoClave: "Alexandra Aroca Moya · aaroca@fne.gob.cl · +56 2 7534100",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "Activa Tecnología y Equipamiento Ltda.",
            rut: "76.214.880-2",
            tipoCuenta: "proveedor",
            region: "Región de Valparaíso",
            montoTransadoClp: 642000000,
            ordenesCompraAnual: 88,
            licitacionesPublicadas: 19,
            mecanismoPrincipal: "Convenio Marco y Licitación Pública",
            pladecoResumen: "Equipamiento computacional, redes y soporte regional (DIRECTEMAR / Armada / Municipios).",
            ganchoComercial: "Proveedor hábil con despacho en V Región y RM.",
            contactoClave: "ventas@activatecnologia.cl · +56 32 2208121",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "Opciones Cloud & Soluciones S.A.",
            rut: "96.884.120-K",
            tipoCuenta: "proveedor",
            region: "Región Metropolitana",
            montoTransadoClp: 1290000000,
            ordenesCompraAnual: 134,
            licitacionesPublicadas: 31,
            mecanismoPrincipal: "Gran Compra Convenio Marco y LP",
            pladecoResumen: "Integrador de licenciamiento cloud, seguridad y equipamiento institucional.",
            ganchoComercial: "100% cumplimiento contractual en ChileProveedores.",
            contactoClave: "licitaciones@opcionescloud.cl · +56 2 29220555",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "Technosystems Ingeniería SpA",
            rut: "76.509.310-7",
            tipoCuenta: "proveedor",
            region: "Región Metropolitana",
            montoTransadoClp: 485000000,
            ordenesCompraAnual: 67,
            licitacionesPublicadas: 14,
            mecanismoPrincipal: "Compra Ágil y Licitación Pública (LE)",
            pladecoResumen: "Estaciones de trabajo, servidores, respaldo eléctrico UPS y mantención preventiva.",
            ganchoComercial: "Cobertura técnica certificada en RM y zona centro-sur.",
            contactoClave: "comercial@technosystems.cl · +56 2 26932601",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "Constructora y Mantención Austral SpA",
            rut: "77.118.450-9",
            tipoCuenta: "proveedor",
            region: "Región del Biobío",
            montoTransadoClp: 910000000,
            ordenesCompraAnual: 29,
            licitacionesPublicadas: 22,
            mecanismoPrincipal: "Licitación Pública Obras y Mantención",
            pladecoResumen: "Mejoramiento de infraestructura pública, climatización HVAC, pavimentos y energía solar.",
            ganchoComercial: "Registro MOP vigente y boletas de garantía al día.",
            contactoClave: "obras@constructoraaustral.cl · +56 41 2448900",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "Insumos Clínicos y Salud Sur Ltda.",
            rut: "76.940.220-1",
            tipoCuenta: "proveedor",
            region: "Región de La Araucanía",
            montoTransadoClp: 530000000,
            ordenesCompraAnual: 152,
            licitacionesPublicadas: 27,
            mecanismoPrincipal: "Compra Ágil y Convenio Marco Salud",
            pladecoResumen: "Distribución certificada ISP de equipamiento médico menor e insumos hospitalarios.",
            ganchoComercial: "Despacho en 24h a Servicios de Salud y CESFAM.",
            contactoClave: "convenios@saludsur.cl · +56 45 2714400",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "CONTRALORÍA GENERAL DE LA REPÚBLICA",
            rut: "60.807.000-4",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 19450000000,
            ordenesCompraAnual: 520,
            licitacionesPublicadas: 68,
            mecanismoPrincipal: "Licitación Pública y Convenio Marco",
            pladecoResumen: "Fiscalización digital, licenciamiento corporativo, auditoría de sistemas, infraestructura TI y mantención de sedes regionales.",
            ganchoComercial: "Cumplimiento estricto de estándares de probidad, ISO 27001 y trazabilidad documental.",
            contactoClave: "Departamento de Abastecimiento y Contratos · abastecimiento@contraloria.cl · +56 2 24021100",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "MINISTERIO DE SALUD (MINSAL)",
            rut: "61.601.000-K",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 84500000000,
            ordenesCompraAnual: 1840,
            licitacionesPublicadas: 245,
            mecanismoPrincipal: "Licitación Pública Mayor (LP/LR) y Convenio Marco",
            pladecoResumen: "Equipamiento clínico, insumos hospitalarios, interoperabilidad en salud digital y mantención de redes asistenciales.",
            ganchoComercial: "Capacidad técnica acreditada en servicios de salud y respuesta nacional 24/7.",
            contactoClave: "División de Inversiones y Adquisiciones · compras@minsal.cl · +56 2 25740100",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "FONDO NACIONAL DE SALUD (FONASA)",
            rut: "61.603.000-0",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 42300000000,
            ordenesCompraAnual: 690,
            licitacionesPublicadas: 94,
            mecanismoPrincipal: "Licitación Pública y Gran Compra",
            pladecoResumen: "Modernización de plataformas core de salud, atención al beneficiario, licencias cloud y ciberseguridad.",
            ganchoComercial: "Continuidad operativa 99,9% en plataformas transaccionales críticas de salud.",
            contactoClave: "Subdirección de Administración · licitaciones@fonasa.cl · +56 2 28680000",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "HOSPITAL CLÍNICO SAN BORJA ARRIARÁN",
            rut: "61.608.050-4",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 29800000000,
            ordenesCompraAnual: 1320,
            licitacionesPublicadas: 176,
            mecanismoPrincipal: "Licitación Pública (LE/LP) y Compra Ágil",
            pladecoResumen: "Insumos clínicos, climatización quirúrgica, equipamiento médico y mantención hospitalaria.",
            ganchoComercial: "Atención técnica de emergencia en menos de 2 horas en Región Metropolitana.",
            contactoClave: "Subdirección Administrativa — Abastecimiento · abastecimiento.hcsba@redsalud.gob.cl",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "MINISTERIO DE EDUCACIÓN (MINEDUC)",
            rut: "60.901.000-4",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 58900000000,
            ordenesCompraAnual: 1120,
            licitacionesPublicadas: 158,
            mecanismoPrincipal: "Licitación Pública y Convenio Marco",
            pladecoResumen: "Infraestructura escolar, plataformas educativas digitales, licenciamiento y mobiliario.",
            ganchoComercial: "Despliegue multirregional coordinado con SLEP y establecimientos educacionales.",
            contactoClave: "Departamento de Compras y Contrataciones · compras@mineduc.cl",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "AGENCIA DE CALIDAD DE LA EDUCACIÓN",
            rut: "61.980.230-8",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 16400000000,
            ordenesCompraAnual: 380,
            licitacionesPublicadas: 52,
            mecanismoPrincipal: "Licitación Pública y Compra Ágil",
            pladecoResumen: "Evaluación nacional SIMCE, analítica de datos educativos, logística y sistemas web.",
            ganchoComercial: "Procesamiento seguro de datos educativos y soporte operativo nacional.",
            contactoClave: "Unidad de Abastecimiento · compras@agenciaeducacion.cl",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "JUNAEB — JUNTA NACIONAL DE AUXILIO ESCOLAR Y BECAS",
            rut: "60.908.000-0",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 91200000000,
            ordenesCompraAnual: 960,
            licitacionesPublicadas: 112,
            mecanismoPrincipal: "Licitación Pública Mayor y Convenio Marco",
            pladecoResumen: "Alimentación escolar, equipamiento estudiantil, logística territorial y auditoría.",
            ganchoComercial: "Control georreferenciado de entregas y trazabilidad de suministro.",
            contactoClave: "Departamento de Compras · licitaciones@junaeb.cl",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "AGENCIA CHILENA DE EFICIENCIA ENERGÉTICA",
            rut: "65.024.910-5",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 11800000000,
            ordenesCompraAnual: 290,
            licitacionesPublicadas: 64,
            mecanismoPrincipal: "Licitación Pública de Obras y Consultoría",
            pladecoResumen: "Proyectos solares fotovoltaicos On-Grid, electromovilidad y recambio térmico en hospitales y escuelas.",
            ganchoComercial: "Ingeniería certificada SEC y monitoreo energético en tiempo real.",
            contactoClave: "Gerencia de Operaciones · licitaciones@agenciase.org",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "AGENCIA NACIONAL DE CIBERSEGURIDAD",
            rut: "62.001.400-1",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 9600000000,
            ordenesCompraAnual: 145,
            licitacionesPublicadas: 31,
            mecanismoPrincipal: "Licitación Pública y Convenio Marco TI",
            pladecoResumen: "CSIRT Nacional, monitoreo SOC, licencias de ciberseguridad y auditorías éticas.",
            ganchoComercial: "Cumplimiento Ley Marco de Ciberseguridad N° 21.663 e ISO 27001.",
            contactoClave: "Unidad de Adquisiciones · adquisiciones@anci.gob.cl",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "AGENCIA CHILENA DE COOPERACIÓN INTERNACIONAL PARA EL DESARROLLO",
            rut: "60.514.000-8",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 5400000000,
            ordenesCompraAnual: 210,
            licitacionesPublicadas: 29,
            mecanismoPrincipal: "Compra Ágil y Licitación Pública",
            pladecoResumen: "Consultoría internacional, plataformas colaborativas, traducción y logística.",
            ganchoComercial: "Soporte técnico bilingüe y gestión documental en la nube.",
            contactoClave: "Abastecimiento AGCID · compras@agci.cl",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "ACADEMIA NACIONAL DE ESTUDIOS POLÍTICOS Y ESTRATÉGICOS (ANEPE)",
            rut: "61.106.000-2",
            tipoCuenta: "comprador",
            region: "Región Metropolitana",
            montoTransadoClp: 3200000000,
            ordenesCompraAnual: 185,
            licitacionesPublicadas: 22,
            mecanismoPrincipal: "Compra Ágil y Convenio Marco",
            pladecoResumen: "Plataformas de educación superior, bibliotecas digitales, infraestructura y seguridad.",
            ganchoComercial: "Soluciones cloud educativas y soporte audiovisual especializado.",
            contactoClave: "Finanzas y Adquisiciones · adquisiciones@anepe.cl",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
          {
            nombre: "ASOCIACIÓN DE MUNICIPALIDADES BÍO BÍO CENTRO",
            rut: "65.119.400-3",
            tipoCuenta: "municipio",
            region: "Región del Biobío",
            montoTransadoClp: 4750000000,
            ordenesCompraAnual: 160,
            licitacionesPublicadas: 27,
            mecanismoPrincipal: "Licitación Pública y Compra Ágil",
            pladecoResumen: "Gestión intercomunal de residuos, seguridad rural, caminos y planificación territorial SIG.",
            ganchoComercial: "Catastro intercomunal georreferenciado y consultoría de proyectos SUBDERE.",
            contactoClave: "Secretaría Ejecutiva · contacto@amrbb.cl",
            urlFicha: "https://datos-abiertos.chilecompra.cl",
          },
        ];

        const existingCuentas = await db.select().from(cuentasOrganismos);
        const rutsExistentes = new Set(existingCuentas.map((c) => c.rut));
        for (const item of compradoresCsvGitHub) {
          if (!rutsExistentes.has(item.rut)) {
            await db.insert(cuentasOrganismos).values({
              ...item,
              sectorEstado:
                item.tipoCuenta === "proveedor"
                  ? "Proveedor Habilitado"
                  : inferSectorGobierno(item.nombre, item.pladecoResumen ?? ""),
            });
          }
        }
      }

      const [{ robotsCount }] = await db
        .select({ robotsCount: sql<number>`count(*)::int` })
        .from(robotsActores);

      if (robotsCount === 0) {
        await db.insert(robotsActores).values([
          {
            codigo: "mp-licitaciones-ocds",
            nombre: "Monitor Licitaciones Públicas (LP / LE / LQ / LR)",
            fuente: "apis.mercadopublico.cl/OCDS",
            descripcion: "Indexa llamados activos, plazos de cierre, montos y organismos compradores sin requerir login.",
            estado: "activo",
            procesosCapturados: 26,
            duracionMs: 1180,
          },
          {
            codigo: "mp-compra-agil",
            nombre: "Detector Compra Ágil en Vivo (CA)",
            fuente: "buscador.mercadopublico.cl",
            descripcion: "Captura cotizaciones rápidas bajo 30/100 UTM con alerta temprana de cierre en menos de 72h.",
            estado: "activo",
            procesosCapturados: 14,
            duracionMs: 840,
          },
          {
            codigo: "mp-convenio-marco",
            nombre: "Monitor Convenio Marco y Grandes Compras (CM)",
            fuente: "mercadopublico.cl / Catálogo",
            descripcion: "Monitorea convenios vigentes de Software, Licencias, Cloud y Hardware.",
            estado: "activo",
            procesosCapturados: 6,
            duracionMs: 920,
          },
          {
            codigo: "pdf-bases-markdown",
            nombre: "Transformador Adjuntos PDF → Markdown (.md)",
            fuente: "Motor interno unpdf + Ficha Pública",
            descripcion: "Convierte bases administrativas, TDR y anexos técnicos en Markdown legible para IA y cruce con Mi Empresa.",
            estado: "activo",
            procesosCapturados: 46,
            duracionMs: 650,
          },
        ]);
      }

      const [{ cronCount }] = await db
        .select({ cronCount: sql<number>`count(*)::int` })
        .from(horariosCron);

      if (cronCount === 0) {
        await db.insert(horariosCron).values([
          {
            nombre: "Barrido matinal Mercado Público (30 días)",
            expresionCron: "0 7 * * 1-6",
            descripcion: "Actualiza el índice central de Licitaciones, Convenio Marco y Compra Ágil a las 07:00 AM.",
            moduloDestino: "Oportunidades",
            activo: true,
            proximaEjecucion: "Mañana 07:00 CLT",
            ultimoResultado: "OK · 46 procesos verificados",
          },
          {
            nombre: "Alerta cierres próximos (< 72 horas)",
            expresionCron: "0 */4 * * *",
            descripcion: "Revisa procesos en Seguimiento cuya fecha de cierre vence en menos de 3 días.",
            moduloDestino: "Seguimiento",
            activo: true,
            proximaEjecucion: "En 4 horas",
            ultimoResultado: "OK · Alertas al día",
          },
          {
            nombre: "Respaldo obligatorio de versión cada 1 hora",
            expresionCron: "0 * * * *",
            descripcion: "Genera y verifica cada 1 hora el respaldo completo de código y base de datos de la versión activa (/api/copia).",
            moduloDestino: "Respaldo",
            activo: true,
            proximaEjecucion: "Cada 1 hora (60 min)",
            ultimoResultado: "OK · Respaldo horario verificado",
          },
          {
            nombre: "Catálogo mensual Lic-DA / OC-DA ChileCompra",
            expresionCron: "30 3 2 * *",
            descripcion: "Verifica disponibilidad de nuevos paquetes ZIP mensuales en Datos Abiertos ChileCompra.",
            moduloDestino: "Datos abiertos",
            activo: true,
            proximaEjecucion: "Día 2 del mes · 03:30 CLT",
            ultimoResultado: "OK · 12 meses enlazados",
          },
        ]);
      }

      const [{ espoCfgCount }] = await db
        .select({ espoCfgCount: sql<number>`count(*)::int` })
        .from(espoConfig);

      if (espoCfgCount === 0) {
        await db.insert(espoConfig).values({
          baseUrl: process.env.ESPOCRM_URL || "local://crm-radar-interno",
          apiKey: process.env.ESPOCRM_API_KEY || "CRM-RADAR-LOCAL-ACTIVE",
          sincronizacionActiva: true,
          ultimaSincronizacion: new Date(),
        });

        await db.insert(espoLeads).values([
          {
            nombre: "Suite Ofimática y Almacenamiento Cloud",
            organismo: "I. Municipalidad de Valparaíso",
            codigoProceso: "1580-44-CA26",
            etapa: "Interés",
            montoClp: 8900000,
            probabilidad: 65,
            asignadoA: "Equipo Compra Ágil",
            notaStream: "Bases extraídas a Markdown; pendiente cotización final antes del cierre.",
          },
          {
            nombre: "Licencias Corporativas y Seguridad Cloud",
            organismo: "Servicio de Impuestos Internos",
            codigoProceso: "1605-61-LP26",
            etapa: "TDR",
            montoClp: 148500000,
            probabilidad: 55,
            asignadoA: "Dirección Licitaciones",
            notaStream: "Cruce con ISO 27001 y CV Jefe de Proyecto arroja 92% de compatibilidad.",
          },
          {
            nombre: "Licencias Google Workspace + reCAPTCHA",
            organismo: "Registro Civil e Identificación",
            codigoProceso: "2239-19-LP26",
            etapa: "Preparando",
            montoClp: 96400000,
            probabilidad: 75,
            asignadoA: "Célula Cloud",
            notaStream: "Carta de partner lista y anexo económico revisado.",
          },
        ]);
      }

      const [{ ocCount }] = await db
        .select({ ocCount: sql<number>`count(*)::int` })
        .from(ordenesCompraMp);

      if (ocCount === 0) {
        await db.insert(ordenesCompraMp).values([
          {
            codigo: "3134-45-CM26",
            nombre: "EQUIPAMIENTO COMPUTACIONAL Y LICENCIAS SIG",
            organismo: "DIRECCION GENERAL DEL TERRITORIO MARITIMO Y M.M.",
            unidadCompra: "DIRECTEMAR — Adquisiciones",
            proveedor: "ACTIVA TECNOLOGÍA LTDA.",
            comuna: "Valparaíso",
            region: "Región de Valparaíso",
            contactoNombre: "Carlos Eduardo Bañados Eisermann",
            contactoEmail: "cbanados@directemar.cl",
            contactoTelefono: "+56 32 2208121",
            montoClp: 28557732,
            fechaEnvio: relDate(-4, 11, 15),
          },
          {
            codigo: "5240-95-SE26",
            nombre: "SUSCRIPCIÓN CRÉDITOS GOOGLE MAPS API Y EQUIPAMIENTO",
            organismo: "Carabineros de Chile — Dirección de Logística",
            unidadCompra: "Dirección de Compras Públicas de Carabineros",
            proveedor: "OPCIONES CLOUD S.A.",
            comuna: "Santiago",
            region: "Región Metropolitana",
            contactoNombre: "Stte. Joselyn Canible Cáceres",
            contactoEmail: "joselyn.canible@carabineros.cl",
            contactoTelefono: "+56 2 29220555",
            montoClp: 94377802,
            fechaEnvio: relDate(-7, 16, 40),
          },
          {
            codigo: "4975-546-CM26",
            nombre: "SERVIDORES CLOUD Y ESTACIONES DE GEOPROCESAMIENTO",
            organismo: "Ejército de Chile",
            unidadCompra: "Dirección de Finanzas — DIFE",
            proveedor: "TECHNOSYSTEMS SPA",
            comuna: "Santiago",
            region: "Región Metropolitana",
            contactoNombre: "Heriberto Cortez Contreras",
            contactoEmail: "heriberto.cortezchilecompra@ejercito.cl",
            contactoTelefono: "+56 2 26932601",
            montoClp: 18402779,
            fechaEnvio: relDate(-9, 10, 20),
          },
          {
            codigo: "1605-88-CM26",
            nombre: "RENOVACIÓN LICENCIAS POWER BI Y CONECTORES DATOS",
            organismo: "Servicio de Impuestos Internos (SII)",
            unidadCompra: "Subdirección de Informática",
            proveedor: "DATA ANALYTICS CHILE SPA",
            comuna: "Santiago",
            region: "Región Metropolitana",
            contactoNombre: "Unidad de Contratos TI",
            contactoEmail: "adquisiciones.ti@sii.cl",
            contactoTelefono: "+56 2 23951115",
            montoClp: 42900000,
            fechaEnvio: relDate(-12, 15, 0),
          },
          {
            codigo: "2190-14-SE26",
            nombre: "DESARROLLO VISOR TERRITORIAL Y CATASTRO MUNICIPAL",
            organismo: "I. Municipalidad de Temuco",
            unidadCompra: "SECPLA / Informática",
            proveedor: "GeoSolve SpA",
            comuna: "Temuco",
            region: "Región de La Araucanía",
            contactoNombre: "Gladys Bustos Mardones",
            contactoEmail: "gbustos@temucochile.com",
            contactoTelefono: "+56 45 2973356",
            montoClp: 36800000,
            fechaEnvio: relDate(-18, 12, 30),
          },
          {
            codigo: "3134-134-CM26",
            nombre: "LICENCIAS GOOGLE WORKSPACE Y SOPORTE ESPECIALIZADO",
            organismo: "Universidad de Chile",
            unidadCompra: "Facultad de Ciencias Físicas y Matemáticas",
            proveedor: "GeoSolve SpA",
            comuna: "Santiago",
            region: "Región Metropolitana",
            contactoNombre: "Erika Leticia Rojas Cabello",
            contactoEmail: "erojasc@ing.uchile.cl",
            contactoTelefono: "+56 2 29784421",
            montoClp: 24760000,
            fechaEnvio: relDate(-24, 9, 45),
          },
        ]);
      }

      const [{ reglasCount }] = await db
        .select({ reglasCount: sql<number>`count(*)::int` })
        .from(alertasReglas);

      if (reglasCount === 0) {
        await db.insert(alertasReglas).values([
          {
            nombre: "Stack Core GeoSolve (Google Maps, GIS, GCP, Visor)",
            palabrasClave: "google maps, gis, sig, visor, gcp, google cloud",
            tipos: "licitacion,convenio_marco,compra_agil",
            montoMinimoClp: 5000000,
            activa: true,
          },
          {
            nombre: "Convenio Marco Desarrollo & IA Gemini",
            palabrasClave: "convenio marco, software, desarrollo, gemini, workspace",
            tipos: "convenio_marco,licitacion",
            montoMinimoClp: 20000000,
            activa: true,
          },
          {
            nombre: "Compra Ágil Rápida Licencias (< $15M)",
            palabrasClave: "licencias, compra agil, cloud, reCAPTCHA, ofimatica",
            tipos: "compra_agil",
            montoMinimoClp: 0,
            activa: true,
          },
        ]);
      }
    } catch (error) {
      seedPromise = null;
      console.error("[seed] Error sembrando Radar V4:", error);
    }
  })();

  return seedPromise;
}
