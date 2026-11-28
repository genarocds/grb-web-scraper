import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Tooltip } from 'radix-ui'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft, Check, ChevronsDown, Columns3, FileText, History, Image, List, Mail, MousePointerClick, MousePointer2,
  Network, Pencil, Play, RotateCcw, Settings, Share2, ShoppingBag, Square, Table2, Zap,
} from 'lucide-react'
import { Badge, Banner, Button, EmptyState, IconButton, Segmented, SliderField, ToolCard, type Cat } from '@replica/ui'
import { pageSupport, SPEEDS, type Broadcast, type JobState, type LoadMore, type PickResult, type Speed, type SpeedPreset, type ToBackground } from '@replica/shared'
import { APP_NAME, APP_TAGLINE } from '../../lib/brand'
import { db } from '../../lib/db'
import { ImageTool } from './ImageTool'
import { EmailTool } from './EmailTool'
import { PagesTool } from './PagesTool'

const send = <T = unknown,>(m: ToBackground) => browser.runtime.sendMessage(m) as Promise<T>

// ── Hooks ────────────────────────────────────────────────

function useActiveTab() {
  const forced = Number(new URLSearchParams(location.search).get('tab')) || null
  const [tab, setTab] = useState<{ id: number; url?: string; title?: string } | null>(null)
  useEffect(() => {
    const load = async () => {
      if (forced) { const t = await browser.tabs.get(forced).catch(() => null); if (t?.id) setTab({ id: t.id, url: t.url, title: t.title }); return }
      const [t] = await browser.tabs.query({ active: true, lastFocusedWindow: true })
      if (t?.id && !t.url?.startsWith(browser.runtime.getURL(''))) setTab({ id: t.id, url: t.url, title: t.title })
    }
    load()
    const onAct = () => load()
    const onUpd = (_id: number, info: { url?: string; status?: string }) => { if (info.url || info.status === 'complete') load() }
    browser.tabs.onActivated.addListener(onAct)
    browser.tabs.onUpdated.addListener(onUpd)
    return () => { browser.tabs.onActivated.removeListener(onAct); browser.tabs.onUpdated.removeListener(onUpd) }
  }, [forced])
  return tab
}

function useBroadcast(fn: (m: Broadcast) => void) {
  useEffect(() => {
    const l = (m: unknown) => { fn(m as Broadcast) }
    browser.runtime.onMessage.addListener(l)
    return () => browser.runtime.onMessage.removeListener(l)
  }, [fn])
}

function useJob() {
  const [job, setJob] = useState<JobState>({ status: 'idle', rows: 0, pages: 0 })
  useEffect(() => { send<JobState>({ type: 'job:get' }).then((j) => j && setJob(j)) }, [])
  useBroadcast(useMemo(() => (m: Broadcast) => { if (m.type === 'ui:job') setJob(m.state) }, []))
  return job
}

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { if (!active) return; const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i) }, [active])
  return now
}

// ── App ──────────────────────────────────────────────────

type Screen = 'home' | 'list' | 'pages' | 'images' | 'emails' | 'history' | 'settings' | { stub: string }

export default function App() {
  const tab = useActiveTab()
  const job = useJob()
  const [screen, setScreen] = useState<Screen>('home')
  // Si hay una extracción en curso o una vista previa, el panel abre directamente la herramienta de listas.
  useEffect(() => { if (['picking', 'preview', 'running', 'stopping'].includes(job.status)) setScreen(job.kind === 'emails' ? 'emails' : job.kind === 'pages' ? 'pages' : 'list') }, [job.status === 'idle'])

  return (
    <Tooltip.Provider delayDuration={300}>
      <div className="flex h-full min-w-[var(--size-sidepanel-min)] flex-col bg-bg text-default">
        <header className="flex h-[var(--size-toolbar)] shrink-0 items-center gap-1 border-b border-border px-3">
          {screen !== 'home' && (
            <IconButton label="Volver al inicio" size="sm" onClick={() => setScreen('home')}><ArrowLeft className="size-4" /></IconButton>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold">{APP_NAME}</p>
          </div>
          <IconButton label="Historial" size="sm" onClick={() => setScreen('history')}><History className="size-4" /></IconButton>
          <IconButton label="Abrir datos" size="sm" onClick={() => send({ type: 'table:open' })}><Table2 className="size-4" /></IconButton>
          <IconButton label="Ajustes" size="sm" onClick={() => setScreen('settings')}><Settings className="size-4" /></IconButton>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto">
          {screen === 'home' && <Home tabUrl={tab?.url} onOpen={(s) => setScreen(s)} />}
          {screen === 'list' && <ListTool tab={tab} job={job} />}
          {screen === 'images' && <ImageTool tab={tab} />}
          {screen === 'emails' && <EmailTool job={job} />}
          {screen === 'pages' && <PagesTool tab={tab} job={job} />}
          {screen === 'history' && <HistoryScreen />}
          {screen === 'settings' && <Stub title="Ajustes" body="Retención de tablas, licencia y soporte llegan en el próximo bloque." />}
          {typeof screen === 'object' && <Stub title={screen.stub} body="Esta herramienta llega en un próximo bloque. Por ahora, usa Lista." />}
        </main>
      </div>
    </Tooltip.Provider>
  )
}

// ── S01 Home ─────────────────────────────────────────────

const TOOLS: { cat: Cat; title: string; body: string; icon: ReactNode; screen: Screen; soon?: boolean }[] = [
  { cat: 'list', title: 'Lista', body: 'Convierte listas, tablas y resultados con varias páginas en filas', icon: <List className="size-5" />, screen: 'list' },
  { cat: 'page', title: 'Páginas', body: 'Saca los mismos campos de muchas URLs', icon: <Columns3 className="size-5" />, screen: 'pages' },
  { cat: 'image', title: 'Imágenes', body: 'Descarga en lote las imágenes de la página', icon: <Image className="size-5" />, screen: 'images' },
  { cat: 'email', title: 'Emails', body: 'Busca correos en uno o varios sitios', icon: <Mail className="size-5" />, screen: 'emails' },
  { cat: 'shopify', title: 'Catálogo', body: 'Exporta el catálogo de una tienda', icon: <ShoppingBag className="size-5" />, screen: { stub: 'Catálogo' }, soon: true },
  { cat: 'social', title: 'Redes', body: 'Encuentra los perfiles sociales de cada sitio', icon: <Share2 className="size-5" />, screen: { stub: 'Redes' }, soon: true },
  { cat: 'text', title: 'Texto', body: 'Saca el texto limpio de la página', icon: <FileText className="size-5" />, screen: { stub: 'Texto' }, soon: true },
  { cat: 'text', title: 'Sitemap', body: 'Elige secciones del sitio desde su sitemap', icon: <Network className="size-5" />, screen: { stub: 'Sitemap' }, soon: true },
]

function Home({ tabUrl, onOpen }: { tabUrl?: string; onOpen: (s: Screen) => void }) {
  const sup = pageSupport(tabUrl)
  return (
    <div className="flex flex-col gap-3 p-3">
      <p className="text-sm text-muted">{APP_TAGLINE}</p>
      {!sup.ok && <Banner tone="warning" title="Esta página no se puede leer">{sup.reason} Abre otra página para empezar.</Banner>}
      <p className="flex items-center gap-1.5 text-sm font-semibold"><Zap aria-hidden className="size-4 text-muted" />Herramientas</p>
      <div className="flex flex-col gap-2">
        {TOOLS.map((t) => (
          <ToolCard key={t.title} cat={t.cat} icon={t.icon} title={t.title} body={t.body} onClick={() => onOpen(t.screen)}
            badge={t.soon ? <Badge>Pronto</Badge> : undefined} />
        ))}
      </div>
    </div>
  )
}

// ── S02/S03/S04 Lista ────────────────────────────────────

function ListTool({ tab, job }: { tab: { id: number; url?: string } | null; job: JobState }) {
  const [picked, setPicked] = useState<{ tableId: string; result: PickResult } | null>(null)
  const [mode, setMode] = useState<LoadMore['kind']>('scroll')
  const [button, setButton] = useState<{ selector: string; label: string } | null>(null)
  const [choosingButton, setChoosingButton] = useState(false)
  const [preset, setPreset] = useState<SpeedPreset>('normal')
  const [custom, setCustom] = useState<Speed | null>(null)
  const [editSpeed, setEditSpeed] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    browser.storage.session.get('lastPick').then((s) => { if (s.lastPick && job.status !== 'idle') setPicked(s.lastPick as typeof picked) })
  }, [])

  useBroadcast(useMemo(() => (m: Broadcast) => {
    if (m.type === 'ui:picked') { setPicked({ tableId: m.tableId, result: m.result }); setButton(null); browser.storage.session.set({ lastPick: { tableId: m.tableId, result: m.result } }) }
    if (m.type === 'ui:buttonPicked') { setButton({ selector: m.selector, label: m.label }); setChoosingButton(false) }
    if (m.type === 'ui:pickCancelled') setChoosingButton(false)
  }, []))

  const sup = pageSupport(tab?.url)
  const speed: Speed = custom ?? SPEEDS[preset]

  const pick = async (pickMode: 'list' | 'button') => {
    if (!tab) return
    setError(null)
    const r = await send<{ ok: boolean; reason?: string }>({ type: 'pick:start', tabId: tab.id, mode: pickMode })
    if (!r?.ok) { setError(r?.reason ?? 'No se pudo iniciar el selector.'); return }
    if (pickMode === 'button') setChoosingButton(true)
    else { setPicked(null); setButton(null) }
  }

  const start = async () => {
    if (!tab || !picked) return
    const loadMore: LoadMore = mode === 'scroll' ? { kind: 'scroll' } : { kind: mode, selector: button!.selector, label: button!.label }
    const r = await send<{ ok: boolean; reason?: string }>({ type: 'job:start', tabId: picked ? (job.tabId ?? tab.id) : tab.id, tableId: picked.tableId, target: picked.result.target, loadMore, speed })
    if (!r?.ok) setError(r?.reason ?? 'No se pudo iniciar.')
  }

  const reset = () => { setPicked(null); setButton(null); setMode('scroll'); browser.storage.session.remove('lastPick') }

  if ((job.kind ?? 'list') === 'list' && (job.status === 'running' || job.status === 'stopping' || ((job.status === 'done' || job.status === 'stopped' || job.status === 'error') && picked))) {
    return <Progress job={job} onNew={() => { reset(); send({ type: 'job:get' }) }} onNewPick={() => { reset(); pick('list') }} />
  }

  return (
    <div className="flex flex-col gap-4 p-3">
      <div className="flex items-start gap-3">
        <span aria-hidden className="flex size-[var(--size-tool-tile)] shrink-0 items-center justify-center rounded-md border border-[color-mix(in_oklab,var(--color-cat-list)_28%,transparent)] bg-[color-mix(in_oklab,var(--color-cat-list)_12%,transparent)] text-cat-list"><List className="size-5" /></span>
        <div>
          <h1 className="caps text-cat-list">Lista</h1>
          <p className="text-sm text-muted">Elige una lista en la página y la convertimos en una tabla.</p>
        </div>
      </div>

      {!sup.ok && <Banner tone="warning" title="Esta página no se puede leer">{sup.reason}</Banner>}
      {error && <Banner tone="warning" title="Algo salió mal">{error}</Banner>}

      {job.status === 'picking' && !picked ? (
        <div className="flex flex-col gap-3 rounded-md border border-dashed border-border-input p-4 text-center" role="status">
          <MousePointer2 aria-hidden className="mx-auto size-6 text-accent" />
          <p className="text-base font-semibold">Elige la lista en la página</p>
          <p className="text-sm text-muted">Pasa el mouse sobre la lista hasta que se marque completa y haz clic. Con ↑ y ↓ cambias a una lista más grande o más pequeña.</p>
          <Button variant="secondary" onClick={() => tab && send({ type: 'pick:cancel', tabId: tab.id })}>Cancelar</Button>
        </div>
      ) : !picked ? (
        <Button size="lg" block disabled={!sup.ok || !tab} icon={<MousePointerClick className="size-4" />} onClick={() => pick('list')}>Seleccionar lista</Button>
      ) : (
        <>
          <PreviewCard picked={picked} onView={() => send({ type: 'table:open', tableId: picked.tableId })} onRepick={() => pick('list')} />

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-xs font-semibold text-muted">Cómo cargar más elementos</legend>
            <Segmented label="Cómo cargar más elementos" value={mode} onChange={(v) => { setMode(v); setButton(null) }} options={[
              { value: 'scroll', label: 'Auto-scroll', icon: <ChevronsDown className="size-3.5" /> },
              { value: 'pagination', label: 'Páginas' },
              { value: 'loadmore', label: 'Ver más' },
            ]} />
            <p className="text-xs text-muted">
              {mode === 'scroll' && 'Bajamos por la página hasta que ya no aparezcan elementos nuevos.'}
              {mode === 'pagination' && 'Hacemos clic en "Siguiente" y extraemos cada página hasta llegar a la última.'}
              {mode === 'loadmore' && 'Hacemos clic en el botón que carga más elementos hasta que ya no agregue nada.'}
            </p>
            {mode !== 'scroll' && (
              button ? (
                <div className="flex items-center gap-2 rounded-md bg-surface p-2">
                  <Check aria-hidden className="size-4 text-success" />
                  <span className="min-w-0 flex-1 truncate text-sm">Botón: <strong>{button.label || 'sin texto'}</strong></span>
                  <Button size="sm" variant="ghost" onClick={() => pick('button')}>Cambiar</Button>
                </div>
              ) : choosingButton ? (
                <div className="flex items-center gap-2 rounded-md border border-dashed border-border-input p-2" role="status">
                  <MousePointer2 aria-hidden className="size-4 text-accent" />
                  <span className="flex-1 text-sm">Haz clic en el botón en la página…</span>
                  <Button size="sm" variant="ghost" onClick={() => { tab && send({ type: 'pick:cancel', tabId: tab.id }); setChoosingButton(false) }}>Cancelar</Button>
                </div>
              ) : (
                <Button variant="secondary" icon={<MousePointer2 className="size-4" />} onClick={() => pick('button')}>
                  {mode === 'pagination' ? 'Elegir el botón Siguiente' : 'Elegir el botón Ver más'}
                </Button>
              )
            )}
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <legend className="text-xs font-semibold text-muted">Velocidad</legend>
              <IconButton label="Ajustar tiempos" size="sm" pressed={editSpeed} onClick={() => { setEditSpeed(!editSpeed); if (!custom) setCustom({ ...SPEEDS[preset], preset: 'custom' }) }}><Pencil className="size-3.5" /></IconButton>
            </div>
            <Segmented label="Velocidad" value={custom ? ('custom' as SpeedPreset) : preset} onChange={(v) => { setPreset(v); setCustom(null); setEditSpeed(false) }} options={[
              { value: 'slow', label: 'Lenta' }, { value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Rápida' },
            ]} />
            {custom && !editSpeed && <p className="flex items-center gap-1 text-xs text-muted">Personalizada · <button className="underline" onClick={() => setCustom(null)}>volver a {presetName(preset)}</button></p>}
            {editSpeed && custom && (
              <div className="flex flex-col gap-3 rounded-md bg-surface p-3">
                <SliderField key={`w${preset}`} label="Espera entre cargas" min={200} max={8000} step={100} unit="ms" unitLong="milisegundos" defaultValue={custom.waitMs}
                  onChange={(v) => setCustom({ ...custom, waitMs: v })} />
                <SliderField key={`i${preset}`} label="Rondas sin cambios antes de parar" min={1} max={10} unit="rondas" unitLong="rondas" defaultValue={custom.idleRounds}
                  onChange={(v) => setCustom({ ...custom, idleRounds: v })} />
                <p className="text-xs text-muted">Si faltan datos en la tabla, sube la espera: algunas páginas cargan lento.</p>
              </div>
            )}
          </fieldset>

          <Button size="lg" block icon={<Play className="size-4" />} disabled={mode !== 'scroll' && !button} onClick={start}>Empezar extracción</Button>
        </>
      )}
    </div>
  )
}

const presetName = (p: SpeedPreset) => ({ slow: 'Lenta', normal: 'Normal', fast: 'Rápida' })[p]

function PreviewCard({ picked, onView, onRepick }: { picked: { tableId: string; result: PickResult }; onView: () => void; onRepick: () => void }) {
  const { result } = picked
  const cols = result.columns.filter((c) => c.type !== 'image').slice(0, 3)
  const rows = result.preview.slice(0, 3)
  return (
    <section aria-label="Vista previa" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm"><strong>{result.target.count} elementos</strong> <span className="text-muted">· {result.columns.length} columnas</span></p>
        <Badge tone="success">Lista elegida</Badge>
      </div>
      <div className="overflow-hidden rounded-sm border border-border">
        <table className="w-full table-fixed text-xs">
          <thead className="bg-surface-2"><tr>{cols.map((c) => <th key={c.key} scope="col" className="truncate px-2 py-1 text-left text-2xs font-semibold uppercase tracking-wide text-muted">{c.name}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-border bg-bg">{cols.map((c) => <td key={c.key} className="truncate px-2 py-1">{r[c.key] ?? ''}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p className="text-xs text-muted">Es solo lo que se ve ahora. Al empezar, cargamos el resto.</p>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" icon={<Table2 className="size-3.5" />} onClick={onView}>Ver tabla</Button>
        <Button size="sm" variant="ghost" icon={<RotateCcw className="size-3.5" />} onClick={onRepick}>Elegir otra</Button>
      </div>
    </section>
  )
}

// ── S04 Progreso ─────────────────────────────────────────

function fmtTime(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function Progress({ job, onNew, onNewPick }: { job: JobState; onNew: () => void; onNewPick?: () => void }) {
  const running = job.status === 'running' || job.status === 'stopping'
  const now = useNow(running)
  const elapsed = (job.finishedAt ?? now) - (job.startedAt ?? now)
  const perMin = elapsed > 3000 ? Math.round((job.rows / elapsed) * 60000) : null
  const title = { running: 'Extrayendo…', stopping: 'Deteniendo…', done: 'Listo', stopped: 'Extracción detenida', error: 'No se pudo terminar' }[job.status as 'running'] ?? ''
  const R = 52, C = 2 * Math.PI * R
  const unit = job.kind === 'emails' ? 'sitios' : job.kind === 'pages' ? 'páginas' : 'filas'
  return (
    <div className="flex min-h-full flex-col gap-5 p-4">
      <h1 className="text-center text-lg">{title}</h1>
      <div className="relative mx-auto size-40" role="status" aria-live="polite" aria-label={`${job.rows} ${unit} ${job.kind === 'emails' ? 'revisados' : job.kind === 'pages' ? 'leídas' : 'extraídas'}`}>
        <svg viewBox="0 0 120 120" className={running ? 'size-full animate-[spin_2.4s_linear_infinite]' : 'size-full'} aria-hidden>
          <circle cx="60" cy="60" r={R} fill="none" stroke="var(--color-surface-2)" strokeWidth="8" />
          <circle cx="60" cy="60" r={R} fill="none" strokeLinecap="round" strokeWidth="8"
            stroke={job.status === 'error' ? 'var(--color-danger)' : job.status === 'done' ? 'var(--color-success)' : 'var(--color-accent)'}
            strokeDasharray={running ? `${C * 0.28} ${C}` : `${C} 0`} transform="rotate(-90 60 60)" />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl tabular-nums">{job.rows.toLocaleString('es-PR')}</span>
          <span className="text-xs text-muted">{unit}</span>
        </div>
      </div>
      <p className="rounded-md bg-surface px-3 py-2 text-center text-sm text-muted">
        {job.status === 'error' ? job.error : !running ? job.endReason
          : job.kind === 'emails' ? `Sitio ${Math.min(job.rows + 1, job.total ?? 0)} de ${job.total} · ${job.pages} páginas leídas`
          : job.kind === 'pages' ? `${job.rows} de ${job.total} páginas`
          : job.pages > 1 ? `Página ${job.pages}` : 'Cargando más elementos de la lista'}
      </p>
      <dl className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-md bg-surface p-2"><dt className="text-xs text-muted">Tiempo</dt><dd className="text-md tabular-nums">{fmtTime(elapsed)}</dd></div>
        <div className="rounded-md bg-surface p-2"><dt className="text-xs text-muted">Por minuto</dt><dd className="text-md tabular-nums">{perMin === null ? '—' : perMin.toLocaleString('es-PR')}</dd></div>
      </dl>
      <div className="mt-auto flex flex-col gap-2">
        <Button size="lg" block icon={<Table2 className="size-4" />} onClick={() => send({ type: 'table:open', tableId: job.tableId })}>Ver datos</Button>
        {running ? (
          <Button size="lg" block variant="danger" icon={<Square className="size-4" />} loading={job.status === 'stopping'} onClick={() => send({ type: 'job:stop' })}>Detener</Button>
        ) : (
          <div className="flex gap-2">
            <Button block variant="secondary" onClick={onNew}>Nueva extracción</Button>
            {onNewPick && <Button block variant="secondary" icon={<MousePointerClick className="size-4" />} onClick={onNewPick}>Otra lista</Button>}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Historial ────────────────────────────────────────────

function HistoryScreen() {
  const tables = useLiveQuery(() => db.tableMeta.orderBy('updatedAt').reverse().limit(50).toArray(), [])
  if (!tables) return null
  if (!tables.length) return (
    <div className="p-3"><EmptyState icon={<History className="size-6" />} title="Sin extracciones todavía" body="Lo que extraigas aparece aquí para volver a abrirlo." /></div>
  )
  return (
    <ul className="flex flex-col p-2" aria-label="Extracciones recientes">
      {tables.map((t) => (
        <li key={t.id}>
          <button onClick={() => send({ type: 'table:open', tableId: t.id })} className="flex w-full items-center gap-2 rounded-md p-2 text-left hover:bg-surface">
            {t.favicon ? <img src={t.favicon} alt="" className="size-4 rounded-xs" onError={(e) => (e.currentTarget.style.display = 'none')} /> : <Table2 aria-hidden className="size-4 text-muted" />}
            <span className="min-w-0 flex-1"><span className="block truncate text-sm">{t.name}</span>
              <span className="text-xs text-muted">{t.rowCount.toLocaleString('es-PR')} filas · {new Date(t.updatedAt).toLocaleString('es-PR', { dateStyle: 'short', timeStyle: 'short' })}</span></span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Stub({ title, body }: { title: string; body: string }) {
  return <div className="p-3"><EmptyState icon={<Settings className="size-6" />} title={title} body={body} /></div>
}
