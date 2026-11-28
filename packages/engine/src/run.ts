// Corre una extracción de lista: extrae lo visible y carga más con auto-scroll, paginación o "ver más".
// Emite lotes de filas ya proyectadas a columnas. El estado (columnas, claves vistas, página) se puede
// reanudar después de una navegación completa: el background lo guarda y lo devuelve.

import type { Column, Item, ListTarget, LoadMore, Speed } from '@replica/shared'
import { resolveTarget, type Candidate } from './detect'
import { buildColumns, extractItem, project, rowHash } from './extract'

export interface RunState { columns: Column[]; considered: string[]; page: number }

export interface RunHooks {
  onBatch: (items: Item[], columns: Column[], page: number) => void | Promise<void>
  /** Se llama justo antes de un clic que puede recargar la página (paginación). */
  onBeforeNavigate?: (nextPage: number, state: RunState) => void | Promise<void>
  shouldStop: () => boolean
}

export interface RunResult { reason: string; page: number }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function waitFor(cond: () => boolean, timeout: number, stop: () => boolean): Promise<boolean> {
  const t0 = Date.now()
  while (Date.now() - t0 < timeout) {
    if (stop()) return false
    if (cond()) return true
    await sleep(200)
  }
  return cond()
}

function isDisabled(el: Element): boolean {
  return (el as HTMLButtonElement).disabled === true || el.getAttribute('aria-disabled') === 'true' ||
    /(^|\s)(disabled|is-disabled)(\s|$)/.test(el.getAttribute('class') ?? '')
}

function isVisible(el: Element): boolean {
  const r = el.getBoundingClientRect()
  const st = getComputedStyle(el)
  return r.width > 0 && r.height > 0 && st.display !== 'none' && st.visibility !== 'hidden'
}

function scrollableAncestor(el: Element): Element | null {
  for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
    const st = getComputedStyle(e)
    if (/(auto|scroll)/.test(st.overflowY) && e.scrollHeight > e.clientHeight + 4) return e
  }
  return null
}

/** Huella del contenido actual de la lista: si cambia, la página siguiente ya cargó. */
function fingerprint(target: ListTarget): string {
  const c = resolveTarget(target)
  if (!c) return ''
  return c.items.slice(0, 3).map((i) => (i.textContent ?? '').trim().slice(0, 80)).join('|') + ':' + c.items.length
}

export class ListRun {
  private seenEls = new WeakSet<Element>()
  private seenHashes = new Set<string>()
  private columns: Column[]
  private considered: Set<string>
  private page: number

  constructor(private target: ListTarget, private loadMore: LoadMore, private speed: Speed, private hooks: RunHooks, resume?: RunState) {
    this.columns = resume?.columns ?? []
    this.considered = new Set(resume?.considered ?? [])
    this.page = resume?.page ?? 1
  }

  state(): RunState { return { columns: this.columns, considered: [...this.considered], page: this.page } }

  /** Extrae los ítems nuevos que hay ahora en la página. Devuelve cuántos eran nuevos. */
  async collect(): Promise<number> {
    const cand: Candidate | null = resolveTarget(this.target)
    if (!cand) return 0
    const fresh: Item[] = []
    for (const el of cand.items) {
      if (this.seenEls.has(el)) continue
      this.seenEls.add(el)
      const rec = extractItem(el)
      if (!Object.keys(rec).length) continue
      const h = rowHash(rec)
      if (this.seenHashes.has(h)) continue
      this.seenHashes.add(h)
      fresh.push(rec)
    }
    if (!fresh.length) return 0
    const added = buildColumns(fresh, [], this.considered)
    for (const r of fresh) for (const k of Object.keys(r)) this.considered.add(k)
    if (added.length) {
      const names = new Set(this.columns.map((c) => c.name))
      for (const c of added) {
        let name = c.name, n = 2
        while (names.has(name)) name = `${c.name.replace(/ \d+$/, '')} ${n++}`
        names.add(name)
        this.columns.push({ ...c, name })
      }
    }
    const rows = fresh.map((r) => project(r, this.columns)).filter((r) => Object.keys(r).length)
    if (rows.length) await this.hooks.onBatch(rows, this.columns, this.page)
    return rows.length
  }

  async run(): Promise<RunResult> {
    const stop = this.hooks.shouldStop
    const { waitMs, idleRounds, changeTimeoutMs } = this.speed
    await this.collect()
    if (this.loadMore.kind === 'scroll') return this.runScroll(waitMs, idleRounds, stop)

    const selector = this.loadMore.selector
    let idle = 0
    for (let guard = 0; guard < 5000; guard++) {
      if (stop()) return { reason: 'Detenido', page: this.page }
      const btn = document.querySelector(selector)
      if (!btn || isDisabled(btn) || !isVisible(btn)) {
        return { reason: this.loadMore.kind === 'pagination' ? 'No hay más páginas' : 'No hay más elementos para cargar', page: this.page }
      }
      if (this.loadMore.kind === 'pagination') {
        const before = fingerprint(this.target)
        await this.hooks.onBeforeNavigate?.(this.page + 1, { ...this.state(), page: this.page + 1 })
        ;(btn as HTMLElement).click()
        const changed = await waitFor(() => fingerprint(this.target) !== before, changeTimeoutMs, stop)
        if (stop()) return { reason: 'Detenido', page: this.page }
        if (!changed) return { reason: 'La página no cambió después de hacer clic en Siguiente', page: this.page }
        this.page++
        this.seenEls = new WeakSet()
        await sleep(waitMs)
        await this.collect()
      } else {
        const countBefore = resolveTarget(this.target)?.items.length ?? 0
        btn.scrollIntoView({ block: 'center' })
        ;(btn as HTMLElement).click()
        await waitFor(() => (resolveTarget(this.target)?.items.length ?? 0) > countBefore, changeTimeoutMs, stop)
        await sleep(waitMs)
        const n = await this.collect()
        idle = n === 0 ? idle + 1 : 0
        if (idle >= Math.max(2, idleRounds - 1)) return { reason: 'Los clics ya no agregan elementos', page: this.page }
      }
    }
    return { reason: 'Límite de seguridad alcanzado', page: this.page }
  }

  private async runScroll(waitMs: number, idleRounds: number, stop: () => boolean): Promise<RunResult> {
    let idle = 0
    for (let guard = 0; guard < 20000; guard++) {
      if (stop()) return { reason: 'Detenido', page: this.page }
      const cand = resolveTarget(this.target)
      const last = cand?.items[cand.items.length - 1]
      const inner = cand ? scrollableAncestor(cand.container) : null
      if (inner) inner.scrollTop = inner.scrollHeight
      last?.scrollIntoView({ block: 'end' })
      const se = document.scrollingElement ?? document.documentElement
      window.scrollTo(0, se.scrollHeight)
      await sleep(waitMs)
      const n = await this.collect()
      idle = n === 0 ? idle + 1 : 0
      if (idle >= idleRounds) return { reason: 'Ya no aparecen elementos nuevos', page: this.page }
    }
    return { reason: 'Límite de seguridad alcanzado', page: this.page }
  }
}

/** Vista previa: lo que ya está en pantalla, sin cargar más. */
export function preview(cand: Candidate, max = 200): { columns: Column[]; rows: Item[] } {
  const recs = cand.items.slice(0, max).map(extractItem).filter((r) => Object.keys(r).length)
  const seen = new Set<string>()
  const uniq = recs.filter((r) => { const h = rowHash(r); if (seen.has(h)) return false; seen.add(h); return true })
  const columns = buildColumns(uniq)
  return { columns, rows: uniq.map((r) => project(r, columns)) }
}
