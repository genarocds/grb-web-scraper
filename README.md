# GRB Web Scraper

Extensión de Chrome que convierte las listas de cualquier página en una tabla (con scroll infinito, paginación o "ver más") y descarga sus imágenes en lote. Es una reconstrucción en sala limpia de las funciones de un scraper existente: se hizo solo con documentación pública y capturas, sin código del original.

> El nombre del producto es provisional ("Replica" dentro de la extensión) hasta el paso de marca.

## Qué hay aquí
| carpeta / archivo | qué es |
| --- | --- |
| `app/` | El código: monorepo npm con `apps/extension` (WXT + React, Manifest V3), `packages/engine` (detección y extracción), `packages/shared` (tipos), `packages/ui` (componentes) |
| `recon.md`, `features.csv` | El mapa del producto original: pantallas, flujos, modelo de datos y la matriz de funciones (con el estado del clon) |
| `architecture.md`, `schema.sql` | Stack, esquema de Supabase (cloud) y API planeados |
| `design/` | Tokens, CSS generado, specs de componentes, reporte de contraste y medidas |
| `build-log.md` | Qué está hecho, qué falta y qué fue difícil |
| `clone-screens/` | Capturas del clon para comparar |

## Usarla en Chrome
```bash
cd app && npm install
cd apps/extension && npx wxt build
```
Abre `chrome://extensions`, activa el modo desarrollador, usa **Cargar descomprimida** y elige `app/apps/extension/.output/chrome-mv3`.

## Pruebas
```bash
cd app/apps/extension
node --test lib/*.test.ts ../../packages/engine/src/*.test.ts   # unitarias
python3 test/e2e.py                  # listas: scroll, paginación con y sin recarga, "ver más"
python3 test/e2e_images.py           # imágenes: escaneo, auto-scroll, descargas
python3 test/e2e_emails.py           # emails: pegar sitios, escaneo profundo, ofuscados, errores
```
Las pruebas e2e necesitan Python con Playwright y Chrome for Testing en `/usr/bin/google-chrome`.

## Datos
Lo extraído se guarda solo en el navegador (IndexedDB, base `replica`), hasta 500 tablas. Las exportaciones y las imágenes van a Descargas.

## Diseño
Los tokens viven en `design/tokens.json`. Después de cambiarlos:
```bash
cd design && python3 build-tokens.py && python3 contrast.py
```
