import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

function toIcsUtc(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function escapeIcsText(s: string): string {
  return (s || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

export async function GET(request: NextRequest) {
  const sp = new URL(request.url).searchParams;
  const codigo = sp.get("codigo") || "LICITACION-MP";
  const titulo = sp.get("titulo") || "Cierre Licitación Mercado Público";
  const comprador = sp.get("comprador") || "Organismo Público de Chile";
  const fechaRaw = sp.get("fechaCierre") || "";
  const url =
    sp.get("url") ||
    `https://www.mercadopublico.cl/BuscarLicitacion?codigo=${encodeURIComponent(codigo)}`;

  let dtEnd = new Date(fechaRaw);
  if (Number.isNaN(dtEnd.getTime())) {
    dtEnd = new Date(Date.now() + 3 * 86_400_000);
  }
  const dtStart = new Date(dtEnd.getTime() - 60 * 60 * 1000);
  const dtStamp = new Date();

  const summary = `CIERRE LICITACION: ${codigo} - ${titulo}`;
  const description = `Organismo Comprador: ${comprador}\nCodigo Mercado Publico: ${codigo}\nFicha Oficial: ${url}\nAgendado desde Radar de Oportunidades CRM V6 (GeoSolve SpA).`;

  const icsLines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GeoSolve SpA//Radar Oportunidades CRM V6//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${codigo}-${dtEnd.getTime()}@radar-geosolve.cl`,
    `DTSTAMP:${toIcsUtc(dtStamp)}`,
    `DTSTART:${toIcsUtc(dtStart)}`,
    `DTEND:${toIcsUtc(dtEnd)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `LOCATION:${escapeIcsText(url)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT120M",
    "ACTION:DISPLAY",
    "DESCRIPTION:Recordatorio 2 horas antes del cierre en Mercado Publico",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return new Response(icsLines.join("\r\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="MercadoPublico_${codigo}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
