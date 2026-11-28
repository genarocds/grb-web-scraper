import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Mail, Play, Upload } from 'lucide-react'
import { Banner, Button, Segmented, SliderField, Toggle } from '@replica/ui'
import { normalizeUrls } from '@replica/engine'
import type { JobState, ToBackground } from '@replica/shared'
import { db, getRows } from '../../lib/db'
import { guessUrlColumn, parseCsv } from '../../lib/csv'
import { Progress } from './App'

const send = <T = unknown,>(m: ToBackground) => browser.runtime.sendMessage(m) as Promise<T>
const selectCls = 'h-8 w-full rounded-sm border border-border-input bg-bg px-2 text-base text-default focus:border-accent'

export function EmailTool({ job }: { job: JobState }) {
  const [source, setSource] = useState<'paste' | 'csv' | 'table'>('paste')
  const [text, setText] = useState('')
  const [csv, setCsv] = useState<{ name: string; rows: string[][]; col: number } | null>(null)
  const [tableId, setTableId] = useState('')
  const [tableCol, setTableCol] = useState('')
  const [tableUrls, setTableUrls] = useState<string[]>([])
  const [deep, setDeep] = useState(true)
  const [opts, setOpts] = useState({ depth: 1, maxLinks: 10, sameHost: true, delayMs: 1500 })
  const [started, setStarted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const tables = useLiveQuery(() => db.tableMeta.orderBy('updatedAt').reverse().limit(100).toArray(), [])
  const table = tables?.find((t) => t.id === tableId)
  useEffect(() => {
    if (!table) return setTableUrls([])
    const col = tableCol || table.columns.find((c) => c.type === 'link')?.key || table.columns[0]?.key || ''
    if (col !== tableCol) setTableCol(col)
    getRows(table.id).then((rows) => setTableUrls(rows.map((r) => r.data[col] ?? '')))
  }, [tableId, tableCol])

  const urls = useMemo(() => normalizeUrls(
    source === 'paste' ? text.split(/[\n,;\s]+/) : source === 'csv' ? (csv?.rows.slice(1).map((r) => r[csv.col] ?? '') ?? []) : tableUrls,
  ), [source, text, csv, tableUrls])

  const onFile = async (f: File | undefined) => {
    if (!f) return
    const rows = parseCsv(await f.text())
    if (rows.length < 2) { setError('El CSV no tiene filas.'); return }
    setError(null)
    setCsv({ name: f.name.replace(/\.csv$/i, ''), rows, col: guessUrlColumn(rows) })
  }

  const start = async () => {
    setError(null)
    const name = source === 'csv' && csv ? `Emails · ${csv.name}` : source === 'table' && table ? `Emails · ${table.name}` : `Emails · ${urls.length} sitios`
    const r = await send<{ ok: boolean; reason?: string }>({ type: 'emails:start', name, urls, options: deep ? opts : { ...opts, depth: 0 } })
    if (!r?.ok) setError(r?.reason ?? 'No se pudo iniciar.')
    else setStarted(true)
  }

  const busy = job.status === 'running' || job.status === 'stopping'
  if (job.kind === 'emails' && (busy || started)) return <Progress job={job} onNew={() => setStarted(false)} />

  return (
    <div className="flex flex-col gap-4 p-3">
      <div className="flex items-start gap-3">
        <span aria-hidden className="flex size-[var(--size-tool-tile)] shrink-0 items-center justify-center rounded-md border border-[color-mix(in_oklab,var(--color-cat-email)_28%,transparent)] bg-[color-mix(in_oklab,var(--color-cat-email)_12%,transparent)] text-cat-email"><Mail className="size-5" /></span>
        <div>
          <h1 className="caps text-cat-email">Emails</h1>
          <p className="text-sm text-muted">Revisa una lista de sitios y junta sus correos en una tabla.</p>
        </div>
      </div>
      {error && <Banner tone="warning" title="Algo salió mal">{error}</Banner>}
      {busy && job.kind !== 'emails' && <Banner tone="warning" title="Hay otra extracción corriendo">Espera a que termine o detenla.</Banner>}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-xs font-semibold text-muted">De dónde salen los sitios</legend>
        <Segmented label="De dónde salen los sitios" value={source} onChange={setSource} options={[
          { value: 'paste', label: 'Pegar' }, { value: 'csv', label: 'CSV' }, { value: 'table', label: 'Tabla' },
        ]} />
        {source === 'paste' && (
          <div className="flex flex-col gap-1">
            <label htmlFor="em-urls" className="text-xs">Sitios, uno por línea</label>
            <textarea id="em-urls" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'tienda.com\nhttps://www.restaurante.pr'}
              className="rounded-sm border border-border-input bg-bg p-2 font-mono text-sm text-default placeholder:text-text-muted focus:border-accent" />
          </div>
        )}
        {source === 'csv' && (
          <div className="flex flex-col gap-2">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-border-input p-4 text-sm hover:border-accent focus-within:outline-2 focus-within:outline-focus">
              <Upload aria-hidden className="size-4 text-muted" />{csv ? csv.name : 'Elegir un archivo CSV'}
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
            {csv && (
              <div className="flex flex-col gap-1">
                <label htmlFor="em-col" className="text-xs">Columna con los sitios</label>
                <select id="em-col" value={csv.col} onChange={(e) => setCsv({ ...csv, col: Number(e.target.value) })} className={selectCls}>
                  {csv.rows[0]!.map((h, i) => <option key={i} value={i}>{h || `Columna ${i + 1}`} — {csv.rows[1]?.[i]?.slice(0, 30)}</option>)}
                </select>
              </div>
            )}
          </div>
        )}
        {source === 'table' && (
          <div className="flex flex-col gap-2">
            <label htmlFor="em-table" className="text-xs">Tabla</label>
            <select id="em-table" value={tableId} onChange={(e) => { setTableId(e.target.value); setTableCol('') }} className={selectCls}>
              <option value="">Elige una tabla…</option>
              {tables?.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.rowCount})</option>)}
            </select>
            {table && (
              <>
                <label htmlFor="em-tcol" className="text-xs">Columna con los links</label>
                <select id="em-tcol" value={tableCol} onChange={(e) => setTableCol(e.target.value)} className={selectCls}>
                  {table.columns.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
                </select>
              </>
            )}
          </div>
        )}
        <p className="text-xs text-muted" aria-live="polite">{urls.length ? `${urls.length} sitios listos` : 'Todavía no hay sitios válidos'}</p>
      </fieldset>

      <fieldset className="flex flex-col gap-3 rounded-md bg-surface p-3">
        <legend className="sr-only">Ajustes</legend>
        <Toggle label="Escaneo profundo" description="También revisa las páginas internas (contacto, nosotros…)" checked={deep} onCheckedChange={setDeep} />
        {deep && (
          <>
            <SliderField label="Profundidad" min={1} max={5} unit="niveles" unitLong="niveles" defaultValue={opts.depth} onChange={(v) => setOpts({ ...opts, depth: v })} />
            <SliderField label="Links por página" min={1} max={50} unit="links" unitLong="links" defaultValue={opts.maxLinks} onChange={(v) => setOpts({ ...opts, maxLinks: v })} />
            <Toggle label="Solo el mismo sitio" checked={opts.sameHost} onCheckedChange={(v) => setOpts({ ...opts, sameHost: v })} />
          </>
        )}
        <SliderField label="Espera entre páginas" min={0} max={5000} step={100} unit="ms" unitLong="milisegundos" defaultValue={opts.delayMs} onChange={(v) => setOpts({ ...opts, delayMs: v })} />
      </fieldset>

      <Button size="lg" block icon={<Play className="size-4" />} disabled={!urls.length || busy} onClick={start}>
        {urls.length ? `Buscar emails en ${urls.length} sitios` : 'Buscar emails'}
      </Button>
    </div>
  )
}
