"""Prueba de punta a punta de Imágenes (S09). Uso: python3 test/e2e_images.py (después de `npx wxt build`)."""
import pathlib, shutil, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright, expect

HERE = pathlib.Path(__file__).parent
EXT = (HERE.parent / '.output' / 'chrome-mv3').resolve()
SHOTS = (HERE.parents[3] / 'clone-screens').resolve()
PORT = 4181
URL = f'http://localhost:{PORT}/images.html'
server = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '-d', str(HERE / 'fixtures')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errors, checks = [], []
user_dir, dl_dir = tempfile.mkdtemp(), tempfile.mkdtemp()
try:
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(user_dir, executable_path='/usr/bin/google-chrome', headless=False, downloads_path=dl_dir,
            args=['--headless=new', '--no-sandbox', f'--disable-extensions-except={EXT}', f'--load-extension={EXT}'], viewport={'width': 1280, 'height': 800})
        sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker', timeout=15000)
        ext = 'chrome-extension://' + sw.url.split('/')[2]
        page = ctx.new_page(); page.goto(URL)
        panel = ctx.new_page(); panel.set_viewport_size({'width': 400, 'height': 900})
        panel.on('pageerror', lambda e: errors.append(str(e)))
        panel.goto(f'{ext}/sidepanel.html')
        tab = panel.evaluate('(u) => chrome.tabs.query({url: u}).then(t => t[0].id)', URL)
        panel.goto(f'{ext}/sidepanel.html?tab={tab}')
        panel.get_by_role('button', name='Imágenes').first.click()

        # 1) sin bajar: 5 imágenes (el ícono de 16px no cuenta y la repetida se une)
        panel.get_by_role('button', name='Escanear esta página').click()
        expect(panel.get_by_text('imágenes encontradas')).to_be_visible(timeout=20000)
        n1 = int(panel.locator('p:has-text("imágenes encontradas") strong').inner_text())
        checks.append(('sin auto-scroll', 5, n1))
        names = panel.locator('section[aria-label] p.text-sm.font-semibold').all_inner_texts()
        checks.append(('grupos', 'Muy grandes·Grandes·Medianas·Pequeñas', '·'.join(t.split(' ·')[0] for t in names)))

        # 2) bajando por la página: aparecen 3 más
        panel.get_by_role('switch', name='Bajar por la página').click()
        page.bring_to_front()  # una pestaña en segundo plano no dispara eventos de scroll (en uso real la página está visible)
        panel.get_by_role('button', name='Escanear otra vez').click()
        panel.wait_for_timeout(500)
        expect(panel.get_by_role('button', name='Escanear otra vez')).to_be_enabled(timeout=30000)
        n2 = int(panel.locator('p:has-text("imágenes encontradas") strong').inner_text())
        checks.append(('con auto-scroll', 8, n2))
        panel.screenshot(path=str(SHOTS / 'S09.png'), full_page=True)

        # 3) descargar todas
        panel.get_by_role('button', name='Descargar todas').click()
        expect(panel.get_by_text('Descarga lista')).to_be_visible(timeout=30000)
        panel.wait_for_timeout(1500)
        items = panel.evaluate("chrome.downloads.search({}).then(d => d.map(x => ({f: x.filename, s: x.state})))")
        ok = [i for i in items if i['s'] == 'complete']
        checks.append(('descargas completas', 8, len(ok)))
        # Los nombres y la carpeta se prueban en lib/imageNames.test.ts: Playwright renombra las descargas.
        ctx.close()
finally:
    server.terminate(); shutil.rmtree(user_dir, ignore_errors=True); shutil.rmtree(dl_dir, ignore_errors=True)

for name, exp, got in checks: print(f"{'OK ' if exp == got else 'MAL'} {name}: esperado {exp} · obtenido {got}")
print('errores JS:', errors or 'ninguno')
sys.exit(0 if all(e == g for _, e, g in checks) and len(checks) == 4 and not errors else 1)
