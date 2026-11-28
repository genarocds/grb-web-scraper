# Architecture: {{tu app}} (reconstrucción de las funciones principales de Ultimate Web Scraper)

Basado en `replica/recon.md` (S01–S27, F01–F12) y `replica/features.csv`. El SQL está en `replica/schema.sql` (primera migración). Se probó en Postgres 16: carga sin errores, `apply_credits` es idempotente y no deja el saldo en negativo, y no puede haber dos corridas activas de la misma automatización.

Este producto no es solo un web app. El loop principal pasa dentro del navegador del usuario, así que hay **tres piezas que se despliegan por separado** y comparten **una sola base de datos**:
1. **Extensión de Chrome (MV3):** side panel, extractores y Data Table. Trabaja local, sin servidor.
2. **Web app + API + servidor MCP:** Next.js en Vercel.
3. **Worker de navegadores cloud:** Playwright en Fly.io. Es la única excepción a "nada de microservicios", porque Chromium headless no corre bien en funciones serverless.

El **motor de extracción** (detección de listas, paginación, extractores de email, social y metadata) es un paquete TypeScript compartido. La extensión lo inyecta como content script y el worker lo inyecta con `page.addScriptTag`. Así lo que el usuario prueba local corre igual en la nube, que es la promesa del original ("pruébalo local, córrelo en cloud").

## Stack
| layer | choice | why |
| --- | --- | --- |
| repo | Monorepo en GitHub, pnpm + Turborepo: `apps/extension`, `apps/web`, `apps/worker`, `packages/engine`, `packages/shared` (tipos, esquemas zod de recipes) | Ya usas GitHub; el motor y los tipos se comparten sin publicar paquetes |
| extensión | WXT + React + TypeScript, Manifest V3, `chrome.sidePanel` | WXT resuelve el build de MV3, recarga en caliente y empaquetado para la Chrome Web Store |
| datos locales | Dexie (IndexedDB) | Miles de tablas y filas en el navegador; el original guarda todo local |
| Data Table | TanStack Table + TanStack Virtual | Grid virtualizada para tablas grandes, con columnas que se reordenan y redimensionan |
| export | exceljs (xlsx con encabezado estilizado y congelado), Papa Parse (CSV con BOM e import) | exceljs sí maneja estilos y freeze panes; SheetJS community no |
| web | Next.js (App Router) + TypeScript en Vercel | Dashboard (S20–S27), API `/api/v1` y endpoint MCP en el mismo deploy |
| styling | Tailwind con los tokens que salgan de replica-design | Lo mismo en la extensión y en el web |
| database | Postgres en Supabase | Ya lo usas en tus apps de trabajo; trae RLS, Auth, Storage, Realtime y colas en un solo lugar |
| ORM | Drizzle | SQL tipado y cercano a `schema.sql`; las migraciones quedan versionadas |
| auth | Supabase Auth (enlace mágico + Google). La extensión inicia sesión con `chrome.identity.launchWebAuthFlow` | Un solo sistema de usuarios para extensión, web y MCP |
| OAuth para MCP | Servidor OAuth 2.1 propio y mínimo (PKCE + registro dinámico de clientes), tablas `oauth_*` | Claude y ChatGPT conectan iniciando sesión, como en el original. Antes de construirlo, revisa si el servidor OAuth de Supabase Auth ya cubre este caso; si lo cubre, borras tres tablas |
| MCP | `@modelcontextprotocol/sdk` con transporte Streamable HTTP en una ruta de Next.js | Mismo servicio y mismas reglas que el API REST |
| payments | Stripe Checkout + Billing (precios anuales) + Customer Portal + pagos únicos para top-ups | El modelo del original: solo anual, top-ups cuando quieras |
| email | Resend | Invitaciones, aviso de corrida fallida, aviso de créditos bajos |
| jobs / colas | Supabase Queues (pgmq) + pg_cron | Sin otro proveedor: el scheduler y la cola viven en la misma base de datos |
| worker | Playwright + Chromium en Fly.io Machines (Docker), escala por longitud de la cola | Sesiones largas de navegador; se apaga cuando no hay trabajo. Alternativa sin servidores propios: Browserbase |
| proxies | API de un proveedor (Bright Data, Oxylabs o IPRoyal) con tus llaves | Se contrata; no se construye la red (es fila skip en features.csv) |
| files | Supabase Storage | Exports grandes, listas de URLs de sitemap, imágenes. URLs firmadas |
| Google Sheets | Google Sheets API oficial, OAuth del usuario con scope `drive.file` | El scope mínimo: solo toca las hojas que crea la app |
| hosting | Vercel (web), Fly.io (worker), Chrome Web Store (extensión), Supabase (datos) | Todo con plan gratis o barato con cero usuarios |
| rate limit del API | Opcional: Upstash Redis (Marketplace de Vercel). Al principio basta un contador en Postgres | Protege el MCP de agentes en bucle |

### Esquema local (extensión, Dexie)
```
tables      id, name, favicon, tool, sourceUrl, createdAt, rowCount, recipeId?, cloudTableId?
columns     [tableId+key], name, type(10), position, width, hidden, isDebug
rows        [tableId+idx], data, sourceUrl, dedupeHash      (índice único tableId+dedupeHash)
cellEdits   ++id, tableId, rowIdx, key, old, new, at
recipes     id, name, description, tool, schemaVersion, config, sourceUrl, createdAt
history     id, tool, config, sourceUrl, ranAt, bookmarked  (lo que S15 ofrece para mandar a la nube)
settings    key → value (retención 100/500/1000, perfiles de velocidad, sesión, entitlement PRO)
```
La retención borra las tablas más viejas cuando pasan del límite. Las recipes se validan con zod (`packages/shared`). Si una recipe trae un `schemaVersion` mayor que el soportado, recibe el badge "Outdated".

## Schema
Tables: 24 (23 en `public` + `private.secrets`). Access rules: **RLS en todas las tablas** con `is_member(workspace_id)` / `is_admin(workspace_id)`. Los créditos, las corridas, los tokens y OAuth solo se escriben desde el servidor con `service_role`. Además, cada función de servicio toma el `workspace_id` del contexto de autenticación (sesión, grant OAuth o token), nunca del input. Ese chequeo extra cubre al MCP, que usa `service_role`.

| grupo | tablas |
| --- | --- |
| usuarios | profiles, workspaces, memberships, invitations |
| billing | subscriptions, licenses, credit_ledger, stripe_events |
| cloud | automations, integrations, google_connections, runs, run_events, webhook_deliveries, sitemap_discoveries |
| datos | cloud_tables, cloud_columns, cloud_rows |
| IA | access_tokens, oauth_clients, oauth_codes, oauth_grants, pending_confirmations |
| privado | private.secrets (cookies clonadas, refresh tokens de Google, secretos HMAC; cifrados en la app con AES-GCM y llave versionada) |

Restricciones duras que salieron del recon:
- **Créditos:** `workspaces.credit_balance >= 0` + `apply_credits()`, que hace el UPDATE con lock de la fila y escribe el ledger con `idempotency_key` único. Gastar más de lo que hay falla en la base de datos, no en la UI.
- **Una corrida activa por automatización:** índice único parcial `runs_one_active`.
- **Un slot de horario = una corrida:** `runs_one_per_slot (automation_id, scheduled_for)`. Si el scheduler corre dos veces, no duplica.
- **"Las filas duplicadas se omiten":** `unique (table_id, dedupe_hash)` en `cloud_rows`, con insert `on conflict do nothing`.
- **Una entrega de webhook por corrida:** `unique (integration_id, run_id)`.
- **Una invitación pendiente por email:** índice único parcial.
- **Borrar una automatización no borra sus datos** (igual que el original): `runs.automation_id` y `cloud_tables.automation_id` usan `on delete set null`.
- **Plan y créditos no se editan desde el cliente:** el usuario autenticado solo tiene `UPDATE (name)` sobre `workspaces`.

## API
Todas bajo `/api/v1`, con JSON y `Authorization: Bearer <Supabase JWT | token uws_…>`. "Miembro" y "admin" se refieren al workspace. Las rutas que gastan créditos o borran datos responden primero con un **estimado y un `confirmation_id`**, y solo ejecutan cuando se confirma. Es el mismo patrón que el MCP del original.

**Cuenta, licencia, workspaces (F12)**
| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| GET /me | perfil, workspaces, plan, créditos | usuario | — | {user, workspaces[]} | todos |
| POST /extension/entitlement | da a la extensión un JWT firmado de 24 h con el plan | usuario | {workspace_id} | {token, plan, expires_at} | desbloqueo PRO (S14) |
| POST /licenses/activate | activa una licencia de por vida o un código promo | usuario | {key} | {plan} | S14 |
| POST /workspaces | crear workspace | usuario | {name} | workspace | F12 |
| PATCH /workspaces/:id | renombrar | admin | {name} | workspace | S26 |
| POST /workspaces/:id/invitations | invitar (manda email) | admin | {email, role} | invitation | F12 |
| POST /invitations/accept | aceptar (valida asientos libres) | usuario | {token} | membership | F12 |
| PATCH /workspaces/:id/members/:userId | rol o asiento PRO | admin | {role?, has_pro_seat?} | membership | F12 |
| DELETE /workspaces/:id/members/:userId | quitar miembro | admin | — | 204 | F12 |

**Billing (F11)**
| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| POST /billing/checkout | Stripe Checkout para un plan anual | admin | {workspace_id, plan} | {url} | F11 |
| POST /billing/topup | Checkout de un paquete de créditos | admin | {workspace_id, pack} | {url} | F11 |
| POST /billing/portal | Customer Portal (cambiar plan, cancelar, facturas) | admin | {workspace_id} | {url} | F11 |
| GET /workspaces/:id/credits | saldo + ledger paginado | miembro | ?cursor | {balance, entries[]} | S25 |

**Automatizaciones y corridas (F08)**
| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| POST /automations | crear desde una entrada local del historial; con `run_now` encola la 1.ª corrida (Run Now / Run & Schedule) | miembro | {tool, config, schedule, schedule_time?, schedule_tz, location, ua, cleanup, cookies?, integrations[]} | {automation, run} | F08 (S16) |
| GET /automations | lista | miembro | ?cursor | automation[] | S21 |
| GET /automations/:id | detalle + corridas recientes + última tabla | miembro | — | automation | S22 |
| PATCH /automations/:id | renombrar, horario o cron, pausar o reanudar, ajustes | miembro | parcial | automation | S22, MCP update_automation |
| DELETE /automations/:id | borrar (las tablas quedan) | miembro | {confirmation_id} | 204 | S22 |
| POST /automations/:id/estimate | estima páginas y créditos | miembro | — | {pages, credits, confirmation_id} | F08, F10 |
| POST /automations/:id/runs | correr ahora (reserva créditos) | miembro | {confirmation_id} | run | S22, MCP run_automation |
| GET /automations/:id/runs | historial | miembro | ?since&cursor | run[] | S22 |
| GET /runs/:id | progreso, filas, error | miembro | — | run | S22 |
| GET /runs/:id/events | timeline por URL | miembro | ?cursor | run_event[] | S22 |
| POST /runs/:id/stop | pide detener (`stop_requested`) | miembro | — | run | S22 |

Para el progreso en vivo, el dashboard se suscribe con Supabase Realtime a `runs` y `run_events` filtrado por workspace. No hace polling.

**Tablas cloud (S23, Cloud Data Source en S05)**
| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| GET /tables | lista agrupada por automatización | miembro | ?q&cursor | table[] | S23, MCP list_tables |
| POST /tables | subir tabla (CSV o sync desde la extensión) | miembro | multipart o {columns, rows} | table | S05 |
| GET /tables/:id | columnas + conteo + muestra | miembro | — | table | MCP get_table |
| GET /tables/:id/rows | filas paginadas con búsqueda y orden | miembro | ?cursor&q&sort | rows[] | S23 |
| POST /tables/:id/query | filtros, agregados, group by, orden sobre jsonb (operadores en lista blanca, SQL parametrizado) | miembro | {filters, aggregates, group_by, sort, limit} | {rows, totals} | MCP query_table |
| PATCH /tables/:id/rows/:rowId | editar celda | miembro | {key, value} | row | S23 |
| PATCH /tables/:id/columns/:key | renombrar o cambiar tipo | miembro | {name?, type?} | column | S23, MCP |
| POST /tables/:id/columns/merge | unir 2–5 columnas | miembro | {keys[], separator, name} | column | S23, MCP |
| POST /tables/:id/columns/delete | borrar columnas | miembro | {keys[]} | 204 | MCP |
| POST /tables/:id/rows/delete | borrar filas por filtro (primero cuenta) | miembro | {filter, confirmation_id?} | {match_count, confirmation_id} o {deleted} | MCP delete_rows |
| POST /tables/:id/dedupe | quitar duplicados, deja el primero | miembro | {keys?, confirmation_id?} | igual que arriba | MCP |
| POST /tables/:id/exports | genera CSV, XLSX, JSON o Shopify CSV en Storage | miembro | {format, q?} | {url (firmada, 24 h)} | S23, MCP export_table |
| POST /tables/:id/sheets | manda la tabla a una hoja nueva | miembro | {google_connection_id} | {spreadsheet_url} | S23, MCP |
| DELETE /tables/:id | borrar tabla | miembro | — | 204 | S23 |

**Integraciones y acceso de IA (S24)**
| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| GET /integrations/google/start | inicia OAuth de Google | miembro | ?workspace_id | 302 | F08 |
| GET /integrations/google/callback | guarda el refresh token cifrado | Google | code, state | 302 a S24 | F08 |
| DELETE /integrations/google/:id | revocar | miembro | — | 204 | S24 |
| POST /integrations/webhook/test | manda un payload de ejemplo | miembro | {url} | {status, ms} | S16 |
| POST /access-tokens | crear token (se muestra una sola vez) | admin | {name, access_level} | {token, config_snippet} | F09 |
| DELETE /access-tokens/:id | revocar | admin | — | 204 | S24 |
| GET /oauth-grants | apps de IA conectadas | usuario | — | grant[] | S24 |
| DELETE /oauth-grants/:id | desconectar una app | usuario | — | 204 | S24 |

**Extracciones iniciadas por IA, sitemaps y catálogos (F10)**
| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| POST /sites/analyze | plataforma, sitemap, estrategia sugerida (gratis) | miembro | {url} | analysis | MCP analyze_website |
| POST /sitemaps/discover | mapear un sitio (25 créditos fijos; si no encuentra URLs, no cobra) | miembro | {domain, confirmation_id?} | estimado o discovery | MCP discover_sitemap |
| POST /sitemaps/:id/select | filtrar grupos y crear una tabla de URLs | miembro | {groups[], q?, exclude[]} | table | MCP select_sitemap_urls |
| POST /extractions/pages | scrape de páginas similares (≤500 pegadas o ≤4000 de una columna) | miembro | {urls[] o {table_id, key, filter?}, steps?, confirmation_id?} | estimado o run | MCP scrape_pages |
| POST /extractions/contacts | emails y redes (≤500 o ≤10000) | miembro | igual + {deep_scan} | estimado o run | MCP extract_contacts |
| POST /extractions/places | Google Maps a filas (revisar términos de Google antes de lanzar) | miembro | igual | estimado o run | MCP extract_map_places |
| POST /catalog/collections | lista colecciones de Shopify, Woo, Magento o SFCC | miembro | {store_url, q?} | collection[] | MCP |
| POST /extractions/catalog | catálogo completo o colecciones; con `preview:true` da una muestra gratis | miembro | {store_url, scope, in_stock_only?, preview?, confirmation_id?} | estimado, muestra o run | F05 cloud, MCP extract_catalog |
| POST /confirmations/:id | consume la confirmación (un solo uso, expira en 15 min) y ejecuta | quien la pidió | — | resultado de la acción | F10 |

**MCP y OAuth (F09)**
| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| POST, GET /mcp | endpoint MCP Streamable HTTP; cada tool llama al mismo servicio que la ruta REST de arriba | grant OAuth o token | JSON-RPC | JSON-RPC | F09, F10 |
| GET /.well-known/oauth-protected-resource | metadata del recurso MCP | público | — | json | F09 |
| GET /.well-known/oauth-authorization-server | metadata del servidor OAuth | público | — | json | F09 |
| POST /oauth/register | registro dinámico de clientes | público (con rate limit) | {client_name, redirect_uris} | {client_id} | F09 |
| GET /oauth/authorize | pantalla S27: sign in, elegir workspace y nivel de acceso | usuario | client_id, redirect_uri, code_challenge, state | 302 con code | F09 |
| POST /oauth/token | code + PKCE → access token de 1 h + refresh; o refresh → tokens nuevos (rota el refresh) | cliente | grant_type… | {access_token, refresh_token} | F09 |
| POST /oauth/revoke | revocar | cliente | {token} | 200 | S24 |

Las tools de lectura (get_workspace_info, list/get/query/export_table, list/get_automation, list/get_run, docs) funcionan con acceso `read`. Las de limpieza, operación y extracción exigen `full`. Las tools de docs leen tus propios docs en markdown, indexados con full-text search de Postgres.

**Webhooks in**
- `POST /api/webhooks/stripe`: verifica la firma y guarda el evento en `stripe_events` (si ya existe, responde 200 y no hace nada). Eventos:
  - `checkout.session.completed`: activa el plan o acredita el top-up.
  - `invoice.paid`: renovación anual. Vence lo que quedaba (`expire`) y da el cupo nuevo (`annual_grant`), ambos con `idempotency_key = evt_id`.
  - `customer.subscription.updated` y `customer.subscription.deleted`: estado, downgrade pendiente y cancelación.

**Webhooks out**
- `run.completed`, uno por integración tipo webhook.
  - Headers: `X-Signature: sha256=HMAC(secret, body)`, `X-Delivery-Id`, `X-Event`.
  - Body: `{event, delivery_id, run:{id,status,rows_written,pages_done,pages_failed,credits_charged,started_at,finished_at}, automation:{id,name}, table:{id,row_count}, rows:[…≤1000] | rows_url (firmada, 24 h)}`.
  - Reintentos: 1 min, 5 min, 30 min, 2 h, 12 h; después queda `dead` y se avisa por email.

**Jobs**
| job | schedule | what it does |
| --- | --- | --- |
| scheduler | pg_cron cada minuto | toma automatizaciones vencidas con `for update skip locked`, inserta el run con `scheduled_for` (el índice único evita duplicados), lo encola en pgmq `runs` y calcula el siguiente `next_run_at` |
| worker | continuo (Fly) | lee de pgmq con visibility timeout. Reserva créditos por lotes de 50 páginas, abre Chromium con proxy, user agent y cookies, inyecta `packages/engine`, escribe filas y eventos, manda heartbeat cada 15 s y revisa `stop_requested`. Al final cobra lo real y libera lo reservado; luego encola las entregas |
| reaper | pg_cron cada 2 min | corridas `running` sin heartbeat por más de 2 min: las re-encola una vez y si no, `failed`. Libera los créditos reservados |
| deliveries | pg_cron cada minuto + cola `deliveries` | webhooks y Google Sheets (create, replace o append) con backoff |
| low-credits | al cobrar | si el saldo baja del 10 %, manda email una sola vez por periodo |
| cleanup | diario, 03:17 UTC | borra oauth_codes y confirmaciones vencidas, run_events de más de 90 días, exports de más de 7 días en Storage e invitaciones vencidas |

## The parts that bite
- **Time zones:** el original corre todo a medianoche UTC y no deja elegir la hora. Aquí se guarda `schedule_time` + `schedule_tz` (IANA) y `next_run_at` se calcula en UTC con una librería que entienda DST (Temporal o Luxon). Puerto Rico no cambia de hora, pero tus clientes en EE. UU. sí. Una hora como las 2:30 a.m. que no existe ese día se corre a la siguiente hora válida, y una hora repetida corre una sola vez (lo garantiza el índice por slot).
- **Idempotencia:**
  - Stripe se registra en `stripe_events` y en `idempotency_key` del ledger.
  - Las confirmaciones son de un solo uso: `update … set consumed_at = now() where consumed_at is null returning`.
  - Las entregas de webhooks son únicas por run, y el receptor deduplica con `X-Delivery-Id`.
  - Las filas se deduplican por hash.
- **Races:** dos clics en "Run Now" no crean dos corridas (índice `runs_one_active`). Dos scheduler en paralelo tampoco (skip locked + slot único). Dos corridas gastando a la vez no dejan el saldo en negativo (lock de fila en `apply_credits`). Si dos pestañas editan la misma celda local, gana la última escritura y queda en el historial `cellEdits`.
- **Se acaban los créditos a mitad de corrida:** el recon no documenta este caso. Aquí el worker reserva por lotes; si no alcanza para el siguiente lote, termina en `out_of_credits` con las filas parciales guardadas, manda las integraciones con lo que hay y avisa por email. No se pausa la automatización.
- **Service worker de MV3:** Chrome lo mata si está inactivo (unos 30 s). Las extracciones largas viven en el content script o en un offscreen document, con un port abierto como keepalive. El progreso se guarda en Dexie cada lote para retomar si el SW reinicia.
- **Reglas de la Chrome Web Store:** MV3 prohíbe ejecutar código remoto, así que el motor va empaquetado y las recipes son datos (JSON validado), nunca código. Hay que justificar cada permiso (`sidePanel`, `tabs`, `scripting`, `downloads`, `storage`, `identity`, host `<all_urls>`); la revisión tarda días. Escribe una política de privacidad clara: los datos locales no salen del navegador.
- **Rate limits y buen comportamiento:**
  - Por dominio: concurrencia limitada, delay configurable, respetar `Retry-After` en 429 y leer robots.txt. Ese "scraping responsable" puede ser parte de tu posicionamiento.
  - LinkedIn está bloqueado en todas las herramientas y no hay resolución de captchas.
  - Del lado del API: límite por token y por grant (agentes en bucle).
- **SSRF:** los webhooks y los navegadores cloud no pueden apuntar a IPs privadas o de metadata (10/8, 172.16/12, 192.168/16, 169.254/16, ::1). Se valida en el API (al resolver el DNS) y con firewall de egress en Fly.
- **Tamaño de archivos:** Vercel limita el body de las respuestas (unos 4.5 MB), así que los exports se generan en el worker o en streaming hacia Storage y se entrega una URL firmada. Los CSV grandes se parsean en un Web Worker dentro de la extensión. Las imágenes se descargan una por una (como el original, sin ZIP) con `chrome.downloads`.
- **Tablas grandes:** `cloud_rows` usa jsonb con índice GIN. `query_table` arma SQL parametrizado con operadores en lista blanca; el agente nunca manda SQL. Con más de ~1 M de filas por tabla, considera particionar `cloud_rows` por `table_id` (hash).
- **Multi-tenancy:** RLS + workspace tomado del contexto de autenticación. El acceso MCP queda limitado al workspace elegido en S27.
- **Secretos:** las cookies de sesión, los refresh tokens de Google y los secretos HMAC van cifrados en `private.secrets`, que no se expone por PostgREST. Clonar cookies solo se permite para las propias cuentas del usuario, y eso va en tus Terms.
- **Email:** Resend con tu dominio (SPF, DKIM, DMARC), o las invitaciones caen en spam.
- **GDPR / borrar cuenta:** borrar un usuario borra en cascada sus memberships y sus workspaces propios (tablas, corridas, secretos). Stripe conserva el customer por las facturas. Los datos locales se borran al desinstalar la extensión.

## Build order
1. **Vertical slice A, local (el loop principal, sin servidor):** extraer una lista y exportarla (F01). Pantallas S01, S02, S03, S04, S17. Tablas Dexie `tables`, `columns`, `rows`. Sin rutas. Export CSV. Demuestra que funcionan el monorepo, WXT, el motor y el grid.
   **Vertical slice B, cloud (feo, de punta a punta):** sign in, mandar una entrada del historial a la nube, Run Now, el worker extrae y la tabla aparece en el dashboard. Pantallas S20, S15, S16 (solo Run Now), S23. Tablas profiles, workspaces, memberships, automations, runs, run_events, cloud_tables, cloud_columns, cloud_rows. Rutas `GET /me`, `POST /automations`, `GET /runs/:id`, `GET /tables/:id/rows`. Créditos regalados a mano. Demuestra Supabase + Vercel + Fly + pgmq.
2. **Must-haves** (features.csv), por fase:
   - **Fase 1, extensión:** Page Extractor (S05, S06), Email Extractor (S07), Data Table completo (edición, columnas, búsqueda, limpieza, selector), XLSX / JSON / portapapeles, recipes guardar y correr (S13), paginación, Load More, páginas no soportadas. Backend mínimo para cobrar: Stripe Checkout + `/extension/entitlement` + webhook de Stripe. Con esto ya puedes vender PRO.
   - **Fase 2, cloud:** S21, S22, S25; horarios + scheduler + reaper; créditos con `apply_credits` y top-ups; Google Sheets (S24) y webhooks out con `webhook_deliveries`.
   - **Fase 3, MCP:** OAuth (S27), `/mcp` con las tools de lectura, tokens de acceso.
3. **Should-haves:** Social Link (S08), Image Downloader (S09, S18), Shopify (S10), Sitemap Explorer (S11), Automatic Extract y Metadata, merge de columnas (S19), live mode, import CSV, export e import de recipes, Sheets desde el Data Table; proxies por país, workspaces y equipos (S26, invitaciones); MCP de limpieza, operación y extracciones con estimado (F10). **Could-haves:** teléfonos, Google Maps, regex propios, JSON editor de recipes, catálogos Woo / Magento / SFCC, clonar cookies, user agent, docs en el MCP.
4. **Fixes de replica-entrepreneur:** lo que salga de las reseñas (una mejora ya está en el esquema: horario con hora y zona horaria propias).
