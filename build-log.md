# Build log

Código: `replica/app` (monorepo npm: `apps/extension`, `packages/engine`, `packages/shared`, `packages/ui`).
Prueba: `cd app/apps/extension && npx wxt build && python3 test/e2e.py` (Chrome for Testing con la extensión cargada, 4 páginas de prueba locales).
Capturas para replica-diff: `replica/clone-screens/`.

| ID | fecha | estado | falta | más difícil de lo esperado |
| --- | --- | --- | --- | --- |
| S01 Home | 2026-11-27 | done | ícono de la extensión; las otras 7 herramientas son "Pronto" | — |
| S02 Picker | 2026-11-27 | done | probar en sitios reales (solo se probó en páginas de prueba) | bloquear los clics del sitio sin romper el selector |
| S03 Lista: config | 2026-11-27 | done | — | — |
| S04 Progreso | 2026-11-28 | done | — | — |
| S07 Emails | 2026-11-28 | partial | páginas que pintan los correos con JavaScript (hoy se lee el HTML con fetch); regex propios y filtro de dominio; complemento de redes; pantalla de intro | nada: pasó todo en el primer intento |
| S09 Imágenes | 2026-11-27 | partial | filtros; varias páginas e importar URLs (PRO) | una pestaña en segundo plano no dispara eventos de scroll: el auto-scroll necesita la página visible (en uso real lo está) |
| S17 Data Table | 2026-11-27 | partial | redimensionar columnas, merge, filtros de limpieza, importar CSV, descargar imágenes | — |

## Notas
- **Paginación con recarga:** el content script se pierde al cambiar de página. El background guarda el estado justo antes del clic y vuelve a inyectar el script cuando la página nueva termina de cargar. Primer fallo: `storage.session` no se puede usar desde un content script; ahora el estado pasa por el background.
- **Diferencia a propósito con el original:** la vista previa aparece dentro del panel y no abre la tabla en otra pestaña. Así no hay que cerrarla para elegir el botón Siguiente, que es un paso que el video del original obliga a hacer.
- **Columnas en tabla:** las columnas se guardan dentro del registro de la tabla y no en una tabla aparte como dice `architecture.md`. Es lo mismo con menos código. `shortcut: todas las filas se cargan en memoria en el Data Table; pasar a paginado de Dexie si una tabla supera ~100k filas.`
- **Sala limpia (2026-11-27):** el usuario adjuntó los archivos empaquetados de la extensión original (bundles JS, manifest, HTML). No se usaron ni se copiaron al proyecto, y no se va a construir nada a partir de ellos. Todo el código de este repo se escribió antes, desde documentación pública y capturas.
- Resultado e2e imágenes (2026-11-27): 5/5 sin scroll · 8/8 con auto-scroll · 8/8 descargas completas · ícono de 16px excluido · repetidas unidas · 0 errores de JS. `shortcut: "descargada" = Chrome aceptó la descarga, no que terminó; si hace falta exactitud, escuchar downloads.onChanged.`
- Resultado e2e emails (2026-11-28): orden de entrada, correo en texto + ofuscado en la página de contacto, mailto con parámetros, sin el dominio externo ni falsos positivos tipo logo@2x.png, 404 como error sin detener el lote, repetidas unidas · 0 errores de JS.
- Resultado e2e (2026-11-28): Excel con filas, encabezado en negrita, fila congelada y filtro (verificado con openpyxl) · Detener conserva lo parcial y no sigue.
- Resultado e2e (2026-11-27): scroll 100/100 · paginación con recarga 45/45 · paginación sin recarga 40/40 · ver más 40/40 · CSV con BOM · 0 errores de JS.
- **S05/S06 Páginas (2026-11-28) — hecho.** Pegar/CSV/tabla de URLs (componente `UrlSource` compartido con Emails), selector de datos con 3 selectores de respaldo, texto/link/imagen, 1–5 pestañas en segundo plano, reintentos con backoff, 404 sin reintento, una fila por URL con estado, Detener cierra las pestañas. Falta: sitemap y recipe como fuente de URLs, Automatic Extract, Page Metadata. `shortcut:` las filas entran en el orden en que terminan, no en el de la lista; toma solo el primer elemento que coincide con cada campo; si el service worker se reinicia a media corrida no se retoma. Más difícil de lo esperado: leer el código HTTP sin permisos extra (se usa `responseStatus` de la navegación) y que el selector único de la página de muestra puede no servir en otras (por eso los respaldos).
- Resultado e2e páginas (2026-11-28): 3 datos elegidos con el selector y nombres sugeridos · campo Link · repetidas unidas · página que pinta con JS a los 800 ms (espera) · 404 como error sin parar el lote · página sin campos marcada · 0 pestañas de trabajo abiertas al final · Detener a media corrida (parcial, sin pestañas) · 0 errores de JS.
