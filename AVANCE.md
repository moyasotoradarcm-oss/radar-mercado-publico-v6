# Nota de avance — Radar Mercado Público V6

Fecha: 25-12-2026 (viernes). Copia de trabajo para retomar mañana.
Commit actual: `5f760af` (main, 3 commits por delante de origin/main, sin push).

## Dónde nos quedamos

- **Pantalla de desarrollo `/dev` creada y commiteada** (`src/app/dev/page.tsx`):
  - Estado del ciclo (modo local/nube, último ciclo, detalle).
  - Botones "Forzar Ciclo Local" (`POST /api/robots` con `ejecutar_ciclo_horario`) y "Estado Nube" (`/api/estado-ciclo`).
  - Buscador a `/api/oportunidades?q=...` y tabla de 20 procesos con multi-moneda (CLP y UF vía `formatClp(monto, moneda)`).
  - **Selector de tema con 3 botones (Automático / Claro / Oscuro)**, persistido en `localStorage` (clave `devTheme`):
    - Claro: fondo marfil `#FAF7F0`, letras negras.
    - Oscuro: paleta slate (`bg-slate-950`, `text-slate-200`).
    - Automático: respeta `prefers-color-scheme`.
  - Corregido el bug donde "Claro" no hacía nada (colores estaban hardcodeados en oscuro).
- **Cambios anteriores sin publicar en origin** (3 commits):
  - `b35a784` Mejoras estado-ciclo y soporte multi-moneda en fichas.
  - `1ab0a8a` Mapeo de comprador para prefijo 5802363 y Hospital Carlos Van Buren.
  - `5f760af` Pantalla `/dev` con selector de tema.
- **Árbol de trabajo**: limpio salvo locales no versionados (`.claude/`, `next-env.d.ts`) — no se suben.
- **Servicio local**: dev server en `localhost:3000` (config en `.claude/launch.json`).

## Qué vamos a realizar mañana

1. **Decidir el alcance del tema**: hoy los botones de tema solo viven en `/dev`.
   Opciones: (a) dejarlo así, (b) agregar los botones al dashboard `/`,
   (c) llevar el tema a toda la app (requiere revisar la configuración de Tailwind:
   no hay `tailwind.config.*`; verificar `postcss.config.mjs` / `globals.css` — probable Tailwind v4).
2. **Publicar los 3 commits**: `git push` a origin/main cuando estemos seguros.
3. **Revisión general pendiente** (pedido original): confirmar que registros,
   licitaciones, convenio marco y compra ágil se comunican bien con la API de
   Mercado Público; seguridad (`.env` fuera del repo, sin credentials expuestos)
   y agilidad de desarrollo.
4. **Prueba de despliegue**: validar el cron + estado local/nube contra Vercel/Neon
   (config de `6c9856e`) — comparar "Ciclo Local" vs "Estado Nube" en producción.

## Ideas

- **Botón de transición suave** del tema: animar el cambio claro/oscuro (transición de 200ms en fondo y texto).
- **Panel de tests rápidos en /dev**: botones para correr y ver el resultado de cada fuente
  (licitaciones, convenio marco, compra ágil) por separado, con timestamp y error del último run.
- **Filtro de alertas por comprador/prefijo**: hay 108 alertas; filtrar por 5802363 u otros prefijos conocidos.
- **Multi-moneda extendida**: hoy CLP y UF; considerar USD/EUR para convenios internacionales.
- **Cronómetro de ciclo**: mostrar en `/dev` cuánto tardó el último ciclo local y la diferencia con la última ejecución en nube.
- **Backup automático**: la pantalla `/copia` existe — revisar si hace snapshot de datos y sumarle aviso de última copia.
- **Test del mapeo de compradores**: los fixes de `1ab0a8a` y `26ea047` no tienen tests; un test unitario de mapeo de prefijos evitaría regresiones.
- **Documentar `/dev`**: un botón "¿Cómo funciona?" que muestre el flujo ciclo local ↔ nube.
