// Extracción de un ítem: todo el texto visible, links absolutos, imágenes (incluidas lazy y de fondo),
// pósters de video y aria-label de imágenes. Después se alinean los campos entre ítems para formar columnas.

import type { Column, ColumnType, Item } from '@replica/shared'

interface Field { path: string; kind: 'text' | 'href' | 'src' | 'label'; value: string }

const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'PATH', 'IFRAME'])

function abs(u: string | null | undefined): string {
  if (!u) return ''
  const t = u.trim()
  if (!t || t.startsWith('data:') || t.startsWith('javascript:') || t === '#') return ''
  try { return new URL(t, location.href).href } catch { return '' }
}

function largestFromSrcset(srcset: string | null): string {
  if (!srcset) return ''
  let best = '', bestW = -1
  for (const part of srcset.split(',')) {
    const [url, d] = part.trim().split(/\s+/)
    const w = d ? parseFloat(d) * (d.endsWith('x') ? 1000 : 1) : 0
    if (url && w >= bestW) { best = url; bestW = w }
  }
  return best
}

function imageUrl(img: HTMLImageElement): string {
  const lazy = img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('data-original') || img.getAttribute('data-srcset')
  const candidates = [img.currentSrc, img.getAttribute('src'), lazy && lazy.includes(' ') ? largestFromSrcset(lazy) : lazy, largestFromSrcset(img.getAttribute('srcset'))]
  for (const c of candidates) {
    const u = abs(c)
    if (u && !/\b(1x1|pixel|spacer|blank)\.(gif|png)/i.test(u)) return u
  }
  return ''
}

function bgImage(el: Element): string {
  const inline = (el as HTMLElement).style?.backgroundImage
  const bg = inline && inline !== 'none' ? inline : ''
  const m = bg.match(/url\(["']?(.*?)["']?\)/)
  return m ? abs(m[1]) : ''
}

/** Parte de la ruta: tag + primera clase estable. Sin índices, para que se alinee entre ítems. */
function step(el: Element): string {
  const cls = Array.from(el.classList).find((c) => c.length < 30 && !/\d{3,}/.test(c))
  return el.tagName.toLowerCase() + (cls ? '.' + cls : '')
}

function ownText(el: Element): string {
  let s = ''
  for (const n of Array.from(el.childNodes)) if (n.nodeType === Node.TEXT_NODE) s += n.textContent
  return s.replace(/\s+/g, ' ').trim()
}

function hidden(el: Element): boolean {
  const h = el as HTMLElement
  if (h.hidden || el.getAttribute('aria-hidden') === 'true') return true
  const st = getComputedStyle(el)
  return st.display === 'none' || st.visibility === 'hidden'
}

export function extractFields(item: Element): Field[] {
  const out: Field[] = []
  const walk = (el: Element, path: string) => {
    if (SKIP.has(el.tagName.toUpperCase()) || hidden(el)) return
    const p = path ? `${path}>${step(el)}` : step(el)
    const tag = el.tagName
    if (tag === 'IMG') {
      const u = imageUrl(el as HTMLImageElement)
      if (u) out.push({ path: p, kind: 'src', value: u })
      return
    }
    if (tag === 'VIDEO') {
      const u = abs(el.getAttribute('poster'))
      if (u) out.push({ path: p, kind: 'src', value: u })
    }
    const bg = bgImage(el)
    if (bg) out.push({ path: p, kind: 'src', value: bg })
    if (el.getAttribute('role') === 'img' && el.getAttribute('aria-label')) out.push({ path: p, kind: 'label', value: el.getAttribute('aria-label')!.trim() })
    const t = ownText(el)
    if (t && t.length <= 2000) out.push({ path: p, kind: 'text', value: t })
    if (tag === 'A') {
      const u = abs(el.getAttribute('href'))
      if (u) out.push({ path: p, kind: 'href', value: u })
    }
    for (const c of Array.from(el.children)) walk(c, p)
  }
  // La ruta empieza dentro del ítem: el propio ítem no forma parte de la clave.
  const t = ownText(item)
  if (t) out.push({ path: '', kind: 'text', value: t })
  if (item.tagName === 'A') { const u = abs(item.getAttribute('href')); if (u) out.push({ path: '', kind: 'href', value: u }) }
  const bg = bgImage(item)
  if (bg) out.push({ path: '', kind: 'src', value: bg })
  for (const c of Array.from(item.children)) walk(c, '')
  return out
}

/** Convierte campos en un registro { clave: valor }. Las claves repetidas dentro del ítem se numeran. */
export function fieldsToRecord(fields: Field[]): Item {
  const rec: Item = {}
  const seen: Record<string, number> = {}
  for (const f of fields) {
    const base = `${f.path}|${f.kind}`
    const n = (seen[base] = (seen[base] ?? 0) + 1)
    rec[n === 1 ? base : `${base}#${n}`] = f.value
  }
  return rec
}

export function extractItem(item: Element): Item {
  return fieldsToRecord(extractFields(item))
}

// ── Columnas: nombre y tipo ───────────────────────────────

const PRICE = /^(?:[$€£¥₹]|US\$|USD|EUR|MXN)\s?-?\d[\d.,\s]*$|^-?\d[\d.,\s]*\s?(?:€|USD|EUR|MXN|\$)$/i
const NUMBER = /^-?\d{1,3}(?:[,.\s]?\d{3})*(?:[.,]\d+)?%?$/
const RATING = /^(?:\d(?:[.,]\d)?)\s*(?:\/\s*5|(?:out of|de|sobre)\s*5)?(?:\s*(?:stars?|estrellas))?$/i
const EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i
const PHONE = /^\+?[\d\s().-]{7,}$/
const MONTHS = /(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic|jan|apr|aug|dec)[a-z]*\.?/i

function looksDate(v: string): boolean {
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return true
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(v)) return true
  return MONTHS.test(v) && /\d/.test(v) && v.length < 40 && !Number.isNaN(Date.parse(v.replace(/(\d)(st|nd|rd|th)/, '$1')))
}

function inferType(kind: string, values: string[], hint: string): ColumnType {
  if (kind === 'href') return values.every((v) => v.startsWith('mailto:')) ? 'email' : 'link'
  if (kind === 'src') return 'image'
  const vs = values.filter(Boolean).slice(0, 40)
  if (!vs.length) return 'text'
  const share = (re: RegExp | ((v: string) => boolean)) => vs.filter((v) => (typeof re === 'function' ? re(v) : re.test(v))).length / vs.length
  if (share(EMAIL) > 0.8) return 'email'
  if (share(PRICE) > 0.8) return 'price'
  if (/rating|star|score|estrella/i.test(hint) && share(RATING) > 0.6) return 'number'
  if (share(NUMBER) > 0.9) return 'number'
  if (share(looksDate) > 0.8) return 'date'
  if (share(PHONE) > 0.9 && vs.some((v) => v.replace(/\D/g, '').length >= 9)) return 'phone'
  return 'text'
}

const NAME_HINTS: [RegExp, string][] = [
  [/(^|[^a-z])(title|heading|name|nombre|titulo|h[1-6])([^a-z]|$)/i, 'Título'],
  [/price|precio|cost|amount|monto/i, 'Precio'],
  [/rating|stars?|score|estrella/i, 'Rating'],
  [/review|reseña|opinion/i, 'Reseñas'],
  [/desc|summary|excerpt|resumen|snippet/i, 'Descripción'],
  [/brand|marca|vendor|seller|tienda/i, 'Marca'],
  [/date|time|fecha|posted/i, 'Fecha'],
  [/address|location|ubicaci|city|ciudad/i, 'Ubicación'],
  [/ship|envio|envío|delivery/i, 'Envío'],
  [/badge|tag|label|etiqueta/i, 'Etiqueta'],
]
const TYPE_NAME: Partial<Record<ColumnType, string>> = { link: 'Link', image: 'Imagen', price: 'Precio', email: 'Email', phone: 'Teléfono', date: 'Fecha', number: 'Número' }

function nameFor(key: string, type: ColumnType): string {
  const [path = '', kindAndN = ''] = key.split('|')
  const kind = kindAndN.split('#')[0]
  if (kind === 'href') return 'Link'
  if (kind === 'src') return 'Imagen'
  if (kind === 'label') return /star|rating/i.test(path) ? 'Rating' : 'Etiqueta'
  const last = path.split('>').slice(-2).join(' ')
  for (const [re, n] of NAME_HINTS) if (re.test(last)) return n
  return TYPE_NAME[type] ?? 'Texto'
}

/**
 * Alinea los registros crudos en columnas. Conserva el orden de aparición, quita columnas vacías
 * y las que repiten exactamente otra columna (p. ej. el mismo link en la imagen y en el título).
 */
export function buildColumns(rows: Item[], known: Column[] = [], ignore: Set<string> = new Set()): Column[] {
  const order: string[] = known.map((c) => c.key)
  const seenKeys = new Set([...order, ...ignore])
  for (const r of rows) for (const k of Object.keys(r)) if (!seenKeys.has(k)) { seenKeys.add(k); order.push(k) }

  const knownByKey = new Map(known.map((c) => [c.key, c]))
  const cols: Column[] = []
  const signatures = new Map<string, string>()
  const used: Record<string, number> = {}
  for (const c of known) used[c.name] = (used[c.name] ?? 0) + 1

  for (const key of order) {
    if (knownByKey.has(key)) { cols.push(knownByKey.get(key)!); continue }
    const values = rows.map((r) => r[key] ?? '')
    if (!values.some(Boolean)) continue
    const sig = values.join('\u0001')
    if (signatures.has(sig)) continue
    signatures.set(sig, key)
    const kind = (key.split('|')[1] ?? '').split('#')[0] ?? ''
    const type = inferType(kind, values, key)
    const base = nameFor(key, type)
    const n = (used[base] = (used[base] ?? 0) + 1)
    cols.push({ key, name: n === 1 ? base : `${base} ${n}`, type })
  }
  // El título suele ser el primer texto: si no se detectó ninguno, el primer texto pasa a "Título".
  if (!cols.some((c) => c.name === 'Título')) {
    const firstText = cols.find((c) => c.type === 'text' && c.name.startsWith('Texto') && !knownByKey.has(c.key))
    if (firstText) firstText.name = 'Título'
  }
  return cols
}

/** Proyecta un registro crudo a las columnas elegidas. */
export function project(rec: Item, cols: Column[]): Item {
  const out: Item = {}
  for (const c of cols) { const v = rec[c.key]; if (v) out[c.key] = v }
  return out
}

/** Hash estable para no repetir filas (mismo contenido = misma fila). */
export function rowHash(rec: Item): string {
  const s = Object.keys(rec).sort().map((k) => k + '=' + rec[k]).join('\u0001')
  let h1 = 0x811c9dc5, h2 = 0x01000193
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 16777619)
    h2 = Math.imul(h2 ^ c, 2246822519)
  }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36) + s.length.toString(36)
}
