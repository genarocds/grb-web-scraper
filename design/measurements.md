# Medidas del original (solo referencia)

Fuentes: 3 capturas públicas en `replica/screens/` (listing de Chrome Web Store y marketing) y la transcripción del video "How to extract LISTS from any website with PandaExtract" (youtube.com/watch?v=z4mK-PTSUPE, 3:56, junio 2025). Las capturas son referencia: **no van en el clon**.
Escala: la captura de 1280×800 está ampliada ~1.33× (el tile del ícono mide 48px en pantalla, que es 36px real, y el radio de la tarjeta mide 16px, que es 12px real). Las medidas de abajo ya están convertidas a px reales y redondeadas a la escala de 4.

## Lo que se adoptó (sistema, no marca)
| qué | medido | token |
| --- | --- | --- |
| Tema del side panel | solo oscuro: fondo casi negro, tarjetas apenas elevadas | side panel `data-theme="dark"` por defecto |
| Fondo / tarjeta / tarjeta elevada | negro / casi negro azulado / un paso más claro (header) | `bg`, `surface`, `surface-2` (oscuro, valores propios) |
| Texto secundario | gris muy claro (~gray-300), alto contraste | `text-muted` oscuro = `#c3c8d0` |
| Lista de herramientas | **una columna** de tarjetas, no un grid | ToolCard |
| Tarjeta de herramienta | padding ~12–14, gap 12, radio 12, alto ~76–78, borde de 1px teñido del color de la categoría | `tool-card-pad` 12, `tool-card-gap` 12, `radius.lg`, `tool-card-min-h` 76 |
| Tile del ícono | 36×36, fondo teñido (~12%) + borde teñido (~28%) del color de la categoría, ícono a color | `tool-tile` 36 + `color-mix` en ToolCard |
| Título de la herramienta | MAYÚSCULAS, bold, tracking amplio, del color de la categoría, un poco más grande que la descripción | `type.caps` 13/16/700, tracking .06em |
| Detalle | barra corta (~24×2px) del color de la categoría debajo de la descripción | ToolCard |
| Código de color por herramienta | 7 categorías, una por herramienta | roles `cat-list` … `cat-text` |
| Tarjeta seleccionada | outline azul de ~2px con separación | `aria-pressed` → outline `focus` |
| Data Table | tema claro, encabezados en MAYÚSCULAS pequeñas con ícono de tipo, filas altas con miniaturas, precios en verde, barra superior negra | `grid-row-media` 48, encabezado `2xs` uppercase |
| Data Table: tema | toggle día/noche (lo menciona el video) | `[data-theme]` anidado |
| Progreso | overlay a pantalla completa en el panel: anillo circular con el conteo, tiempo transcurrido, velocidad, CTA "ver datos" de ancho completo y "detener" en rojo debajo | ProgressOverlay (componente) |
| Picker en la página | relleno azul claro translúcido + borde punteado alrededor de cada campo elegido | `picker` / `picker-fill` (nuestro valor: rosa, distinto) |

## Lo que NO se adoptó (marca del original)
- **Color de acento:** amarillo con degradado en los CTA y en el título de la app. Queda registrado como rol `accent`; el valor sigue siendo un placeholder azul hasta replica-brand.
- **Hues exactos de las categorías:** el original usa la paleta 400 de Tailwind con una asignación propia (lista amarilla, páginas azul, email verde, imágenes morado, Shopify naranja, social rojo, texto blanco). Usamos otros hues y otra asignación como placeholder, porque panel oscuro + amarillo + esa asignación de colores es su trade dress. replica-brand los define.
- **Logo (panda), mascota, ilustraciones y textos.**
- **Fuente de los titulares de marketing** (sans redondeada de display): la UI usa Inter. Si quieres una display para títulos o marketing, elígela en replica-brand entre fuentes libres.
- **Degradados en los botones:** el sistema usa colores sólidos.

## Del video (flujo F01, para replica-build)
- La List Extractor se abre desde un ícono en la pantalla principal; pasas el mouse sobre los datos y haces clic. Se abre el Data Table con **solo los primeros elementos** (vista previa).
- Luego se cierra la tabla y se elige cómo cargar más: Auto-scroll viene preseleccionado; Paginación y Load More **piden hacer clic en el botón Next o Load More de la página**.
- Velocidad: Lenta / Normal / Rápida, con un **lápiz para editar los tiempos**. El video recomienda Normal y sugiere Lenta si faltan datos.
- Iniciar → overlay de progreso → Detener conserva lo extraído (23 elementos en el ejemplo) → **Ver datos** abre la tabla.
- En el Data Table: mostrar u ocultar imágenes, filtros, borrar y renombrar tablas, ordenar asc/desc, merge de columnas, descargar imágenes, **día/noche**, ver listas anteriores y exportar.

## Capturas del usuario (u1–u7)
- Confirma el panel oscuro, las tarjetas de herramienta en una columna con el título en MAYÚSCULAS del color de la categoría y el tile de ícono teñido.
- Data Table: header y subbarra **oscuros** sobre un cuerpo claro. Adoptado como patrón: toolbar en `surface` del tema oscuro aunque la tabla esté en claro (opcional; decidir en replica-brand).
- Los CTA principales del original usan el color de marca con degradado. No se adopta: color sólido `accent`.
- Las tarjetas de promo usan un fondo tenue del color del CTA. Patrón = `Banner` con tono propio.
