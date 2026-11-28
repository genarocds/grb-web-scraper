# Recon map: Ultimate Web Scraper (extensión de Chrome + Cloud web + servidor MCP)

Scope: producto completo — extensión de Chrome (side panel + Data Table), Cloud Platform (dashboard, automatizaciones programadas, integraciones) y conexión MCP para agentes de IA.
For: producto para vender (marca propia del usuario, p. ej. bajo GRB Media).
Date: 2026-11-27

> Método: solo fuentes públicas (sitio, docs, pricing, changelog, Chrome Web Store, terceros). No se usó ninguna cuenta, no se leyó código de la extensión ni se registraron llamadas de red.
> Términos: la sección 2 de sus Terms prohíbe hacer ingeniería inversa, descompilar o revender el software, y saltarse controles de acceso. No dice nada explícito sobre construir un producto competidor. Por eso este mapa sale solo de documentación pública y no se instala ni se desarma la extensión. (No soy abogado: si vas a vender, consulta a uno.)
> `replica/screens/` tiene 3 capturas públicas que dio el usuario (solo referencia, nunca van en el clon). Las medidas están en `design/measurements.md`.

## Sources
| # | source | URL | notes |
| --- | --- | --- | --- |
| 1 | Marketing site | https://ultimatewebscraper.com/ | Las 3 superficies, el loop principal, mapa de enlaces |
| 2 | Pricing | https://ultimatewebscraper.com/pricing | Pro $60/año, Pro+ $99/año, Team $249/año (6 asientos); créditos cloud |
| 3 | Terms | https://ultimatewebscraper.com/terms | Prohíbe ingeniería inversa / reventa |
| 4 | Docs índice | https://ultimatewebscraper.com/docs | Árbol completo de docs |
| 5 | List Extractor | https://ultimatewebscraper.com/docs/extension/list-extractor | Picker, auto-scroll / paginación / load more, velocidad |
| 6 | Page Extractor | https://ultimatewebscraper.com/docs/extension/page-extractor | 5 fuentes de URLs, pasos, ajustes de corrida, reintentos |
| 7 | Data Table | https://ultimatewebscraper.com/docs/extension/data-table | Edición, 10 tipos de columna, limpieza, retención |
| 8 | Recipes | https://ultimatewebscraper.com/docs/extension/recipes | Guardar / correr / JSON / importar / exportar |
| 9 | Exporting | https://ultimatewebscraper.com/docs/extension/exporting-data | CSV, XLSX, JSON, Sheets, Shopify CSV, portapapeles |
| 10 | Email Extractor | https://ultimatewebscraper.com/docs/extension/email-extractor | Deep scan, ofuscación, regex |
| 11 | Social Link Extractor | https://ultimatewebscraper.com/docs/extension/social-link-extractor | 7 plataformas + regex |
| 12 | Image Downloader | https://ultimatewebscraper.com/docs/extension/image-downloader | 3 modos, grupos por tamaño, nombres |
| 13 | Sitemap Explorer | https://ultimatewebscraper.com/docs/extension/sitemap-explorer | Árbol tri-estado, tope 50k URLs |
| 14 | Shopify Extractor | https://ultimatewebscraper.com/docs/extension/shopify-extractor | Una fila por variante, CSV de 35 columnas |
| 15 | Cloud overview | https://ultimatewebscraper.com/docs/cloud | Herramientas soportadas, créditos |
| 16 | Running tasks | https://ultimatewebscraper.com/docs/cloud/running-tasks | Wizard de 2 pasos, grupos de config |
| 17 | Scheduling | https://ultimatewebscraper.com/docs/cloud/scheduling | 11 presets, UTC, sin cron |
| 18 | Integrations | https://ultimatewebscraper.com/docs/cloud/integrations | Sheets create/replace/append, webhook |
| 19 | Dashboard | https://ultimatewebscraper.com/docs/cloud/dashboard | Automatizaciones, timeline, tablas, workspaces, billing |
| 20 | AI / MCP | https://ultimatewebscraper.com/docs/ai | OAuth vs token, niveles de acceso |
| 21 | MCP tool reference | https://ultimatewebscraper.com/docs/ai/tools | ~30 tools agrupadas por acceso — prácticamente el API |
| 22 | Changelog | https://ultimatewebscraper.com/changelog | Lo reciente: MCP/Claude (jul 2026), Page Extractor 2.0, Recipes |
| 23 | FAQ | https://ultimatewebscraper.com/docs/faq | Limitaciones (LinkedIn bloqueado, shadow DOM, sin ZIP) |
| 24 | Chrome Web Store | https://chromewebstore.google.com/detail/ultimate-web-scraper/pdeldjlcnhallaapdggcmhpailpnnkmg | 4.7★ / 198 ratings, v3.0, capturas |
| 25 | Reseñas CWS | https://chromewebstore.google.com/detail/ultimate-web-scraper/pdeldjlcnhallaapdggcmhpailpnnkmg/reviews | Para replica-entrepreneur |
| 26 | Video demo | https://ultimatewebscraper.com/assets/videos/demo-products.mp4 | Flujo F01 clic a clic |
| 27 | Comparación de tercero | https://thunderbit.com/blog/thunderbit-vs-ultimate-web-scraper | Posicionamiento vs competidor |
| 28 | Listing MCP | https://mcpservers.org/servers/ultimate-web-scraper-mcp | URL `mcp.ultimatewebscraper.com/mcp`, transporte HTTP |
| 29 | Herramientas web gratis | https://ultimatewebscraper.com/tools | 8 herramientas web gratis como imán de SEO |
| 30 | Video: List Extractor (3:56, jun 2025) | https://www.youtube.com/watch?v=z4mK-PTSUPE | Transcripción: F01 clic a clic, velocidad editable con lápiz, funciones del Data Table (día/noche, mostrar imágenes, renombrar/borrar tablas) |
| 31 | Capturas públicas (Chrome Web Store / marketing) | replica/screens/ | Medidas de layout y tema; ver design/measurements.md |
| 32 | Capturas del usuario usando la extensión (2026-11-27) | replica/screens/u1–u7 | Home con banners, cuenta/licencia, Data Table con tabla de ejemplo, menú Export, Image Downloader vacío y con resultados, intro de Email |

## Core loop
Haces clic en una lista de cualquier página, la extensión la convierte en tabla (con scroll / paginación), la limpias en el Data Table y la exportas a Excel / CSV / Sheets. Lo que se paga es repetir eso en la nube con horario y conectarlo a Sheets, webhooks o a tu IA.

## Screens
| ID | screen | route / how to reach | purpose | key components | states seen |
| --- | --- | --- | --- | --- | --- |
| S01 | Side panel: Home | Ícono de la extensión → side panel | Lanzar herramientas, ir a DATA / CLOUD / Recipes / historial | Header (logo, picker rápido, MENU / HISTORY / DATA), ToolList en una columna con color por categoría, sección Cloud (Run in Cloud, Dashboard), Roadmap, DetectBanner (Shopify) | default, tienda Shopify detectada, página no soportada (chrome://, LinkedIn) |
| S02 | List Extractor: picker | S01 → "Click to Select List" | Elegir el contenedor de la lista en la página | ElementPicker overlay, HoverHighlight, tooltip "List with N items found — Smart detection" | hover, detectado, no detectado (<3 ítems similares) |
| S03 | List Extractor: configurar y correr | Después de confirmar en S02 | Elegir cómo cargar más, velocidad, correr | SegmentedControl (Auto-Scroll / Pagination / Load More), picker del botón Next o Load More, SpeedProfile (Slow / Normal / Fast con tiempos editables), Run / Stop | preview, corriendo (filas en streaming), detenido con resultados parciales, terminado |
| S04 | Overlay de progreso / completado (compartido) | Durante y después de cualquier herramienta | Progreso, conteos, abrir tabla, guardar recipe | ProgressOverlay, contadores, Open Data, "Save as recipe", Run in Cloud | corriendo, fallos por URL, completado, cancelado |
| S05 | Page Extractor: fuente de URLs | S01 → Page Extractor | Cargar la lista de URLs | SourceTabs (Upload CSV, Data Source, Sitemap Explorer, Cloud Data Source, Recipe), ColumnChooser, UrlList con quitar y vista previa | vacío, CSV sin columna de URL, cargado, Cloud Data Source requiere login |
| S06 | Page Extractor: pasos y ajustes | S05 → siguiente (la 1.ª URL carga en la pestaña) | Definir campos y configurar la corrida | StepList ordenada (Element picker, Automatic Extract, Page Metadata, Phone Numbers, Google Maps), toggle Faster Extraction, sliders delay / timeout, toggle anti-bot, reintentos | sin datos estructurados, Automatic Extract añadido solo, modo Maps, errores por URL |
| S07 | Email Extractor | S01 → Email | Buscar correos en sitios | Inputs (manual / CSV / data source), ajustes de deep scan (profundidad 1–5, links 1–50, mismo dominio, delay), regex, filtro de dominio, add-on social | vacío, corriendo, por URL: sin correos / falló |
| S08 | Social Link Extractor | S01 → Social | Encontrar perfiles sociales | Mismos inputs que S07, checkboxes de plataformas (7), patrones regex propios, add-on de email | igual que S07 |
| S09 | Image Downloader | S01 → Images (escanea la pestaña al abrir) | Descargar imágenes en lote | ModeTabs (Scan Page / Scan Pages / Import URLs), ImageGrid agrupado por tamaño, FilterBar (texto, ancho/alto, extensión, tipo, alt), toggle auto-scroll, opciones de carpeta, Download por imagen / grupo / todo | escaneando, grupo "Unknown" (CORS), descargando, cancelado |
| S10 | Shopify Extractor | Banner en S01 o herramienta | Exportar el catálogo de una tienda | StoreCard (nombre, moneda, nº productos, colecciones), selector de alcance (todo / multi-select de colecciones), toggle de 2.ª pasada detallada | escaneando, listo, extrayendo, "can't extract" (headless / WAF), tienda con contraseña rechazada |
| S11 | Sitemap Explorer | S01 → Sitemap o desde S05 | Descubrir URLs y elegir cuáles usar | TreeView con checkboxes tri-estado, búsqueda multi-palabra, contador de seleccionadas, Stop, Continue → S06, Export CSV | escaneando, tope (50k), sin sitemap, re-escaneo al cambiar de sitio |
| S12 | Page Text Extractor | S01 → Text | Sacar el texto limpio de la página | (guess) vista de texto, copiar / exportar | (no documentado) |
| S13 | Recipes manager | S01 → Recipes | Gestionar setups guardados | RecipeList (nombre, herramienta, Run), renombrar, JsonEditor con validación en vivo, borrar, export una / todas, import | vacío, badge "Outdated" / incompatible, import con sufijo "(imported)" |
| S14 | Settings | Side panel → Settings | Retención, licencia, workspace, soporte | Retención (100 / 500 / 1000 tablas), desbloquear PRO con licencia, cambiar workspace, enlace a soporte | free, PRO, con sesión cloud |
| S15 | Run in Cloud: paso 1 | S01 → CLOUD → Run in Cloud | Elegir una automatización local ya probada | Lista del historial local, 2 automatizaciones demo | sin historial (solo demos), tipo no soportado |
| S16 | Run in Cloud: paso 2 + éxito | S15 → siguiente | Configurar y lanzar | Preview de la automatización, SchedulePicker (11 presets), grupos en acordeón (Automation, Page Unblocker, Integrations, Browser Location, User Agent & Viewport, Data Cleanup, Cookies & Storage), Run Now / Run & Schedule | sin créditos / plan free, lanzado → link al dashboard |
| S17 | Data Table | Botón DATA / VIEW DATA, se abre solo tras extraer; pestaña propia, tema claro con toggle día/noche | Ver, editar, limpiar, exportar | TableSelector, toggle de imágenes, Descargar imágenes (favicon, nombre, filas, tag de herramienta, fecha, búsqueda), grid virtualizada, menú de columna (renombrar, tipo, borrar, merge), drag para reordenar, resize, búsqueda, CleanupFilters, toggle debug columns, ExportMenu, banner de Live mode con pausa, import CSV, tablas de ejemplo | vacío (tablas de ejemplo), live, pausado, filtrado, celda editada |
| S18 | Modal de descarga de imágenes en lote | S17 → columnas de imagen | Descargar imágenes de columnas | Selector de columnas, modo de nombre (secuencial / por columna / patrón multi-columna) | descargando, terminado |
| S19 | Modal de merge de columnas | S17 → menú de columna → Merge | Unir 2+ columnas | Multi-select de columnas, separador, nombre nuevo | inválido (<2 columnas) |
| S20 | Cloud: sign in | cloud.ultimatewebscraper.com/signin | Autenticarse | Email / Google (guess) | error, enlace mágico enviado (guess) |
| S21 | Cloud: lista de automatizaciones | Home del dashboard | Ver todas las automatizaciones | Filas: nombre, herramienta, horario, estado, última corrida (guess en columnas) | vacío, activa, pausada |
| S22 | Cloud: detalle de automatización / timeline de corridas | S21 → fila | Historial y qué falló y por qué | RunHistory, RunTimeline (por URL: ok / falló + motivo), editar horario, pausar / reanudar, stop, borrar | corriendo, éxito, falló, detenida |
| S23 | Cloud: tabla de datos | S22 → resultados / lista de tablas | Tabla de resultados en la nube | Grid virtualizada, editar celda / columna, filtro antes de exportar, ExportMenu (CSV / XLSX / JSON / portapapeles / Sheets), descarga de imágenes | filas llegando en vivo, grande (virtualizada) |
| S24 | Cloud: integraciones | Nav del dashboard | Cuentas conectadas y acceso de IA | Conexión de Google, lista de tokens de acceso con config lista para pegar, URL del conector MCP | sin conexiones, token creado |
| S25 | Cloud: billing | Nav del dashboard | Plan, créditos, upgrade, top-up | PlanCard, CreditMeter, Upgrade / Downgrade, Top up, portal de facturación | free, activo, sin créditos, cancelado (activo hasta fin de año) |
| S26 | Cloud: workspaces y equipo | Selector de workspace / ajustes | Cambiar workspace, invitar | WorkspaceSwitcher, lista de miembros, invitar, reasignar asiento (6 máx en Team) | un solo workspace, compartido, asientos llenos |
| S27 | MCP: pantalla de consentimiento OAuth | La app de IA abre el flujo de sign-in | Conceder acceso a una IA | Sign in, elegir workspace, elegir nivel de acceso (lectura / completo) | concedido, denegado |

Fuera del producto: landing, pricing, docs, 8 herramientas web gratis (`/tools/*`) y páginas de "scrapers" por sitio para SEO. Eso le toca a replica-launch, no al app.

## Evidencia nueva (capturas del usuario, u1–u7)
- **S01 Home:** header con logo, campana de notificaciones (con punto rojo) y ajustes. Barra con botón de selector rápido + pestañas MENU / CLOUD / DATA. Tarjetas que se pueden cerrar: pedir calificación (5 estrellas) y promo "conectar con IA". La sección Herramientas tiene un enlace a recipes. Bloque de cuenta: iniciar sesión, registrar licencia, e integraciones cloud (Claude, ChatGPT).
- **S17 Data Table:** header oscuro con selector de tabla (conteo de filas en una burbuja), botón de columnas con conteo, modo noche y Export como CTA principal. Subbarra: id de tabla, filas, badge "Sample", búsqueda, Descargar imágenes y toggle Incluir imágenes. Encabezados en mayúsculas con ícono de tipo. **Los ratings se muestran como estrellas + "4/5"**. Vienen **dos tablas de ejemplo** (productos y reseñas).
- **Menú Export:** panel con título, total de filas en grande y una opción por formato con ícono, nombre y una línea de descripción (CSV, Excel, Google Sheets, JSON, Copiar).
- **S09 Imágenes:** Escanear página, Escanear páginas y Importar URLs, estas dos **con corona = PRO**. Descargar (N) se deshabilita sin imágenes. Toggle de auto-scroll y estado vacío. Con resultados: botones de filtro y ajustes, "N imágenes encontradas", grupos por tamaño ("17 IMAGES · Large · 490×871") con "Descargar 17" y miniaturas con descarga individual.
- **S07 Emails:** **pantalla de intro** la primera vez: explicación corta, ilustración animada y CTA "Empezar".
- **Gating PRO:** se marca en la UI con un ícono junto a la acción, no se oculta.

## Flows
F01 Extraer una lista y exportar a Excel (el loop principal)
    S01 -> S02 -> S03 -> S04 -> S17 -> ExportMenu
    happy path clicks: 6 (abrir panel, Click to Select List, clic en contenedor, Run, Export, Excel)
    edge: <3 ítems similares (no detecta); la lista vive en shadow DOM o en iframe de otro origen; no aparece botón Next; Stop a mitad (se quedan las filas parciales); LinkedIn bloqueado

F02 Extraer páginas de detalle a partir de una lista
    S17 (resultados de F01) -> S05 (Data Source, elegir columna de link) -> S06 (picker en la 1.ª URL + Automatic Extract) -> S04 -> S17
    happy path clicks: ~7
    edge: URLs que dan 404 (sin reintento); timeouts (se reintentan con backoff); una página sin datos estructurados; variantes colapsadas en una fila

F03 Sitemap → extraer secciones elegidas
    S01 -> S11 (marcar /collections/shoes) -> Continue -> S06 -> S04 -> S17
    happy path clicks: ~5
    edge: sin sitemap; sitemap .gz o índice anidado; más de 50k URLs (tope); el usuario cambia de sitio a mitad del escaneo

F04 Lista de leads (correos + redes) desde un CSV
    S01 -> S07 -> Upload CSV -> elegir columna -> activar add-on social -> Run -> S04 -> S17 -> Export
    happy path clicks: ~7
    edge: correos ofuscados "(at)"; correos dentro de imágenes (no se detectan); sitios lentos con JS; el deep scan se sale del dominio (apagado por defecto)

F05 Catálogo Shopify → CSV para re-importar
    S01 (banner Shopify) -> S10 -> elegir colecciones -> Run -> S17 -> Export → Shopify CSV
    happy path clicks: 5
    edge: tienda con contraseña; tienda headless o bloqueada por WAF (pantalla "can't extract", sugiere F01); rate-limit (backoff); producto en varias colecciones (se escribe una vez)

F06 Guardar, volver a correr y compartir una recipe
    S04 -> Save as recipe -> S13 -> Run (la pestaña navega a la URL guardada) ; S13 -> Export → JSON -> (otro usuario) Import
    happy path clicks: 3 para guardar, 2 para correr
    edge: choque de nombres (sufijo "(imported)"); recipe de una versión más nueva (badge Outdated); JSON inválido en el editor

F07 Descargar imágenes en lote
    S01 -> S09 -> filtro "Large only" -> Download all
    happy path clicks: 3
    edge: imágenes lazy (activar auto-scroll); URIs data: omitidas; CORS → grupo "Unknown"; varias páginas → subcarpeta por página

F08 Pasar a la nube con horario + Google Sheets en modo append
    S01 -> CLOUD -> S15 (elegir automatización) -> S16 (horario Daily, Integrations → Sheets append, Browser Location) -> Run & Schedule -> éxito -> S22
    happy path clicks: ~8 (+ OAuth de Google la primera vez)
    edge: sin plan pagado / sin créditos; nunca corrió nada local (solo demos); el sitio requiere login (Cookies & Storage); se acaban los créditos a mitad de una corrida programada (no documentado — hay que diseñarlo)

F09 Conectar Claude u otra IA por MCP
    (app de IA) pegar la URL del conector -> S27 (sign in, workspace, nivel de acceso) -> la IA llama list_tables / query_table
    happy path clicks: 4
    edge: cliente sin soporte OAuth → token de S24; conexión de solo lectura intenta hacer algo de escritura (rechazado); plan free (sin workspace cloud)

F10 Extracción iniciada por la IA con estimado y confirmación
    chat -> analyze_website (gratis) -> discover_sitemap (cotiza 25 créditos, confirmar) -> select_sitemap_urls -> scrape_pages (estimado → confirmar) -> get_run -> query_table / export_table
    happy path: 2 confirmaciones del usuario
    edge: no se encuentran URLs (no se cobra); la corrida falla a mitad; >500 URLs pegadas (usar una columna de tabla)

F11 Upgrade o top-up de créditos
    S25 -> elegir plan -> checkout -> vuelve a S25
    happy path clicks: 3
    edge: downgrade (aplica al renovar); cancelar (activo hasta fin del año pagado); los créditos no pasan al año siguiente

F12 Invitar a un compañero (Team)
    S26 -> Invite -> email -> aceptar -> el compañero tiene PRO en la extensión
    happy path clicks: 3
    edge: 6 asientos llenos; reasignar asiento; cambiar de workspace en la extensión (S14)

## Components
| component | variants | states | used on |
| --- | --- | --- | --- |
| ElementPicker overlay | contenedor de lista, botón (Next / Load More), campo | hover, seleccionado, inválido | S02, S03, S06 |
| ToolGrid / ToolCard | free, PRO, solo cloud | default, deshabilitado (página no soportada) | S01 |
| DetectBanner | Shopify, (futuro: Woo) | visible, descartado | S01 |
| ProgressOverlay | por herramienta | corriendo, parcial, completado, cancelado, falló | S04, S07–S11 |
| SegmentedControl | 2–5 opciones | — | S03, S05, S09 |
| SpeedProfile | Slow, Normal, Fast + tiempos editables | default, editado (persiste) | S03 |
| SourcePicker | manual, CSV, data source, sitemap, cloud, recipe | vacío, cargado, error | S05, S07, S08, S09 |
| ColumnChooser (columna de URL de un CSV) | auto-detectada, manual | — | S05, S07, S08 |
| StepList | picker, auto, metadata, teléfono, maps | añadido, quitado, reordenado | S06 |
| Slider / NumberField con rango | delay, timeout, profundidad, links | — | S06, S07, S08 |
| Toggle | — | on, off, deshabilitado | en todas |
| TreeView con checkboxes tri-estado | — | marcado, desmarcado, parcial | S11 |
| ImageGrid + Lightbox | agrupado por tamaño | cargando, error, seleccionado | S09, S17, S23 |
| FilterBar | imágenes, tabla | — | S09, S17 |
| DataGrid (virtualizada) | local, cloud | vacío, live, filtrado, editando, ordenado | S17, S23 |
| ColumnHeaderMenu | 10 tipos de columna | — | S17, S23 |
| TableSelector | — | buscando, vacío | S17 |
| ExportMenu | CSV, XLSX, JSON, Sheets, Shopify CSV, portapapeles | Shopify solo en tablas Shopify | S17, S23 |
| Modal | merge columnas, descarga de imágenes, confirmar | abierto, enviando | S18, S19, S13 |
| JsonEditor | — | válido, inválido | S13 |
| Badge | herramienta, PRO, Outdated, estado | — | S13, S17, S21 |
| Wizard / Stepper | 2 pasos | — | S15, S16 |
| Accordion de config | 7 grupos | colapsado, expandido | S16 |
| SchedulePicker | 11 presets | — | S16, S22 |
| RunTimeline | — | ok, falló + motivo | S22 |
| CreditMeter / PlanCard | — | normal, poco, vacío | S25, S14 |
| WorkspaceSwitcher | — | — | S14, S21–S26 |
| Toast | éxito, error, info | — | en todas |
| Side panel nav (Home, DATA, CLOUD, Settings) | — | — | S01–S16 |
| Nav lateral del dashboard | — | activo | S21–S26 |

## Inferred data model
User          id, email, name, auth_provider, created_at
              evidence: S20, pricing (seats), S27 sign-in
              confidence: high

Workspace     id, name, owner_id, plan (free | pro | pro_plus | team), credit_balance, seats_max
              evidence: dashboard doc ("cada workspace tiene su propio saldo"), pricing Team 6 seats
              confidence: high

Membership    workspace_id, user_id, role (owner | member), has_pro_seat
              evidence: Team "seats can be reassigned", invite desde ajustes
              confidence: medium (roles exactos = guess)

Subscription  workspace_id, plan, interval (annual), status (active | canceled | past_due), current_period_end, provider_id
              evidence: pricing FAQ (solo anual, downgrade al renovar, cancelar mantiene acceso)
              confidence: high

CreditLedger  id, workspace_id, delta, reason (grant | topup | run_page | sitemap_discovery | unblocker | labeling), run_id?, created_at
              evidence: 1 crédito por página, discovery fijo de 25, la renovación da el cupo anual completo y no se acumula
              confidence: high

License       key, user_id, type (lifetime_legacy)
              evidence: pricing "lifetime license holders can keep using their key"
              confidence: medium — solo necesario si vendes licencias de por vida

LocalTable    (IndexedDB) id, name, favicon, tool, source_url, created_at, row_count, recipe_id?
              evidence: S17 TableSelector, retención 100 / 500 / 1000
              confidence: high

Column        table_id, key, name, type (text | number | price | date | link | image | email | phone | address | metadata), order, width, hidden, is_debug
              evidence: doc de Data Table (10 tipos, reordenar / redimensionar, columnas debug)
              confidence: high

Row           table_id, idx, data (json: column_key → value), source_url, dedupe_hash
              evidence: "filas duplicadas se omiten", orden original por defecto
              confidence: medium

CellEdit      table_id, row_idx, column_key, old_value, new_value, at
              evidence: "cell changes have modification history"
              confidence: medium

Recipe        id, name, description, tool, schema_version, config (json: urls, selectors, steps, load_more, timing), source_url, created_at
              evidence: doc de Recipes (JSON versionado, badge Outdated, se quita la concurrencia al guardar)
              confidence: high en campos, guess en la forma interna de config

Automation    id, workspace_id, name, tool (list | page | email | social | maps | catalog), config (json), schedule_preset | cron, status (active | paused), proxy_type (isp | residential), country, city, unblocker, user_agent_preset, viewport, cleanup (bool), cookies_blob (cifrado), bookmarked
              evidence: grupos del wizard en S16, update_automation(name, cron, pause/resume)
              confidence: high

Integration   id, automation_id, type (google_sheets | webhook), mode (create | replace | append), sheet_id?, url?, enabled
              evidence: doc de integraciones
              confidence: high (payload del webhook = guess)

GoogleConnection workspace_id, user_id, oauth_tokens (cifrados), email
              evidence: export a Sheets, export_table_to_google_sheets
              confidence: medium

Run           id, automation_id, trigger (manual | schedule | agent), status (queued | running | succeeded | failed | stopped), started_at, finished_at, pages_total, pages_done, rows, credits_used, error
              evidence: get_run (progreso, filas, detalle de fallo), stop_run, list_runs(since)
              confidence: high en la forma, guess en los nombres exactos de estado

RunEvent      run_id, url, status (ok | failed | retried), reason, at
              evidence: el timeline muestra qué falló y por qué
              confidence: medium

CloudTable    id, workspace_id, automation_id, run_id?, name, row_count — con Column / Row como en local
              evidence: list_tables agrupado por automatización, query_table
              confidence: high

SitemapDiscovery id, workspace_id, domain, groups (json), url_count, credits_charged, created_at
              evidence: discover_sitemap + select_sitemap_urls
              confidence: medium

AccessToken   id, workspace_id, name, access_level (read | full), hash, last_used_at
              evidence: página de integraciones, cliente sin OAuth
              confidence: high

OAuthGrant    id, user_id, workspace_id, client_name, access_level (read | full), scopes, created_at, revoked_at
              evidence: S27, doc de seguridad de AI
              confidence: high

Relationships: User n-n Workspace (via Membership); Workspace 1-1 Subscription; Workspace 1-n CreditLedger, Automation, CloudTable, AccessToken, OAuthGrant, SitemapDiscovery; Automation 1-n Run, Integration; Run 1-n RunEvent; Run 0..1-1 CloudTable; LocalTable 1-n Column, Row, CellEdit (solo en el navegador); Recipe → al correr, LocalTable.

API casi gratis: las ~30 MCP tools de la fuente 21 (get_workspace_info, list/get/query/export_table, list/get/run/update/delete_automation, list/get/stop_run, update_column, delete_columns, merge_columns, delete_rows, deduplicate_rows, analyze_website, scrape_pages, extract_contacts, extract_map_places, discover_sitemap, select_sitemap_urls, list/extract catalog / shopify, search_docs, get_docs_page, list_docs) son la lista de endpoints. replica-architect debería diseñar un API REST interno con estas mismas operaciones y poner el MCP encima.

## Feature matrix
See features.csv. 100 filas. Must: 45, should: 29, could: 18, skip: 8.

## Out of scope (cannot or should not be cloned)
- Resolver captchas y saltarse protecciones anti-bot ("Page Unblocker"). No lo construyas: es saltarse controles de acceso de otros sitios, un riesgo legal para ti y para tus clientes. Mejor respeta robots.txt y los rate limits, y véndelo como "scraping responsable".
- Red de proxies residenciales / ISP. No se construye: se contrata a un proveedor (Bright Data, Oxylabs, etc.). La fila de la matriz lo marca así.
- Su base de usuarios, reseñas, el badge "Featured" de Chrome Web Store y la comunidad (Reddit, Featurebase).
- Su marca, nombre, el panda, textos de los docs, capturas y el video demo. Solo son referencia.
- Licencias de por vida ya vendidas.
- LinkedIn como objetivo: el original también lo bloquea. Mantenlo bloqueado (sus términos prohíben el scraping).
- Datos que solo ve el comerciante (metafields, costos, borradores de Shopify): el original tampoco los obtiene.

## Size
Screens 27, flows 12, entities 18.
Hard parts:
1. Detección inteligente de listas + element picker con varios selectores de respaldo (el corazón del producto, todo heurística).
2. Arquitectura de extensión MV3: side panel, content scripts, pestañas en segundo plano para correr en paralelo, IndexedDB con 1000 tablas, Data Table en su propia pestaña con live mode.
3. Flota de navegadores en la nube: cola, workers con Chrome headless, proxies por país, scheduler, reintentos, timeline por URL.
4. Medición de créditos con estimado previo y cobro exacto, y manejar qué pasa si se acaban a mitad de una corrida.
5. Servidor MCP con OAuth 2.1, workspaces, niveles de acceso, confirmaciones con estimado.
6. Integraciones: OAuth de Google Sheets (modos create / replace / append) y webhooks con reintentos.
7. Extractores de catálogo (Shopify / Woo / Magento / SFCC) y la exportación Shopify CSV de 35 columnas.
Size: XL → hay que dividirlo. Recomendación por fases:
- Fase 1 (L): extensión local — F01–F07, S01–S19. Ya se puede vender sola (el original vende PRO a $60/año).
- Fase 2 (L): cloud — S20–S26, F08, F11, F12, créditos y Stripe.
- Fase 3 (M): MCP — S27, F09, F10, encima del API de la fase 2.
No esperes un clon perfecto: la calidad de la detección de listas en sitios reales es lo que separa al bueno del malo, y eso solo sale probando muchos sitios.
