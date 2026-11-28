// Recolector de imágenes de una página. Se inyecta con chrome.scripting.executeScript({ func }),
// así que debe ser AUTOCONTENIDO: nada de imports ni variables de fuera de la función.

export interface FoundImage { url: string; alt: string }

export async function collectImages(autoScroll: boolean): Promise<FoundImage[]> {
  const found = new Map<string, string>()
  const abs = (u: string | null | undefined) => {
    if (!u) return ''
    const t = u.trim()
    if (!t || t.startsWith('data:') || t.startsWith('blob:')) return ''
    try { return new URL(t, location.href).href } catch { return '' }
  }
  const largest = (srcset: string | null) => {
    let best = '', bestW = -1
    for (const part of (srcset || '').split(',')) {
      const [u, d] = part.trim().split(/\s+/)
      const w = d ? parseFloat(d) * (d.endsWith('x') ? 1000 : 1) : 0
      if (u && w >= bestW) { best = u; bestW = w }
    }
    return best
  }
  const add = (u: string | null, alt = '') => { const a = abs(u); if (a && !found.has(a)) found.set(a, alt) }
  const scan = () => {
    for (const img of Array.from(document.images)) {
      const st = getComputedStyle(img)
      if (st.display === 'none' || st.visibility === 'hidden') continue
      const lazy = img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('data-original')
      const set = img.getAttribute('srcset') || img.getAttribute('data-srcset')
      add(largest(set) || lazy || img.currentSrc || img.getAttribute('src') || '', (img.alt || '').trim())
    }
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *')).slice(0, 8000)) {
      for (const pseudo of [null, '::before', '::after'] as const) {
        const bg = getComputedStyle(el, pseudo).backgroundImage
        if (!bg || bg === 'none') continue
        for (const m of bg.matchAll(/url\(["']?(.*?)["']?\)/g)) add(m[1] ?? '', el.getAttribute('aria-label') ?? '')
      }
    }
    for (const v of Array.from(document.querySelectorAll('video[poster]'))) add(v.getAttribute('poster'))
  }

  scan()
  if (autoScroll) {
    const se = document.scrollingElement || document.documentElement
    const start = se.scrollTop
    let lastH = 0
    for (let i = 0; i < 40; i++) {
      se.scrollTop += innerHeight * 0.9
      await new Promise((r) => setTimeout(r, 500))
      scan() // en páginas virtualizadas las imágenes de arriba desaparecen: se recogen en cada paso
      const atEnd = se.scrollTop + innerHeight >= se.scrollHeight - 4
      if (atEnd && se.scrollHeight === lastH) break
      lastH = se.scrollHeight
    }
    se.scrollTop = start
  }
  return Array.from(found, ([url, alt]) => ({ url, alt }))
}
