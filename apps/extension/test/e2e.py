"""Prueba de punta a punta de la extensión (F01) en Chrome for Testing con la extensión cargada.
Uso: python3 test/e2e.py  (desde apps/extension, después de `npx wxt build`)
Escenarios: scroll infinito, paginación con recarga, paginación sin recarga (SPA) y "ver más".
Guarda capturas para replica-diff en replica/clone-screens/."""
import csv, io, os, shutil, subprocess, sys, tempfile, time, pathlib
from playwright.sync_api import sync_playwright, expect

HERE = pathlib.Path(__file__).parent
EXT = (HERE.parent / '.output' / 'chrome-mv3').resolve()
SHOTS = (HERE.parents[3] / 'clone-screens').resolve()
SHOTS.mkdir(exist_ok=True)
PORT = 4180
BASE = f'http://localhost:{PORT}'

server = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '-d', str(HERE / 'fixtures')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)

SCENARIOS = [
    # nombre, página, qué señalar, modo, botón, filas esperadas
    ('scroll', '/infinite.html', 'article.card >> nth=2', 'Auto-scroll', None, 100),
    ('paginación con recarga', '/paged-1.html', 'li.row >> nth=3', 'Páginas', 'a.next', 45),
    ('paginación SPA', '/spa.html', 'tbody tr >> nth=1 >> td >> nth=0', 'Páginas', '#next', 40),
    ('ver más', '/loadmore.html', 'li.story >> nth=1', 'Ver más', 'button.load-more', 40),
]

results, errors = [], []
user_dir = tempfile.mkdtemp()
try:
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(user_dir, executable_path='/usr/bin/google-chrome', headless=False,
            args=['--headless=new', '--no-sandbox', f'--disable-extensions-except={EXT}', f'--load-extension={EXT}'],
            viewport={'width': 1280, 'height': 800}, accept_downloads=True)
        sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker', timeout=15000)
        ext_id = sw.url.split('/')[2]
        ext = f'chrome-extension://{ext_id}'

        for i, (name, path, target, mode, button, expected) in enumerate(SCENARIOS):
            page = ctx.new_page()
            page.on('pageerror', lambda e, n=name: errors.append(f'[{n}] página: {e}'))
            page.goto(BASE + path)
            panel = ctx.new_page()
            panel.set_viewport_size({'width': 400, 'height': 820})
            panel.on('pageerror', lambda e, n=name: errors.append(f'[{n}] panel: {e}'))
            panel.on('console', lambda m, n=name: m.type == 'error' and errors.append(f'[{n}] panel consola: {m.text}'))
            panel.goto(f'{ext}/sidepanel.html')
            tab_id = panel.evaluate('(u) => chrome.tabs.query({url: u}).then(t => t[0].id)', BASE + path)
            panel.goto(f'{ext}/sidepanel.html?tab={tab_id}')
            if i == 0: panel.screenshot(path=str(SHOTS / 'S01.png'))
            panel.get_by_role('button', name='Lista', exact=False).first.click()
            panel.wait_for_timeout(300)
            if panel.get_by_role('button', name='Nueva extracción').is_visible():
                panel.get_by_role('button', name='Nueva extracción').click()
            panel.get_by_role('button', name='Seleccionar lista').click()

            # S02: el usuario pasa el mouse sobre la lista y hace clic
            page.bring_to_front()
            el = page.locator(target)
            el.scroll_into_view_if_needed()
            el.hover()
            page.mouse.move(5, 5); el.hover()
            if i == 0:
                page.wait_for_timeout(300)
                page.screenshot(path=str(SHOTS / 'S02.png'))
            el.click()
            expect(panel.get_by_text('Lista elegida')).to_be_visible(timeout=10000)

            panel.get_by_role('radio', name=mode).click()
            if button:
                panel.get_by_role('button', name='Elegir el botón').click()
                page.bring_to_front()
                b = page.locator(button)
                b.hover(); b.click()
                expect(panel.get_by_text('Botón:')).to_be_visible(timeout=10000)
            panel.get_by_role('radio', name='Rápida').click()
            if i == 0: panel.screenshot(path=str(SHOTS / 'S03.png'))
            panel.get_by_role('button', name='Empezar extracción').click()
            try:
                expect(panel.get_by_role('heading', name='Listo')).to_be_visible(timeout=90000)
            except AssertionError:
                print(f'FALLÓ [{name}] panel:', panel.locator('main').inner_text().replace(chr(10), ' | ')[:400])
                print('página:', page.url)
                raise
            rows = int(panel.get_by_role('status').first.get_attribute('aria-label').split()[0].replace(',', ''))
            end = panel.locator('p.rounded-md').first.inner_text()
            if i == 0: panel.screenshot(path=str(SHOTS / 'S04.png'))

            # S17: abrir los datos y exportar CSV
            with ctx.expect_page() as dt_info:
                panel.get_by_role('button', name='Ver datos').click()
            dt = dt_info.value
            dt.on('pageerror', lambda e, n=name: errors.append(f'[{n}] tabla: {e}'))
            dt.set_viewport_size({'width': 1440, 'height': 900})
            dt.wait_for_load_state()
            expect(dt.get_by_role('grid')).to_be_visible(timeout=10000)
            dt.wait_for_timeout(600)
            if i == 0: dt.screenshot(path=str(SHOTS / 'S17.png'))
            dt.get_by_role('button', name='Exportar').click()
            with dt.expect_download() as dl:
                dt.get_by_role('menuitem', name='CSV').click()
            data = pathlib.Path(dl.value.path()).read_bytes()
            text = data.decode('utf-8')
            parsed = list(csv.reader(io.StringIO(text.lstrip('﻿'))))
            header, body = parsed[0], parsed[1:]
            ok = rows == expected and len(body) == expected and data.startswith(b'\xef\xbb\xbf')
            results.append((name, expected, rows, len(body), header[:5], end, ok))
            for pg in (dt, panel, page): pg.close()
        ctx.close()
finally:
    server.terminate()
    shutil.rmtree(user_dir, ignore_errors=True)

for name, exp, rows, csvrows, header, end, ok in results:
    print(f"{'OK ' if ok else 'MAL'} {name:24} esperado {exp:3} · panel {rows:3} · CSV {csvrows:3} · fin: {end} · columnas: {header}")
print('errores JS:', errors or 'ninguno')
sys.exit(0 if results and all(r[-1] for r in results) and len(results) == len(SCENARIOS) and not errors else 1)
