// Content script inyectado bajo demanda (no corre en todas las páginas).
// 1) Selector visual de listas y de botones (Siguiente / Ver más), dentro de un Shadow DOM propio.
// 2) Corre la extracción con el motor y manda las filas al background por lotes.

import { clickableAncestor, fieldSelectors, listCandidates, preview, toTarget, uniqueSelector, ListRun, type Candidate } from '@replica/engine'
import type { ToBackground, ToContent, PickResult } from '@replica/shared'
import tokensCss from '../../../../design/tokens-css'

declare global { interface Window { __replicaPicker?: boolean } }

export default defineContentScript({
  registration: 'runtime',
  main() {
    if (window.__replicaPicker) return
    window.__replicaPicker = true

    const send = (m: ToBackground) => browser.runtime.sendMessage(m).catch(() => {})
    let picker: Picker | null = null
    let run: { stop: boolean } | null = null
    let keepAlive: ReturnType<typeof browser.runtime.connect> | null = null

    browser.runtime.onMessage.addListener((msg: ToContent | { type: 'ping' }, _sender, reply) => {
      if (msg.type === 'ping') { reply({ alive: true, running: !!run }); return true }
      if (msg.type === 'pick') { picker?.destroy(); picker = new Picker(msg.mode, send, () => (picker = null)); return }
      if (msg.type === 'pick:cancel') { picker?.destroy(); picker = null; return }
      if (msg.type === 'stop') { if (run) run.stop = true; return }
      if (msg.type === 'run') {
        if (run) return
        const { job, resume } = msg
        const flag = { stop: false }
        run = flag
        keepAlive = browser.runtime.connect({ name: 'job-keepalive' })
        const r = new ListRun(job.target, job.loadMore, job.speed, {
          shouldStop: () => flag.stop,
          onBatch: (items, columns, page) => send({ type: 'cs:rows', jobId: job.jobId, items, columns, page }),
          // storage.session no está disponible en content scripts: el background guarda el estado.
          onBeforeNavigate: (page, state) => send({ type: 'cs:navigating', jobId: job.jobId, page, state }),
        }, resume)
        r.run()
          .then((res) => send({ type: 'cs:done', jobId: job.jobId, reason: res.reason }))
          .catch((e) => send({ type: 'cs:error', jobId: job.jobId, error: String(e?.message ?? e) }))
          .finally(() => { run = null; keepAlive?.disconnect(); keepAlive = null })
      }
    })
  },
})

// ── Selector visual ─────────────────────────────────────────

type Send = (m: ToBackground) => void

class Picker {
  private host = document.createElement('replica-picker')
  private root = this.host.attachShadow({ mode: 'closed' })
  private box = document.createElement('div')
  private label = document.createElement('div')
  private hint = document.createElement('div')
  private items: HTMLDivElement[] = []
  private candidates: Candidate[] = []
  private level = 0
  private current: Element | null = null
  private lastTarget: Element | null = null
  private raf = 0

  constructor(private mode: 'list' | 'button' | 'field', private send: Send, private onEnd: () => void) {
    const css = tokensCss.replace(/:root(\[data-theme="dark"\])?/g, ':host')
    const style = document.createElement('style')
    style.textContent = `${css}
      :host { all: initial; position: fixed; inset: 0; pointer-events: none; z-index: var(--z-picker); font-family: var(--font-sans); }
      .box { position: fixed; border-radius: var(--radius-xs); box-shadow: var(--shadow-picker); background: var(--color-picker-fill); transition: all var(--duration-fast) var(--ease-out); display: none; }
      .item { position: fixed; outline: 1px dashed var(--color-picker); outline-offset: -1px; border-radius: 2px; }
      .label { position: fixed; display: none; background: var(--color-picker-label); color: var(--color-on-picker-label); font-size: var(--text-xs); line-height: var(--text-xs--line-height); font-weight: 600; padding: 4px 8px; border-radius: var(--radius-xs); white-space: nowrap; box-shadow: var(--shadow-pop); }
      .hint { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); background: var(--color-picker-label); color: var(--color-on-picker-label); font-size: var(--text-sm); line-height: var(--text-sm--line-height); padding: 8px 14px; border-radius: var(--radius-pill); box-shadow: var(--shadow-pop); }
      .hint kbd { font-family: var(--font-mono); background: color-mix(in oklab, var(--color-on-picker-label) 14%, transparent); border-radius: 4px; padding: 0 5px; margin: 0 2px; }`
    this.box.className = 'box'
    this.label.className = 'label'
    this.hint.className = 'hint'
    this.hint.setAttribute('role', 'status')
    this.hint.innerHTML = mode === 'list'
      ? 'Pasa el mouse sobre una lista y haz <b>clic</b> · <kbd>↑</kbd><kbd>↓</kbd> cambia el nivel · <kbd>Esc</kbd> cancela'
      : mode === 'field' ? 'Haz <b>clic</b> en el dato que quieres sacar de cada página · <kbd>Esc</kbd> cancela'
      : 'Haz <b>clic</b> en el botón que carga más (Siguiente o Ver más) · <kbd>Esc</kbd> cancela'
    this.root.append(style, this.box, this.label, this.hint)
    document.documentElement.appendChild(this.host)
    addEventListener('mousemove', this.onMove, true)
    for (const ev of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'auxclick', 'dblclick'] as const) addEventListener(ev, this.onBlock, true)
    addEventListener('keydown', this.onKey, true)
    addEventListener('scroll', this.onScroll, true)
  }

  destroy() {
    removeEventListener('mousemove', this.onMove, true)
    for (const ev of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'auxclick', 'dblclick'] as const) removeEventListener(ev, this.onBlock, true)
    removeEventListener('keydown', this.onKey, true)
    removeEventListener('scroll', this.onScroll, true)
    cancelAnimationFrame(this.raf)
    this.host.remove()
    this.onEnd()
  }

  private onMove = (e: MouseEvent) => {
    const t = e.target as Element
    if (!t || t === this.host || t === this.lastTarget) return
    this.lastTarget = t
    if (this.mode === 'list') {
      this.candidates = listCandidates(t)
      this.level = 0
    } else if (this.mode === 'field') {
      this.current = t
    } else {
      this.current = clickableAncestor(t)
    }
    this.draw()
  }

  private onScroll = () => { cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this.draw()) }

  private onBlock = (e: Event) => {
    if (e.composedPath().includes(this.host)) return
    e.preventDefault()
    e.stopPropagation()
    e.stopImmediatePropagation()
    if (e.type === 'click') this.confirm()
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.send({ type: 'cs:pickCancelled' }); this.destroy(); return }
    if (this.mode !== 'list' || !this.candidates.length) {
      if (e.key === 'Enter' && this.current) { e.preventDefault(); this.confirm() }
      return
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault(); e.stopPropagation()
      const n = this.candidates.length
      this.level = (this.level + (e.key === 'ArrowUp' ? 1 : n - 1)) % n
      this.draw()
    } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); this.confirm() }
  }

  private place(el: HTMLElement, r: DOMRect) {
    Object.assign(el.style, { display: 'block', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` })
  }

  private draw() {
    for (const i of this.items) i.remove()
    this.items = []
    if (this.mode === 'list') {
      const c = this.candidates[this.level]
      if (!c) { this.box.style.display = 'none'; this.label.style.display = 'none'; return }
      const r = c.container.getBoundingClientRect()
      this.place(this.box, r)
      for (const it of c.items.slice(0, 80)) {
        const ir = it.getBoundingClientRect()
        if (ir.bottom < 0 || ir.top > innerHeight) continue
        const d = document.createElement('div')
        d.className = 'item'
        this.place(d, ir)
        this.root.appendChild(d)
        this.items.push(d)
      }
      const extra = this.candidates.length > 1 ? ` · nivel ${this.level + 1}/${this.candidates.length}` : ''
      this.label.textContent = `Lista con ${c.items.length} elementos${extra}`
    } else {
      if (!this.current) { this.box.style.display = 'none'; this.label.style.display = 'none'; return }
      this.place(this.box, this.current.getBoundingClientRect())
      this.label.textContent = this.mode === 'field' ? `<${this.current.tagName.toLowerCase()}> ${fieldSample(this.current).slice(0, 30)}` : buttonLabel(this.current) || 'Botón'
    }
    const br = this.box.getBoundingClientRect()
    Object.assign(this.label.style, { display: 'block', left: `${Math.max(4, br.left)}px`, top: `${br.top > 30 ? br.top - 26 : br.bottom + 4}px` })
  }

  private confirm() {
    if (this.mode === 'list') {
      const c = this.candidates[this.level]
      if (!c) return
      const pv = preview(c)
      const result: PickResult = {
        target: toTarget(c), columns: pv.columns, preview: pv.rows,
        url: location.href, title: document.title, favicon: faviconUrl(),
      }
      this.send({ type: 'cs:picked', result })
    } else if (this.mode === 'field') {
      if (!this.current) return
      const el = this.current
      const tag = el.tagName.toLowerCase()
      this.send({ type: 'cs:fieldPicked', selectors: fieldSelectors(el), tag, sample: fieldSample(el), attr: tag === 'img' ? 'src' : 'text' })
    } else {
      if (!this.current) return
      this.send({ type: 'cs:buttonPicked', selector: uniqueSelector(this.current), label: buttonLabel(this.current) })
    }
    this.destroy()
  }
}

function buttonLabel(el: Element): string {
  return (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 40)
}

/** Lo que se vería como valor del campo: la imagen si es una imagen, si no el texto. */
function fieldSample(el: Element): string {
  if (el.tagName === 'IMG') return (el as HTMLImageElement).currentSrc || el.getAttribute('src') || ''
  return (el.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function faviconUrl(): string | undefined {
  const l = document.querySelector<HTMLLinkElement>('link[rel~="icon"]')
  try { return new URL(l?.getAttribute('href') || '/favicon.ico', location.href).href } catch { return undefined }
}
