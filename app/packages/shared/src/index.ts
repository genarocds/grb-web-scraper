// Tipos compartidos entre la extensión, el motor y (más adelante) el worker cloud.

export const COLUMN_TYPES = ['text', 'number', 'price', 'date', 'link', 'image', 'email', 'phone', 'address', 'metadata'] as const
export type ColumnType = (typeof COLUMN_TYPES)[number]

export const TYPE_LABEL: Record<ColumnType, string> = {
  text: 'Texto', number: 'Número', price: 'Precio', date: 'Fecha', link: 'Link',
  image: 'Imagen', email: 'Email', phone: 'Teléfono', address: 'Dirección', metadata: 'Metadata',
}

export interface Column { key: string; name: string; type: ColumnType }
export type Item = Record<string, string>

export type LoadMore =
  | { kind: 'scroll' }
  | { kind: 'pagination'; selector: string; label?: string }
  | { kind: 'loadmore'; selector: string; label?: string }

export type SpeedPreset = 'slow' | 'normal' | 'fast'
export interface Speed {
  preset: SpeedPreset | 'custom'
  /** espera después de cada scroll o clic, en ms */
  waitMs: number
  /** cuántas rondas sin elementos nuevos antes de parar */
  idleRounds: number
  /** tiempo máximo esperando que cambie la página tras un clic, en ms */
  changeTimeoutMs: number
}
export const SPEEDS: Record<SpeedPreset, Speed> = {
  slow: { preset: 'slow', waitMs: 2500, idleRounds: 4, changeTimeoutMs: 15000 },
  normal: { preset: 'normal', waitMs: 1200, idleRounds: 3, changeTimeoutMs: 10000 },
  fast: { preset: 'fast', waitMs: 600, idleRounds: 3, changeTimeoutMs: 8000 },
}

/** Descripción serializable de la lista elegida, suficiente para volver a encontrarla tras una navegación. */
export interface ListTarget {
  containerSelector: string
  itemSignature: string
  count: number
}

export interface PickResult {
  target: ListTarget
  columns: Column[]
  preview: Item[]
  url: string
  title: string
  favicon?: string
}

export interface JobConfig {
  jobId: string
  tableId: string
  tabId: number
  target: ListTarget
  loadMore: LoadMore
  speed: Speed
}

/** Estado para reanudar una extracción después de que la página navegó (paginación con recarga). */
export interface ResumeState { columns: Column[]; considered: string[]; page: number }

/** Un dato que se saca de cada página: dónde está (selectores, del más preciso al más flexible) y qué se lee de él. */
export type FieldAttr = 'text' | 'href' | 'src'
export interface PageField { key: string; name: string; selectors: string[]; attr: FieldAttr }
export interface PageOptions {
  /** pestañas abiertas a la vez */
  concurrency: number
  /** espera entre una página y la siguiente de la misma pestaña, en ms */
  delayMs: number
  /** espera máxima a que cargue la página, en ms */
  timeoutMs: number
  /** espera extra a que aparezcan los campos (páginas que pintan con JS), en ms */
  settleMs: number
  /** reintentos por página, con espera creciente; un 404 no se reintenta */
  retries: number
}

export type JobStatus = 'idle' | 'picking' | 'preview' | 'running' | 'stopping' | 'done' | 'stopped' | 'error'
export interface JobState {
  status: JobStatus
  kind?: 'list' | 'emails' | 'pages'
  /** emails y páginas: cuántas URLs hay en total */
  total?: number
  jobId?: string
  tableId?: string
  tabId?: number
  rows: number
  pages: number
  startedAt?: number
  finishedAt?: number
  error?: string
  /** motivo por el que terminó: fin del contenido, sin botón siguiente, detenido… */
  endReason?: string
}

// ── Mensajes ─────────────────────────────────────────────
export type ToBackground =
  | { type: 'pick:start'; tabId: number; mode: 'list' | 'button' | 'field' }
  | { type: 'pick:cancel'; tabId: number }
  | { type: 'job:start'; tabId: number; tableId: string; target: ListTarget; loadMore: LoadMore; speed: Speed }
  | { type: 'job:stop' }
  | { type: 'job:get' }
  | { type: 'table:open'; tableId?: string }
  | { type: 'images:scan'; tabId: number; autoScroll: boolean }
  | { type: 'images:download'; folder: string; items: { url: string; name: string }[] }
  | { type: 'images:cancel' }
  | { type: 'emails:start'; name: string; urls: string[]; options: { depth: number; maxLinks: number; sameHost: boolean; delayMs: number } }
  | { type: 'pages:start'; name: string; urls: string[]; fields: PageField[]; options: PageOptions }
  // desde el content script
  | { type: 'cs:picked'; result: PickResult }
  | { type: 'cs:buttonPicked'; selector: string; label: string }
  | { type: 'cs:fieldPicked'; selectors: string[]; tag: string; sample: string; attr: FieldAttr }
  | { type: 'cs:pickCancelled' }
  | { type: 'cs:rows'; jobId: string; items: Item[]; columns: Column[]; page: number }
  | { type: 'cs:done'; jobId: string; reason: string }
  | { type: 'cs:error'; jobId: string; error: string }
  | { type: 'cs:navigating'; jobId: string; page: number; state: ResumeState }

export type ToContent =
  | { type: 'pick'; mode: 'list' | 'button' | 'field' }
  | { type: 'pick:cancel' }
  | { type: 'run'; job: JobConfig; resume?: ResumeState }
  | { type: 'stop' }

/** Mensajes que el background difunde a la UI (side panel, Data Table). */
export type Broadcast =
  | { type: 'ui:job'; state: JobState }
  | { type: 'ui:picked'; tableId: string; result: PickResult }
  | { type: 'ui:buttonPicked'; selector: string; label: string }
  | { type: 'ui:fieldPicked'; selectors: string[]; tag: string; sample: string; attr: FieldAttr }
  | { type: 'ui:pickCancelled' }
  | { type: 'ui:images'; state: DownloadState }

export interface DownloadState { status: 'idle' | 'running' | 'done' | 'cancelled'; total: number; done: number; failed: number; folder?: string }

export const BLOCKED_HOSTS = [/(^|\.)linkedin\.com$/i]

export function pageSupport(url?: string): { ok: true } | { ok: false; reason: string } {
  if (!url) return { ok: false, reason: 'No hay una página activa.' }
  let u: URL
  try { u = new URL(url) } catch { return { ok: false, reason: 'No hay una página activa.' } }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, reason: 'Esta página es del navegador y no se puede leer.' }
  if (u.hostname === 'chromewebstore.google.com' || u.hostname === 'chrome.google.com') return { ok: false, reason: 'Chrome no permite que las extensiones lean la tienda.' }
  if (BLOCKED_HOSTS.some((r) => r.test(u.hostname))) return { ok: false, reason: 'LinkedIn no está soportado.' }
  return { ok: true }
}
