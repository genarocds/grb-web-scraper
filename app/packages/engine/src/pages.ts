// Lectura de campos en una página ya abierta (Páginas). Se inyecta con scripting.executeScript, así que
// readFields debe ser autocontenida: sin imports ni variables de afuera.

import type { FieldAttr } from '@replica/shared'

export interface FieldSpec { selectors: string[]; attr: FieldAttr }
export interface PageRead { status: number; values: string[] }

/**
 * Lee el primer elemento que coincide con cada campo (probando sus selectores en orden).
 * Espera hasta settleMs a que aparezcan los que faltan: hay páginas que pintan el contenido con JS.
 * status es el código HTTP de la navegación (0 si el navegador no lo da).
 */
export async function readFields(specs: FieldSpec[], settleMs: number): Promise<PageRead> {
  const abs = (u: string | null | undefined) => {
    const t = (u ?? '').trim()
    if (!t || t.startsWith('data:') || t.startsWith('javascript:') || t === '#') return ''
    try { return new URL(t, location.href).href } catch { return '' }
  }
  const read = (s: FieldSpec): string => {
    let el: Element | null = null
    for (const sel of s.selectors) {
      try { el = document.querySelector(sel) } catch { el = null }
      if (el) break
    }
    if (!el) return ''
    if (s.attr === 'text') return (el.textContent ?? '').replace(/\s+/g, ' ').trim()
    if (s.attr === 'href') return abs((el.closest('a') ?? el.querySelector('a'))?.getAttribute('href'))
    const img = el.tagName === 'IMG' ? (el as HTMLImageElement) : el.querySelector('img')
    if (img) return abs(img.currentSrc || img.getAttribute('src') || img.getAttribute('data-src'))
    const m = getComputedStyle(el).backgroundImage.match(/url\(["']?(.*?)["']?\)/)
    return m ? abs(m[1]) : ''
  }
  const t0 = Date.now()
  let values = specs.map(read)
  while (values.some((v) => !v) && Date.now() - t0 < settleMs) {
    await new Promise((r) => setTimeout(r, 250))
    values = specs.map(read)
  }
  const nav = performance.getEntriesByType('navigation')[0] as unknown as { responseStatus?: number } | undefined
  return { status: nav?.responseStatus ?? 0, values }
}
