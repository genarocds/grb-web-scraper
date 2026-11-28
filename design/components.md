# Componentes

Fuente: la tabla de componentes de `recon.md` más los estados que faltaban (focus, disabled, loading, error, empty). Los tokens vienen de `tokens.json`. La estructura, la densidad y el tema están **medidos** de capturas públicas (ver `measurements.md`). Los colores de marca (accent, cat-*) siguen siendo **placeholder** hasta replica-brand.
Base accesible: **Radix UI** (Dialog, DropdownMenu, Tabs, Checkbox, Switch, Slider, Accordion, Tooltip, Toast, Popover). Íconos: **Lucide**. Fuente: **Inter**, cargada desde un archivo empaquetado en la extensión porque MV3 no permite fuentes remotas sin permiso.
Densidad: el side panel mide ~360–420px, así que el control por defecto es de 32px de alto y el texto base es de 14px.
Código: `app/packages/ui/src/*` · Capturas de referencia: `design/primitives.png` (claro) y `primitives-dark.png` (oscuro).

```
Button
  variants  primary, secondary, ghost, danger
  sizes     sm 28px, md 32px, lg 40px (el CTA principal del side panel usa lg y ocupa todo el ancho)
  states    default, hover (accent-hover / surface-2), active, focus-visible (anillo de 2px en focus, offset 2), disabled (opacidad 50%, sin puntero), loading (spinner a la izquierda, mantiene el label)
  tokens    primary: bg accent, text on-accent · secondary: bg bg, borde border-input, text text · ghost: sin fondo, hover surface-2 · danger: bg danger, text on-accent
            radius sm, font base/600, padding x 12 (md)
  a11y      <button> real; loading → aria-busy="true" y el label sigue siendo legible para lectores de pantalla; icon-only exige aria-label
  used on   en todas (Run, Stop, Export, Save as recipe, Run Now, Run & Schedule…)

IconButton
  variants  ghost, secondary
  sizes     sm 28, md 32 (área de clic mínima de 24×24 aunque el ícono mida 16)
  states    igual que Button, más pressed (aria-pressed) para toggles como bookmark
  tokens    text text-muted → hover text; radius sm
  a11y      aria-label obligatorio + Tooltip con el mismo texto
  used on   S01 (bookmark), S13, S17 (menú de columna), S22

ToolList / ToolCard   (MEDIDO — ver measurements.md)
  variants  una por categoría: cat-list, cat-page, cat-email, cat-image, cat-shopify, cat-social, cat-text; con Badge opcional (Nuevo, PRO, Cloud)
  states    default (borde de 1px en cat al 22%), hover (borde en cat al 60%), selected / aria-pressed (outline focus de 2px, offset 2), focus-visible, disabled (55% de opacidad; el motivo sustituye a la descripción)
  layout    UNA columna. Tile de ícono 36×36 (fondo cat al 12% + borde cat al 28%, ícono 20 en cat) · gap 12 · título en caps (13/16/700, tracking .06em) del color cat · descripción sm text-muted (2 líneas máximo) · barra de acento de 24×2 en cat al 45% · padding 12 · alto mínimo 76 · radius lg
  tokens    bg surface; los colores cat son placeholder (replica-brand)
  a11y      cada tarjeta es un <button>; el color nunca es la única pista (siempre hay título); flechas ↑/↓ dentro de la lista (roving tabindex)
  used on   S01

DetectBanner
  variants  info (Shopify detectado), warning (página no soportada)
  states    visible, descartado (recuerda la decisión por dominio)
  tokens    info: bg accent-soft, text text, ícono accent · warning: bg warning-soft, text text, ícono warning; radius md
  a11y      role="status"; el botón de cerrar tiene aria-label
  used on   S01

ElementPicker (overlay sobre páginas ajenas)
  variants  list (contenedor), button (Next / Load More), field (un campo)
  states    hover (outline picker de 2px + halo blanco de 1px + relleno picker-fill), selected (outline sólido + chip con el conteo), invalid (outline danger + tooltip "No se encontró una lista")
  tokens    picker (#d23c98) pasa 3:1 contra blanco Y contra negro, así se ve en cualquier sitio. z-index picker (máximo). Tooltip propio: bg #14171c, text #fff
  isolation se monta en un Shadow DOM propio para que el CSS del sitio no lo rompa ni el nuestro afecte al sitio
  a11y      Esc cancela; Enter confirma el elemento bajo el cursor; las flechas ↑/↓ suben o bajan al elemento padre o hijo (alternativa sin mouse); aria-live anuncia "Lista con 24 elementos"
  used on   S02, S03, S06

Tooltip del picker / chip de conteo
  tokens    bg text (invertido), text bg, font xs/500, radius xs
  used on   S02

SegmentedControl
  variants  2–5 opciones; con ícono o solo texto
  states    seleccionado (bg bg + shadow card dentro de un track surface-2), hover, focus-visible, disabled por opción
  tokens    track surface-2, radius sm; seleccionado text text, no seleccionado text-muted
  a11y      Radix ToggleGroup type="single" (role radiogroup); flechas para moverse
  used on   S03 (Auto-Scroll / Pagination / Load More), S05, S09

SpeedProfile
  composición  SegmentedControl (Slow / Normal / Fast) + "Personalizar" que abre los NumberField de los tiempos
  states    preset, editado (muestra "Personalizado" y un botón para restablecer)
  used on   S03

Input / TextField
  sizes     md 32px
  states    default (borde border-input), hover, focus (borde accent + anillo), invalid (borde danger + mensaje danger debajo), disabled (bg surface), read-only
  tokens    bg bg, text text, placeholder text-muted, radius sm, font base
  a11y      <label> siempre visible (no solo placeholder); error con aria-describedby + aria-invalid
  used on   S05, S07, S13, S16, S20, S26

NumberField + Slider
  composición  Slider (Radix) + Input numérico con unidad (ms, s) al lado; los dos sincronizados
  states    dentro del rango, fuera del rango (se ajusta al soltar y explica el rango), disabled
  tokens    track surface-2, rango accent, thumb bg con borde accent
  a11y      el thumb tiene aria-valuetext con unidad ("1500 milisegundos")
  used on   S03, S06, S07, S08

Toggle (Switch)
  states    on (accent), off (border-input), focus-visible, disabled
  a11y      Radix Switch; el label es clicable; descripción con aria-describedby
  used on   en todas (Faster Extraction, Deep scan, Data Cleanup…)

Checkbox (tri-estado)
  states    unchecked, checked, indeterminate, focus-visible, disabled
  tokens    borde border-input, checked bg accent + ícono on-accent, radius xs
  a11y      Radix Checkbox con checked="indeterminate" → aria-checked="mixed"
  used on   S08, S11 (TreeView), S17 (filtros)

SourcePicker
  composición  Tabs (manual · CSV · Data Source · Sitemap · Cloud · Recipe) + contenido por pestaña
  states    vacío ("Elige de dónde salen las URLs"), cargado (conteo + lista), error (CSV sin columna de URL), bloqueado (Cloud sin sesión → botón Sign in)
  a11y      Radix Tabs; flechas entre pestañas
  used on   S05, S07, S08, S09

FileDrop (CSV)
  states    idle, drag-over (borde accent discontinuo), parsing (progreso), error, listo
  a11y      también es un <button> que abre el selector de archivos
  used on   S05, S07, S17

ColumnChooser
  composición  Select (Radix) con las columnas detectadas, las que tienen URLs primero, con 2 valores de muestra
  used on   S05, S07, S08

UrlList
  states    vacío, lista virtualizada con quitar por fila y vista previa, recortada ("y 4.210 más")
  a11y      lista con role="list"; quitar = IconButton con aria-label "Quitar <url>"
  used on   S05, S07

StepList
  variants  picker, auto, metadata, phone, maps
  states    añadido, arrastrando (reordenar), quitado (Toast con deshacer), configurado / incompleto (Badge warning)
  a11y      reordenar también con botones ↑/↓ (no solo arrastrar)
  used on   S06

ProgressOverlay   (MEDIDO)
  layout    ocupa todo el panel: título "Extrayendo…", anillo circular con el conteo grande en el centro, una línea de estado, tiempo transcurrido + velocidad (dos métricas lado a lado), y abajo dos botones de ancho completo: Ver datos (primary) y Detener (danger)
  variants  por herramienta: anillo o barra determinada (URLs) o indeterminada (scroll)
  states    corriendo (conteos de filas, páginas, fallos), parcial (detenido), completado (CTA Open Data + Save as recipe + Run in Cloud), falló (motivo + reintentar)
  tokens    bg bg, shadow pop, radius lg; barra accent sobre surface-2; fallos en danger
  a11y      role="status" + aria-live="polite" con un resumen cada 5 s como máximo (no por fila); Stop siempre alcanzable con Tab
  used on   S04, S07–S11

ProgressBar
  states    determinate (aria-valuenow), indeterminate, success, danger
  used on   S04, S09, S22, S25 (consumo de créditos)

TreeView (tri-estado)
  states    colapsado, expandido, seleccionado (todo / parcial / nada), match de búsqueda (resaltado), tope (Badge "capped")
  a11y      role="tree" / "treeitem", aria-expanded, aria-checked mixed; flechas ←/→ colapsan o expanden; Espacio marca
  used on   S11

ImageGrid + Lightbox
  states    cargando (skeleton), error (ícono roto + URL), seleccionado (borde accent + check), grupo "Unknown"
  a11y      cada imagen tiene alt (el alt original o "Imagen sin texto alternativo, 800×600"); el lightbox es un Dialog; flechas navegan
  used on   S09, S17, S23

FilterBar
  composición  búsqueda + chips de filtro (Popover) + contador de resultados
  states    sin filtros, con filtros (chip con ×), sin resultados (EmptyState)
  used on   S09, S17

DataGrid (virtualizada)   (MEDIDO: tema claro, encabezados en mayúsculas pequeñas con ícono de tipo, filas altas con miniaturas)
  variants  local (Dexie), cloud (paginada por el API)
  rows      32px (compacta 28; con imágenes 48 y miniatura de 40), encabezado 36px sticky con el nombre en 2xs uppercase + ícono de tipo, primera columna (#) sticky
  toolbar   selector de tabla · conteo de filas · Descargar imágenes · Mostrar imágenes (toggle) · Día/Noche · Export (primary)
  states    vacío (EmptyState + "Probar una tabla de ejemplo"), live (banner de filas nuevas + pausa), filtrado, ordenado (ícono en el encabezado), editando celda (Input dentro de la celda), celda inválida para su tipo (borde danger), seleccionada (bg accent-soft)
  tokens    bg bg, encabezado surface, hover surface-2, borde border, texto base; números con tabular-nums
  a11y      role="grid": flechas entre celdas, Enter edita, Esc cancela, F2 también edita; aria-rowcount y aria-colcount reales aunque esté virtualizada; aria-sort en el encabezado
  used on   S17, S23

ColumnHeaderMenu
  items     renombrar, tipo (10), ordenar asc/desc, ocultar, merge…, borrar (danger, pide confirmación)
  a11y      Radix DropdownMenu, abre con Enter o flecha abajo sobre el encabezado
  used on   S17, S23

TableSelector
  composición  Popover + búsqueda + lista (favicon, nombre, filas, Badge de herramienta, fecha relativa)
  states    buscando, vacío, la tabla actual marcada
  used on   S17

ExportMenu
  items     CSV, Excel, JSON, Google Sheets, Shopify CSV (solo en tablas Shopify), Copiar
  states    exportando (spinner en el item), listo (Toast "Descargado — 1.240 filas"), error
  note      si hay búsqueda o filtro activo, el menú lo dice: "Exportar 84 de 1.240 filas"
  used on   S17, S23

Modal (Dialog)
  variants  form (merge de columnas, descarga de imágenes), confirm (borrar), confirm-danger
  sizes     sm 400, md 560, lg 720 (en el side panel ocupa todo el ancho menos 16px)
  states    abierto, enviando (botón loading, cerrar deshabilitado), error en línea
  tokens    overlay overlay, panel bg, shadow pop, radius lg
  a11y      Radix Dialog: atrapa el foco, Esc cierra, devuelve el foco al disparador, título con aria-labelledby
  used on   S13, S18, S19, S22

ConfirmWithEstimate (variante de Modal)
  contenido  "Esto usará ~1.240 créditos (te quedan 8.760)". Botón primario con el número
  used on   S16, S22 (Run Now), y el mismo texto lo devuelve el MCP en F10

JsonEditor
  states    válido (check success), inválido (línea marcada + mensaje danger), guardando
  font      mono, sm
  used on   S13

Badge
  variants  neutral (surface-2/text-muted), accent (accent-soft/accent), success, warning, danger (cada uno sobre su -soft), pro
  size      20px de alto, font 2xs/600, radius pill
  a11y      si el badge es el único que comunica el estado, agrega texto para lectores de pantalla ("Estado: pausada")
  used on   S01, S13, S17, S21, S22

StatusDot + label (estado de corrida)
  map       queued: neutral · running: accent con pulso · succeeded: success · partial / out_of_credits: warning · failed: danger · stopped: neutral
  a11y      siempre con texto; nunca solo el color
  used on   S21, S22

Tabs
  used on   S05 (SourcePicker), S09 (modos), S24

Wizard / Stepper
  states    paso actual, completado (check), pendiente
  a11y      <ol> con aria-current="step"
  used on   S15, S16

Accordion (grupos de config)
  states    colapsado (muestra un resumen: "ISP · aleatorio"), expandido, con error (Badge danger en el encabezado)
  a11y      Radix Accordion type="multiple"
  used on   S16

SchedulePicker
  composición  Select con los 11 presets + (mejora) hora y zona horaria cuando el preset es diario o más largo
  states    off, preset, personalizado (cron, solo lectura en la UI si lo puso el MCP)
  note      muestra la próxima corrida en la hora local del usuario
  used on   S16, S22

RunTimeline
  states    cargando, en vivo (filas nuevas arriba), filtrado por estado, vacío
  item      ícono de estado + URL truncada al centro + motivo + intento
  used on   S22

EmptyState
  composición  ícono (Lucide, 24) + título md + texto sm muted + 1 acción
  used on   S13, S17, S21, S23, S24

Toast
  variants  info, success, danger; con acción (Deshacer, Abrir)
  a11y      Radix Toast: aria-live polite (danger usa assertive); no se cierra mientras tenga el foco o el mouse encima
  used on   en todas

Tooltip
  a11y      Radix Tooltip; aparece con el foco además del hover; nunca guarda información que no esté en otro lugar
  used on   en todas

CreditMeter / PlanCard
  states    normal, bajo (<10%: warning), vacío (danger + CTA Top up), plan free (CTA Upgrade)
  a11y      el meter es role="meter" con aria-valuetext "8.760 de 10.000 créditos"
  used on   S14, S25

WorkspaceSwitcher
  composición  DropdownMenu con los workspaces + "Crear workspace"
  used on   S14, S21–S26

Side panel shell
  layout    header de 44px (logo, workspace, Settings), contenido con scroll, footer opcional con el CTA principal sticky
  nav       Home · DATA · CLOUD · Settings
  used on   S01–S16

Dashboard shell
  layout    sidebar de 240px (colapsa a un drawer por debajo de md), header de 52px, contenido con máximo de 1200px
  nav       Automatizaciones · Tablas · Integraciones · Billing · Equipo
  a11y      landmarks (nav, main), skip link "Saltar al contenido"
  used on   S21–S26
```
