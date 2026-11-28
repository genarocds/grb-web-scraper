import { useEffect, useMemo, useState } from 'react'
import { Columns3, MousePointer2, Play, Plus, Trash2 } from 'lucide-react'
import { Banner, Button, IconButton, SliderField } from '@replica/ui'
import { pageSupport, type Broadcast, type FieldAttr, type JobState, type PageField, type PageOptions, type ToBackground } from '@replica/shared'
import { Progress } from './App'
import { UrlSource } from './UrlSource'

const send = <T = unknown,>(m: ToBackground) => browser.runtime.sendMessage(m) as Promise<T>
const selectCls = 'h-8 rounded-sm border border-border-input bg-bg px-2 text-base text-default focus:border-accent'
const ATTR_LABEL: Record<FieldAttr, string> = { text: 'Texto', href: 'Link', src: 'Imagen' }
const DEFAULTS: PageOptions = { concurrency: 2, delayMs: 500, timeoutMs: 30000, settleMs: 1500, retries: 2 }

/** Campo elegido en la página de muestra; sample es lo que valía ahí, para que el usuario reconozca qué eligió. */
type Draft = PageField & { sample: string }

export function PagesTool({ tab, job }: { tab: { id: number; url?: string } | null; job: JobState }) {
  const [fields, setFields] = useState<Draft[]>([])
  const [urls, setUrls] = useState<string[]>([])
  const [nameHint, setNameHint] = useState('')
  const [opts, setOpts] = useState<PageOptions>(DEFAULTS)
  const [choosing, setChoosing] = useState(false)
  const [started, setStarted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Los campos sobreviven a salir de la herramienta o a cerrar el panel (hasta cerrar el navegador).
  useEffect(() => { browser.storage.session.get('pagesFields').then((s) => { if (s.pagesFields) setFields(s.pagesFields as Draft[]) }) }, [])
  useEffect(() => { browser.storage.session.set({ pagesFields: fields }) }, [fields])

  useEffect(() => {
    const l = (raw: unknown) => {
      const m = raw as Broadcast
      if (m.type === 'ui:pickCancelled') setChoosing(false)
      if (m.type !== 'ui:fieldPicked') return
      setChoosing(false)
      setFields((fs) => [...fs, {
        key: `f${Date.now().toString(36)}${fs.length}`, selectors: m.selectors, attr: m.attr, sample: m.sample,
        name: m.tag === 'h1' ? 'Título' : m.tag === 'img' ? 'Imagen' : `Campo ${fs.length + 1}`,
      }])
    }
    browser.runtime.onMessage.addListener(l)
    return () => browser.runtime.onMessage.removeListener(l)
  }, [])

  const sup = pageSupport(tab?.url)
  const busy = job.status === 'running' || job.status === 'stopping'
  const unnamed = useMemo(() => new Set(fields.filter((f) => !f.name.trim()).map((f) => f.key)), [fields])

  const pick = async () => {
    if (!tab) return
    setError(null)
    const r = await send<{ ok: boolean; reason?: string }>({ type: 'pick:start', tabId: tab.id, mode: 'field' })
    if (!r?.ok) setError(r?.reason ?? 'No se pudo iniciar el selector.')
    else setChoosing(true)
  }
  const patch = (key: string, p: Partial<Draft>) => setFields((fs) => fs.map((f) => (f.key === key ? { ...f, ...p } : f)))

  const start = async () => {
    setError(null)
    const clean: PageField[] = fields.map(({ key, name, selectors, attr }) => ({ key, name: name.trim(), selectors, attr }))
    const r = await send<{ ok: boolean; reason?: string }>({ type: 'pages:start', name: `Páginas · ${nameHint}`, urls, fields: clean, options: opts })
    if (!r?.ok) setError(r?.reason ?? 'No se pudo iniciar.')
    else setStarted(true)
  }

  if (job.kind === 'pages' && (busy || started)) return <Progress job={job} onNew={() => setStarted(false)} />

  return (
    <div className="flex flex-col gap-4 p-3">
      <div className="flex items-start gap-3">
        <span aria-hidden className="flex size-[var(--size-tool-tile)] shrink-0 items-center justify-center rounded-md border border-[color-mix(in_oklab,var(--color-cat-page)_28%,transparent)] bg-[color-mix(in_oklab,var(--color-cat-page)_12%,transparent)] text-cat-page"><Columns3 className="size-5" /></span>
        <div>
          <h1 className="caps text-cat-page">Páginas</h1>
          <p className="text-sm text-muted">Elige los datos en una página de muestra y los sacamos de cada URL de tu lista.</p>
        </div>
      </div>
      {error && <Banner tone="warning" title="Algo salió mal">{error}</Banner>}
      {busy && job.kind !== 'pages' && <Banner tone="warning" title="Hay otra extracción corriendo">Espera a que termine o detenla.</Banner>}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-xs font-semibold text-muted">Datos a sacar</legend>
        <p className="text-xs text-muted">Abre una de las páginas de tu lista y haz clic en cada dato que quieras: título, precio, foto…</p>
        {fields.length > 0 && (
          <ul className="flex flex-col gap-2">
            {fields.map((f) => (
              <li key={f.key} className="flex flex-col gap-2 rounded-md bg-surface p-2">
                <div className="flex items-center gap-2">
                  <input aria-label="Nombre de la columna" value={f.name} onChange={(e) => patch(f.key, { name: e.target.value })}
                    aria-invalid={unnamed.has(f.key)} className="h-8 min-w-0 flex-1 rounded-sm border border-border-input bg-bg px-2 text-base text-default focus:border-accent" />
                  <select aria-label={`Qué leer de ${f.name || 'este dato'}`} value={f.attr} onChange={(e) => patch(f.key, { attr: e.target.value as FieldAttr })} className={selectCls}>
                    {(Object.keys(ATTR_LABEL) as FieldAttr[]).map((a) => <option key={a} value={a}>{ATTR_LABEL[a]}</option>)}
                  </select>
                  <IconButton label={`Quitar ${f.name || 'este dato'}`} size="sm" onClick={() => setFields((fs) => fs.filter((x) => x.key !== f.key))}><Trash2 className="size-3.5" /></IconButton>
                </div>
                <p className="truncate text-xs text-muted" title={f.sample}>En la muestra: {f.sample || '(vacío)'}</p>
              </li>
            ))}
          </ul>
        )}
        {choosing ? (
          <div className="flex items-center gap-2 rounded-md border border-dashed border-border-input p-2" role="status">
            <MousePointer2 aria-hidden className="size-4 text-accent" />
            <span className="flex-1 text-sm">Haz clic en el dato en la página…</span>
            <Button size="sm" variant="ghost" onClick={() => { tab && send({ type: 'pick:cancel', tabId: tab.id }); setChoosing(false) }}>Cancelar</Button>
          </div>
        ) : (
          <Button variant="secondary" disabled={!sup.ok || !tab} icon={fields.length ? <Plus className="size-4" /> : <MousePointer2 className="size-4" />} onClick={pick}>
            {fields.length ? 'Agregar otro dato' : 'Elegir un dato en la página'}
          </Button>
        )}
        {!sup.ok && <p className="text-xs text-muted">{sup.reason}</p>}
      </fieldset>

      <UrlSource id="pg" noun="URLs" fem pasteLabel="URLs, una por línea" placeholder={'https://tienda.com/producto/1\nhttps://tienda.com/producto/2'}
        onChange={(u, n) => { setUrls(u); setNameHint(n) }} onError={setError} />

      <fieldset className="flex flex-col gap-3 rounded-md bg-surface p-3">
        <legend className="sr-only">Ajustes</legend>
        <SliderField label="Pestañas a la vez" min={1} max={5} unit="pestañas" unitLong="pestañas" defaultValue={opts.concurrency} onChange={(v) => setOpts({ ...opts, concurrency: v })} />
        <SliderField label="Espera entre páginas" min={0} max={5000} step={100} unit="ms" unitLong="milisegundos" defaultValue={opts.delayMs} onChange={(v) => setOpts({ ...opts, delayMs: v })} />
        <SliderField label="Espera a que aparezcan los datos" min={0} max={10000} step={250} unit="ms" unitLong="milisegundos" defaultValue={opts.settleMs} onChange={(v) => setOpts({ ...opts, settleMs: v })} />
        <SliderField label="Tiempo máximo por página" min={5} max={90} step={5} unit="s" unitLong="segundos" defaultValue={opts.timeoutMs / 1000} onChange={(v) => setOpts({ ...opts, timeoutMs: v * 1000 })} />
        <SliderField label="Reintentos" min={0} max={3} unit="veces" unitLong="veces" defaultValue={opts.retries} onChange={(v) => setOpts({ ...opts, retries: v })} />
        <p className="text-xs text-muted">Si una página no carga, la reintentamos con más espera cada vez. Un 404 no se reintenta.</p>
      </fieldset>

      <Button size="lg" block icon={<Play className="size-4" />} disabled={!urls.length || !fields.length || unnamed.size > 0 || busy} onClick={start}>
        {urls.length ? `Extraer ${urls.length} páginas` : 'Extraer páginas'}
      </Button>
      {fields.length > 0 && !urls.length && <p className="-mt-2 text-center text-xs text-muted">Falta la lista de URLs.</p>}
    </div>
  )
}
