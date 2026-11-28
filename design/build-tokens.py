"""Genera tokens.css (variables) y tailwind.css (mapeo @theme de Tailwind v4) desde tokens.json.
Uso: python3 build-tokens.py   — córrelo de nuevo después de cada cambio en tokens.json."""
import json, pathlib
here = pathlib.Path(__file__).parent
t = json.loads((here / 'tokens.json').read_text())

def block(pal):
    return "\n".join(f"  --color-{k}: {v};" for k, v in pal.items())

static = []
static.append(f"  --font-sans: {t['font']['sans']};\n  --font-mono: {t['font']['mono']};")
for k, v in t['type'].items():
    static.append(f"  --text-{k}: {v['size']/16:.4g}rem;\n  --text-{k}--line-height: {v['line']/16:.4g}rem;\n  --text-{k}--font-weight: {v['weight']};")
    if 'tracking' in v: static.append(f"  --text-{k}--letter-spacing: {v['tracking']};")
for k, v in t['radius'].items():
    static.append(f"  --radius-{k}: {v}px;")
for k, v in t['shadow'].items():
    static.append(f"  --shadow-{k}: {v};")
static.append(f"  --duration-fast: {t['motion']['fast']};\n  --duration-base: {t['motion']['base']};\n  --duration-slow: {t['motion']['slow']};\n  --ease-out: {t['motion']['ease']};")
L = t['layout']
for k in ('sidepanel-min', 'sidepanel-ideal', 'dashboard-sidebar', 'header', 'toolbar', 'content-max', 'grid-row', 'grid-row-compact', 'grid-header',
          'grid-row-media', 'tool-card-pad', 'tool-card-gap', 'tool-tile', 'tool-card-min-h'):
    static.append(f"  --size-{k}: {L[k]}px;")
for k, v in L['z'].items():
    static.append(f"  --z-{k}: {v};")

css = f"""/* GENERADO por build-tokens.py desde tokens.json — no editar a mano. */
/* {t['$meta']['status']} */
:root {{
  color-scheme: light;
{block(t['color'])}
{chr(10).join(static)}
}}
@media (prefers-color-scheme: dark) {{
  :root:not([data-theme="light"]) {{
    color-scheme: dark;
{block(t['color-dark'])}
  }}
}}
[data-theme="dark"] {{
  color-scheme: dark;
{block(t['color-dark'])}
}}
[data-theme="light"] {{
  color-scheme: light;
{block(t['color'])}
}}
/* (fin temas anidados) */
:root[data-theme="dark"] {{
  color-scheme: dark;
{block(t['color-dark'])}
}}
@media (prefers-reduced-motion: reduce) {{
  :root {{ --duration-fast: 0ms; --duration-base: 0ms; --duration-slow: 0ms; }}
}}
"""
(here / 'tokens.css').write_text(css)

# Tailwind v4: @theme inline apunta las utilidades a las variables → bg-surface, text-muted, etc.
colors = "\n".join(f"  --color-{k}: var(--color-{k});" for k in t['color'])
colors += "\n" + "\n".join(
    f"  --text-{k}: var(--text-{k});\n  --text-{k}--line-height: var(--text-{k}--line-height);\n  --text-{k}--font-weight: var(--text-{k}--font-weight);" + (f"\n  --text-{k}--letter-spacing: var(--text-{k}--letter-spacing);" if 'tracking' in t['type'][k] else "")
    for k in t['type'])
colors += "\n  --radius-*: initial;\n" + "\n".join(f"  --radius-{k}: var(--radius-{k});" for k in t['radius'])
colors += "\n  --shadow-*: initial;\n" + "\n".join(f"  --shadow-{k}: var(--shadow-{k});" for k in t['shadow'])
colors += "\n  --ease-out: var(--ease-out);"
tw = f"""/* GENERADO por build-tokens.py. Mapeo de los tokens al tema de Tailwind v4. */
@theme inline {{
  /* Solo los roles: se quitan los colores por defecto de Tailwind para que nadie use hex sueltos. */
  --color-*: initial;
  --color-transparent: transparent;
  --color-current: currentColor;
{colors}
  --font-sans: var(--font-sans);
  --font-mono: var(--font-mono);
}}

/* Alias cómodos: text-muted en vez de text-text-muted */
@utility text-muted {{ color: var(--color-text-muted); }}
@utility text-default {{ color: var(--color-text); }}
@utility caps {{ font-size: var(--text-caps); line-height: var(--text-caps--line-height); font-weight: 700; letter-spacing: var(--text-caps--letter-spacing); text-transform: uppercase; }}
@utility ring-focus {{ outline: 2px solid var(--color-focus); outline-offset: 2px; }}

@layer base {{
  html {{ font-family: var(--font-sans); font-size: 16px; background: var(--color-bg); color: var(--color-text); }}
  body {{ font-size: var(--text-base); line-height: var(--text-base--line-height); -webkit-font-smoothing: antialiased; }}
  :focus-visible {{ outline: 2px solid var(--color-focus); outline-offset: 2px; }}
  * {{ border-color: var(--color-border); }}
}}
"""
(here / 'theme.css').write_text(tw)
(here / 'tailwind.css').write_text('/* Punto de entrada: importa esto en tu CSS principal. */\n@import "tailwindcss";\n@import "./tokens.css";\n@import "./theme.css";\n')
print("tokens.css, theme.css y tailwind.css generados")

# Para contextos sin pipeline de CSS (Shadow DOM del content script): el mismo CSS como módulo TS.
(here / 'tokens-css.ts').write_text('// GENERADO por build-tokens.py desde tokens.json — no editar a mano.\nexport default ' + json.dumps(css) + '\n')
print("tokens-css.ts generado")
