import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Upload } from 'lucide-react'
import { Segmented } from '@replica/ui'
import { normalizeUrls } from '@replica/engine'
import { db, getRows } from '../../lib/db'
import { guessUrlColumn, parseCsv } from '../../lib/csv'

const selectCls = 'h-8 w-full rounded-sm border border-border-input bg-bg px-2 text-base text-default focus:border-accent'

/** De dónde salen las URLs (pegadas, de un CSV o de una tabla ya extraída). Avisa la lista limpia y un nombre sugerido. */
export function UrlSource({ id, noun, fem, pasteLabel, placeholder, onChange, onError }: {
  id: string; noun: string; fem?: boolean; pasteLabel: string; placeholder: string
  onChange: (urls: string[], nameHint: string) => void
  onError: (msg: string | null) => void
}) {
  const [art, ready, valid] = fem ? ['las', 'listas', 'válidas'] : ['los', 'listos', 'válidos']
  const [source, setSource] = useState<'paste' | 'csv' | 'table'>('paste')
  const [text, setText] = useState('')
  const [csv, setCsv] = useState<{ name: string; rows: string[][]; col: number } | null>(null)
  const [tableId, setTableId] = useState('')
  const [tableCol, setTableCol] = useState('')
  const [tableUrls, setTableUrls] = useState<string[]>([])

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
  const nameHint = source === 'csv' && csv ? csv.name : source === 'table' && table ? table.name : `${urls.length} ${noun}`
  useEffect(() => { onChange(urls, nameHint) }, [urls, nameHint])

  const onFile = async (f: File | undefined) => {
    if (!f) return
    const rows = parseCsv(await f.text())
    if (rows.length < 2) { onError('El CSV no tiene filas.'); return }
    onError(null)
    setCsv({ name: f.name.replace(/\.csv$/i, ''), rows, col: guessUrlColumn(rows) })
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-xs font-semibold text-muted">De dónde salen {art} {noun}</legend>
      <Segmented label={`De dónde salen ${art} ${noun}`} value={source} onChange={setSource} options={[
        { value: 'paste', label: 'Pegar' }, { value: 'csv', label: 'CSV' }, { value: 'table', label: 'Tabla' },
      ]} />
      {source === 'paste' && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-urls`} className="text-xs">{pasteLabel}</label>
          <textarea id={`${id}-urls`} rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder}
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
              <label htmlFor={`${id}-col`} className="text-xs">Columna con {art} {noun}</label>
              <select id={`${id}-col`} value={csv.col} onChange={(e) => setCsv({ ...csv, col: Number(e.target.value) })} className={selectCls}>
                {csv.rows[0]!.map((h, i) => <option key={i} value={i}>{h || `Columna ${i + 1}`} — {csv.rows[1]?.[i]?.slice(0, 30)}</option>)}
              </select>
            </div>
          )}
        </div>
      )}
      {source === 'table' && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-table`} className="text-xs">Tabla</label>
          <select id={`${id}-table`} value={tableId} onChange={(e) => { setTableId(e.target.value); setTableCol('') }} className={selectCls}>
            <option value="">Elige una tabla…</option>
            {tables?.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.rowCount})</option>)}
          </select>
          {table && (
            <>
              <label htmlFor={`${id}-tcol`} className="text-xs">Columna con los links</label>
              <select id={`${id}-tcol`} value={tableCol} onChange={(e) => setTableCol(e.target.value)} className={selectCls}>
                {table.columns.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
              </select>
            </>
          )}
        </div>
      )}
      <p className="text-xs text-muted" aria-live="polite">{urls.length ? `${urls.length} ${noun} ${ready}` : `Todavía no hay ${noun} ${valid}`}</p>
    </fieldset>
  )
}
