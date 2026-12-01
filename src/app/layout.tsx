import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = {
  title: "Radar de Oportunidades — CRM (APP V4)",
  description:
    "Índice de Mercado Público Chile (Licitaciones, Convenio Marco y Compra Ágil), Análisis IA en 5 bloques, Bases PDF a Markdown, Cruce con Mi Empresa y Respaldo en tiempo real APP V4.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
