"""Chequeo de contraste WCAG 2 para tokens.json (solo librería estándar).
Uso: python3 contrast.py [tokens.json]  → imprime el reporte y escribe contrast-report.md
Sale con código 1 si algún par no pasa AA."""
import json, sys, pathlib

def hex_rgb(h):
    h = h.lstrip('#')
    return [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]

def lum(h):
    ch = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in hex_rgb(h)]
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]

def ratio(a, b):
    la, lb = sorted([lum(a), lum(b)], reverse=True)
    return (la + 0.05) / (lb + 0.05)

path = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).with_name('tokens.json'))
t = json.loads(path.read_text())
need = {'body': 4.5, 'large': 3.0, 'ui': 3.0}
lines, fails = [], 0
for theme in ('color', 'color-dark'):
    pal = t[theme]
    lines.append(f"\n### {'claro' if theme == 'color' else 'oscuro'}\n\n| fg | bg | tipo | ratio | mínimo | resultado |\n| --- | --- | --- | --- | --- | --- |")
    for p in t['pairs']:
        fg, bg, kind = p[0], p[1], (p[2] if len(p) > 2 else 'body')
        fv = pal.get(fg, fg); bv = pal.get(bg, bg)
        r = ratio(fv, bv); ok = r >= need[kind]
        fails += not ok
        lines.append(f"| {fg} `{fv}` | {bg} `{bv}` | {kind} | {r:.2f}:1 | {need[kind]}:1 | {'PASS' if ok else 'FAIL'} |")
report = "# Reporte de contraste (WCAG 2 AA)\n\nGenerado por `contrast.py`. Vuelve a correrlo después de cada cambio de paleta, incluido el rebrand.\n" + "\n".join(lines) + f"\n\nFallos: **{fails}**\n"
path.with_name('contrast-report.md').write_text(report)
print(report)
sys.exit(1 if fails else 0)
