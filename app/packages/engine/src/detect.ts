// Detección de listas: a partir del elemento bajo el cursor, encuentra el contenedor cuyos
// hijos directos se repiten (≥3 con la misma "firma"). Sin dependencias: corre en la
// extensión y, más adelante, inyectado por Playwright en el worker cloud.

import type { ListTarget } from '@replica/shared'

const MIN_ITEMS = 3
const MAX_DEPTH = 14

/** Clases que cambian entre elementos o entre builds (hashes, estados) no sirven para comparar. */
function stableClasses(el: Element): string[] {
  return Array.from(el.classList)
    .filter((c) => c.length < 40 && !/\d{3,}/.test(c) && !/^(is-|has-)?(active|selected|hover|focus|odd|even|first|last|current|open)$/i.test(c))
    .sort()
}

/** Firma de un elemento: tag + clases estables. Dos ítems de la misma lista comparten firma. */
export function signature(el: Element): string {
  const cls = stableClasses(el)
  return el.tagName.toLowerCase() + (cls.length ? '.' + cls.join('.') : '')
}

/** Coincide si el tag es igual y comparten al menos la mitad de las clases (tolera "card card--sale"). */
export function matchesSignature(el: Element, sig: string): boolean {
  const [tag, ...cls] = sig.split('.')
  if (el.tagName.toLowerCase() !== tag) return false
  if (cls.length === 0) return true
  const mine = new Set(stableClasses(el))
  const shared = cls.filter((c) => mine.has(c)).length
  return shared >= Math.ceil(cls.length / 2)
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'LINK', 'META', 'BR', 'HR'])

function visible(el: Element): boolean {
  const r = (el as HTMLElement).getBoundingClientRect?.()
  if (!r) return true
  if (r.width === 0 && r.height === 0) return false
  const st = getComputedStyle(el)
  return st.display !== 'none' && st.visibility !== 'hidden'
}

export function itemsOf(container: Element, sig: string): Element[] {
  return Array.from(container.children).filter((c) => !SKIP_TAGS.has(c.tagName) && matchesSignature(c, sig))
}

export interface Candidate { container: Element; signature: string; items: Element[] }

/** Contenido "real": un ítem con algo de texto, un link o una imagen. */
function hasContent(el: Element): boolean {
  return (el.textContent ?? '').trim().length > 0 || !!el.querySelector('a[href],img,picture,[style*="background"]')
}

/**
 * Sube desde `start` y en cada nivel cuenta cuántos hermanos comparten firma con el hijo del camino.
 * Devuelve los candidatos de mejor a peor. El primero es la "detección inteligente".
 */
export function listCandidates(start: Element): Candidate[] {
  const out: Candidate[] = []
  let child: Element | null = start
  let parent: Element | null = start.parentElement
  for (let depth = 0; parent && child && depth < MAX_DEPTH; depth++) {
    if (parent === document.body || parent === document.documentElement) break
    const sig = signature(child)
    const items = itemsOf(parent, sig).filter(hasContent)
    if (items.length >= MIN_ITEMS && items.some(visible)) out.push({ container: parent, signature: sig, items })
    child = parent
    parent = parent.parentElement
  }
  // Más ítems primero; a igualdad, el más externo (ítems más ricos).
  return out.sort((a, b) => b.items.length - a.items.length || depthOf(a.container) - depthOf(b.container))
}

function depthOf(el: Element): number {
  let d = 0
  for (let e: Element | null = el; e; e = e.parentElement) d++
  return d
}

export function detectList(start: Element): Candidate | null {
  return listCandidates(start)[0] ?? null
}

// ── Selectores estables ───────────────────────────────────

const cssEscape = (s: string) => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(s) : s.replace(/[^\w-]/g, '\\$&'))

function isUnique(sel: string, el: Element): boolean {
  try {
    const found = document.querySelectorAll(sel)
    return found.length === 1 && found[0] === el
  } catch { return false }
}

/** Selector único y lo más corto posible: id → atributos útiles → camino con :nth-of-type. */
export function uniqueSelector(el: Element): string {
  if (el.id && !/\d{4,}/.test(el.id)) {
    const s = '#' + cssEscape(el.id)
    if (isUnique(s, el)) return s
  }
  for (const attr of ['data-testid', 'data-test', 'aria-label', 'rel', 'name']) {
    const v = el.getAttribute(attr)
    if (v && v.length < 60) {
      const s = `${el.tagName.toLowerCase()}[${attr}="${v.replace(/"/g, '\\"')}"]`
      if (isUnique(s, el)) return s
    }
  }
  const parts: string[] = []
  for (let e: Element | null = el; e && e !== document.documentElement; e = e.parentElement) {
    if (e.id && !/\d{4,}/.test(e.id)) { parts.unshift('#' + cssEscape(e.id)); break }
    const tag = e.tagName.toLowerCase()
    const cls = stableClasses(e).slice(0, 2).map((c) => '.' + cssEscape(c)).join('')
    const parent: Element | null = e.parentElement
    let part = tag + cls
    if (parent) {
      const same = Array.from(parent.children).filter((c) => c.tagName === e!.tagName)
      if (same.length > 1) part = `${tag}${cls}:nth-of-type(${same.indexOf(e) + 1})`
    }
    parts.unshift(part)
    const sel = parts.join(' > ')
    if (isUnique(sel, el)) return sel
  }
  return parts.join(' > ')
}

/**
 * Selectores para volver a encontrar un dato en otras páginas con la misma plantilla, del más preciso al más flexible:
 * el único de esta página, el camino de hasta 3 niveles con sus clases, y el elemento solo si tiene clase.
 * Los índices (:nth-of-type) del primero pueden no servir en otra página; por eso hay respaldos.
 */
export function fieldSelectors(el: Element): string[] {
  const part = (e: Element) => e.tagName.toLowerCase() + stableClasses(e).slice(0, 2).map((c) => '.' + cssEscape(c)).join('')
  const chain: string[] = []
  for (let e: Element | null = el, i = 0; e && e !== document.body && i < 3; e = e.parentElement, i++) chain.unshift(part(e))
  const own = part(el)
  return [...new Set([uniqueSelector(el), chain.join(' '), own.includes('.') ? own : ''].filter(Boolean))]
}

export function toTarget(c: Candidate): ListTarget {
  return { containerSelector: uniqueSelector(c.container), itemSignature: c.signature, count: c.items.length }
}

/** Vuelve a encontrar la lista (por ejemplo, después de pasar de página). */
export function resolveTarget(t: ListTarget): Candidate | null {
  let container: Element | null = null
  try { container = document.querySelector(t.containerSelector) } catch { /* selector inválido en esta página */ }
  if (container) {
    const items = itemsOf(container, t.itemSignature)
    if (items.length) return { container, signature: t.itemSignature, items }
  }
  // Plan B: el contenedor con más hijos que coinciden con la firma.
  let best: Candidate | null = null
  const tag = t.itemSignature.split('.')[0] ?? '*'
  for (const el of Array.from(document.querySelectorAll(tag))) {
    const p = el.parentElement
    if (!p || (best && best.container === p)) continue
    const items = itemsOf(p, t.itemSignature)
    if (items.length >= MIN_ITEMS && (!best || items.length > best.items.length)) best = { container: p, signature: t.itemSignature, items }
  }
  return best
}

/** El elemento "clicable" más cercano: para elegir el botón Siguiente o Ver más. */
export function clickableAncestor(el: Element): Element | null {
  return el.closest('a[href],button,[role="button"],input[type="button"],input[type="submit"],[onclick],[tabindex]')
}
