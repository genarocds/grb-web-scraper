"""Prueba de punta a punta de Páginas (S05). Uso: python3 test/e2e_pages.py (después de `npx wxt build`)."""
import csv, io, pathlib, re, shutil, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright, expect

HERE = pathlib.Path(__file__).parent
EXT = (HERE.parent / '.output' / 'chrome-mv3').resolve()
SHOTS = (HERE.parents[3] / 'clone-screens').resolve()
PORT = 4183
B = f'http://localhost:{PORT}/pages'
server = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '-d', str(HERE / 'fixtures')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errors, checks = [], []
user_dir = tempfile.mkdtemp()
try:
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(user_dir, executable_path='/usr/bin/google-chrome', headless=False, accept_downloads=True,
            args=['--headless=new', '--no-sandbox', f'--disable-extensions-except={EXT}', f'--load-extension={EXT}'])
        sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker', timeout=15000)
        ext = 'chrome-extension://' + sw.url.split('/')[2]
        sample = ctx.new_page(); sample.goto(f'{B}/p1.html')
        panel = ctx.new_page(); panel.set_viewport_size({'width': 400, 'height': 1100})
        panel.on('pageerror', lambda e: errors.append(str(e)))
        panel.goto(f'{ext}/sidepanel.html')
        tab_id = panel.evaluate('(u) => chrome.tabs.query({url: u}).then(t => t[0].id)', f'{B}/p1.html')
        panel.goto(f'{ext}/sidepanel.html?tab={tab_id}')
        panel.get_by_role('button', name=re.compile(r'^Páginas')).click()

        # elegir 3 datos en la página de muestra: título, precio y foto
        for css in ['h1.title', 'span.price', 'img.photo']:
            panel.get_by_role('button', name=('Agregar otro dato' if css != 'h1.title' else 'Elegir un dato en la página')).click()
            sample.bring_to_front(); el = sample.locator(css); el.hover(); sample.mouse.move(5, 5); el.hover(); el.click()
            panel.bring_to_front()
        names = panel.get_by_label('Nombre de la columna')
        expect(names).to_have_count(3, timeout=5000)
        checks.append(('nombres sugeridos', ['Título', 'Campo 2', 'Imagen'], [names.nth(i).input_value() for i in range(3)]))
        names.nth(1).fill('Precio')
        checks.append(('el h1 ya trae su texto de muestra', True, 'Lámpara LED' in panel.get_by_text('En la muestra:').first.inner_text()))
        # el primer campo también debe poder leer el link: se cambia el tipo del tercero a "Imagen" (ya lo es) y se agrega el link "Comprar"
        panel.get_by_role('button', name='Agregar otro dato').click()
        sample.bring_to_front(); el = sample.locator('a.buy'); el.hover(); sample.mouse.move(5, 5); el.hover(); el.click()
        panel.bring_to_front()
        expect(names).to_have_count(4, timeout=5000)
        names.nth(3).fill('Comprar')
        panel.get_by_label('Qué leer de Comprar').select_option('href')

        panel.get_by_label('URLs, una por línea').fill(f'{B}/p1.html\n{B}/p2.html\n{B}/p3.html\n{B}/no-existe.html\n{B}/vacia.html\n{B}/p1.html')
        expect(panel.get_by_text('5 URLs listas')).to_be_visible()
        panel.screenshot(path=str(SHOTS / 'S05.png'), full_page=True)
        panel.get_by_role('button', name='Extraer 5 páginas').click()
        expect(panel.get_by_role('heading', name='Listo')).to_be_visible(timeout=90000)
        checks.append(('resumen', '5 de 5 páginas · 3 con datos · 2 con error', panel.locator('p.rounded-md').first.inner_text()))

        with ctx.expect_page() as info:
            panel.get_by_role('button', name='Ver datos').click()
        dt = info.value; dt.wait_for_load_state(); expect(dt.get_by_role('grid')).to_be_visible(timeout=10000)
        dt.get_by_role('button', name='Exportar').click()
        with dt.expect_download() as dl:
            dt.get_by_role('menuitem', name='CSV').click()
        rows = list(csv.reader(io.StringIO(pathlib.Path(dl.value.path()).read_text(encoding='utf-8-sig'))))
        checks.append(('encabezado', ['URL', 'Título', 'Precio', 'Imagen', 'Comprar', 'Estado'], rows[0]))
        got = {r[0].split('/')[-1]: r for r in rows[1:]}
        checks.append(('una fila por URL, sin repetir', ['no-existe.html', 'p1.html', 'p2.html', 'p3.html', 'vacia.html'], sorted(got)))
        checks.append(('p1', ['Lámpara LED', '$34.99', f'http://localhost:{PORT}/img.svg', f'http://localhost:{PORT}/pages/comprar-1', 'OK'], got['p1.html'][1:]))
        checks.append(('p2', ['Taza térmica', '$18.50', 'OK'], [got['p2.html'][1], got['p2.html'][2], got['p2.html'][5]]))
        checks.append(('p3: espera a que el JS pinte los datos', ['Mochila resistente', '$45.00', 'OK'], [got['p3.html'][1], got['p3.html'][2], got['p3.html'][5]]))
        checks.append(('404: error sin parar el lote', 'La página respondió 404', got['no-existe.html'][5]))
        checks.append(('sin datos', 'No se encontró ningún campo', got['vacia.html'][5]))
        left = [t for t in ctx.pages if '/pages/' in t.url and t != sample]
        checks.append(('pestañas de trabajo cerradas', [], [t.url for t in left]))

        # Detener: con 8 páginas lentas, se detiene a la mitad y no quedan pestañas de trabajo abiertas
        panel.bring_to_front()
        panel.get_by_role('button', name='Nueva extracción').click()
        panel.get_by_label('URLs, una por línea').fill('\n'.join(f'{B}/p3.html?n={i}' for i in range(8)))
        panel.get_by_role('button', name='Extraer 8 páginas').click()
        stop = panel.get_by_role('button', name='Detener'); expect(stop).to_be_visible(timeout=10000)
        time.sleep(2.5); stop.click()
        expect(panel.get_by_role('heading', name='Extracción detenida')).to_be_visible(timeout=15000)
        n = int(panel.locator('[role=status] span').first.inner_text())
        checks.append(('detenido: quedaron filas parciales y no todas', True, 0 < n < 8))
        time.sleep(1)
        checks.append(('detenido: sin pestañas de trabajo', [], [t.url for t in ctx.pages if 'p3.html' in t.url]))
        checks.append(('detenido: el estado no queda corriendo', 'Detenido', 'Detenido' if panel.get_by_role('heading', name='Extracción detenida').is_visible() else 'otro'))
        ctx.close()
finally:
    server.terminate(); shutil.rmtree(user_dir, ignore_errors=True)
for name, exp, got in checks: print(f"{'OK ' if exp == got else 'MAL'} {name}: esperado {exp} · obtenido {got}")
print('errores JS:', errors or 'ninguno')
sys.exit(0 if len(checks) == 14 and all(e == g for _, e, g in checks) and not errors else 1)
