"""Prueba de punta a punta de Emails (S07). Uso: python3 test/e2e_emails.py (después de `npx wxt build`)."""
import csv, io, pathlib, shutil, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright, expect

HERE = pathlib.Path(__file__).parent
EXT = (HERE.parent / '.output' / 'chrome-mv3').resolve()
SHOTS = (HERE.parents[3] / 'clone-screens').resolve()
PORT = 4182
B = f'http://localhost:{PORT}/sites'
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
        panel = ctx.new_page(); panel.set_viewport_size({'width': 400, 'height': 900})
        panel.on('pageerror', lambda e: errors.append(str(e)))
        panel.goto(f'{ext}/sidepanel.html')
        panel.get_by_role('button', name='Emails').first.click()
        panel.get_by_label('Sitios, uno por línea').fill(f'{B}/a/\n{B}/b/\n{B}/c/\n{B}/nada/\n{B}/a/')
        expect(panel.get_by_text('4 sitios listos')).to_be_visible()
        box = panel.get_by_role('textbox', name='Espera entre páginas'); box.fill('0'); box.press('Enter')
        panel.screenshot(path=str(SHOTS / 'S07.png'), full_page=True)
        panel.get_by_role('button', name='Buscar emails en 4 sitios').click()
        expect(panel.get_by_role('heading', name='Listo')).to_be_visible(timeout=60000)
        checks.append(('resumen', '4 de 4 sitios · 3 emails', panel.locator('p.rounded-md').first.inner_text()))
        with ctx.expect_page() as info:
            panel.get_by_role('button', name='Ver datos').click()
        dt = info.value; dt.wait_for_load_state(); expect(dt.get_by_role('grid')).to_be_visible(timeout=10000)
        dt.get_by_role('button', name='Exportar').click()
        with dt.expect_download() as dl:
            dt.get_by_role('menuitem', name='CSV').click()
        rows = list(csv.reader(io.StringIO(pathlib.Path(dl.value.path()).read_text(encoding='utf-8-sig'))))
        checks.append(('encabezado', ['URL', 'Emails', 'Cantidad', 'Estado'], rows[0]))
        got = {r[0].rstrip('/').split('/')[-1]: r for r in rows[1:]}
        checks.append(('orden de entrada', ['a', 'b', 'c', 'nada'], [r[0].rstrip('/').split('/')[-1] for r in rows[1:]]))
        checks.append(('A: texto + ofuscado en contacto, sin el externo ni logo@2x', ['info@sitio-a.com', 'ventas@sitio-a.com'], sorted(got['a'][1].split(', '))))
        checks.append(('A: 2 páginas', 'OK · 2 páginas', got['a'][3]))
        checks.append(('B: mailto', 'contacto@sitio-b.pr', got['b'][1]))
        checks.append(('C: sin correos', ('', '0'), (got['c'][1], got['c'][2])))
        checks.append(('404 = error sin parar el lote', 'La página respondió 404', got['nada'][3]))
        ctx.close()
finally:
    server.terminate(); shutil.rmtree(user_dir, ignore_errors=True)
for name, exp, got in checks: print(f"{'OK ' if exp == got else 'MAL'} {name}: esperado {exp} · obtenido {got}")
print('errores JS:', errors or 'ninguno')
sys.exit(0 if len(checks) == 8 and all(e == g for _, e, g in checks) and not errors else 1)
