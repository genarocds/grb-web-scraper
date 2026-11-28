// Emails desde HTML (sin DOM: corre en el service worker y en Node). Puro y probado con node --test.

const ENTITIES: Record<string, string> = { '&#64;': '@', '&#x40;': '@', '&commat;': '@', '&#46;': '.', '&#x2e;': '.', '&period;': '.', '&amp;': '&', '&nbsp;': ' ' }
const ASSET_TLD = /\.(png|jpe?g|gif|svg|webp|avif|ico|css|js|mjs|json|xml|pdf|zip|mp4|webm|woff2?|ttf)$/i
const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}$/i

function decode(html: string): string {
  return html.replace(/&#x?[0-9a-f]+;|&[a-z]+;/gi, (e) => ENTITIES[e.toLowerCase()] ?? e)
}

function valid(e: string): boolean {
  return EMAIL.test(e) && !ASSET_TLD.test(e) && !/^(example|test|usuario|user|email|name|nombre)@/i.test(e) && !/@(example|domain|sentry|wixpress)\./i.test(e)
}

/** Todos los emails de una página: texto visible, mailto: y formas ofuscadas como "nombre (at) sitio (dot) com". */
export function extractEmails(html: string): string[] {
  const out = new Set<string>()
  const src = decode(html)
  for (const m of src.matchAll(/mailto:([^"'?\s>]+)/gi)) {
    const e = decodeURIComponent(m[1] ?? '').trim().toLowerCase()
    if (valid(e)) out.add(e)
  }
  const text = src.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  for (const m of text.matchAll(/[a-z0-9._%+-]+\s?@\s?[a-z0-9-]+(?:\s?\.\s?[a-z0-9-]+)*\.[a-z]{2,24}/gi)) {
    const e = m[0].replace(/\s/g, '').toLowerCase()
    if (valid(e)) out.add(e)
  }
  const AT = String.raw`\s*(?:\(at\)|\[at\]|\{at\}|\s+at\s+|\s+arroba\s+)\s*`
  const DOT = String.raw`\s*(?:\(dot\)|\[dot\]|\{dot\}|\s+dot\s+|\s+punto\s+|\.)\s*`
  const obf = new RegExp(String.raw`([a-z0-9._%+-]+)${AT}([a-z0-9-]+(?:${DOT}[a-z0-9-]+)*)${DOT}([a-z]{2,24})\b`, 'gi')
  for (const m of text.matchAll(obf)) {
    const domain = (m[2] ?? '').replace(new RegExp(DOT, 'gi'), '.')
    const e = `${m[1]}@${domain}.${m[3]}`.toLowerCase()
    if (valid(e)) out.add(e)
  }
  return [...out]
}

/** Links internos para el escaneo profundo: sin mailto/tel/javascript, sin anclas, sin archivos, sin repetir. */
export function extractLinks(html: string, base: string, sameHost: boolean, max: number): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const baseUrl = new URL(base)
  for (const m of html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi)) {
    const raw = (m[1] ?? '').trim()
    if (!raw || /^(mailto:|tel:|javascript:|#)/i.test(raw)) continue
    let u: URL
    try { u = new URL(decode(raw), baseUrl) } catch { continue }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') continue
    if (sameHost && u.hostname.replace(/^www\./, '') !== baseUrl.hostname.replace(/^www\./, '')) continue
    if (/\.(pdf|docx?|xlsx?|pptx?|zip|rar|png|jpe?g|gif|svg|webp|mp4|mp3|css|js|xml|json)$/i.test(u.pathname)) continue
    u.hash = ''
    const key = u.href
    if (key === baseUrl.href || seen.has(key)) continue
    seen.add(key)
    out.push(key)
    if (out.length >= max) break
  }
  // Las páginas de contacto primero: ahí suelen estar los correos.
  return out.sort((a, b) => Number(/contact|contacto|about|nosotros|equipo|team/i.test(b)) - Number(/contact|contacto|about|nosotros|equipo|team/i.test(a)))
}

export interface CrawlOptions { depth: number; maxLinks: number; sameHost: boolean; delayMs: number }
export interface CrawlResult { emails: string[]; pages: number; error?: string }
type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; text: string }>

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Escanea una URL y, si hay profundidad, sus links internos. Los errores de páginas internas no cuentan como fallo. */
export async function crawlEmails(seed: string, o: CrawlOptions, fetchPage: Fetcher, stop: () => boolean): Promise<CrawlResult> {
  const emails = new Set<string>()
  const visited = new Set<string>()
  let queue: string[] = [seed]
  let pages = 0
  for (let level = 0; level <= o.depth && queue.length && !stop(); level++) {
    const next: string[] = []
    for (const url of queue) {
      if (stop() || visited.has(url)) continue
      visited.add(url)
      if (pages > 0) await sleep(o.delayMs)
      let res: Awaited<ReturnType<Fetcher>> | null = null
      for (let attempt = 1; attempt <= 2; attempt++) {
        try { res = await fetchPage(url) } catch { res = null }
        if (res && (res.ok || (res.status >= 400 && res.status < 500))) break // 4xx no se reintenta
        if (attempt === 1) await sleep(1000)
      }
      if (!res || !res.ok) {
        if (url === seed) return { emails: [], pages, error: res ? `La página respondió ${res.status}` : 'No se pudo abrir la página' }
        continue
      }
      pages++
      for (const e of extractEmails(res.text)) emails.add(e)
      if (level < o.depth) next.push(...extractLinks(res.text, url, o.sameHost, o.maxLinks).filter((l) => !visited.has(l)))
    }
    queue = next
  }
  return { emails: [...emails], pages }
}

/** Normaliza lo que pega el usuario: agrega https://, quita repetidas y líneas vacías. */
export function normalizeUrls(input: string[]): string[] {
  const out = new Set<string>()
  for (const raw of input) {
    const t = raw.trim().replace(/^["']|["']$/g, '')
    if (!t) continue
    try {
      const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`)
      if (u.hostname.includes('.') || u.hostname === 'localhost') out.add(u.href)
    } catch { /* línea que no es URL */ }
  }
  return [...out]
}
