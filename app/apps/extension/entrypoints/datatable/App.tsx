import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Popover, Toast, Tooltip } from 'radix-ui'
import { useLiveQuery } from 'dexie-react-hooks'
import { useVirtualizer } from '@tanstack/react-virtual'
import {
  ArrowDown, ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, Copy, Eye, EyeOff, FileJson, FileSpreadsheet,
  ImageIcon, ImageOff, Moon, MoreHorizontal, Pencil, Search, Sun, Table2, Trash2, Undo2,
} from 'lucide-react'
import { Badge, Button, EmptyState, IconButton, Input, Menu, Modal, cn } from '@replica/ui'
import { COLUMN_TYPES, TYPE_LABEL, type ColumnType } from '@replica/shared'
import { APP_NAME } from '../../lib/brand'
import {
  createSampleTable, db, deleteColumn, deleteTable, editCell, getRows, moveColumn, renameTable, undoLastEdit, updateColumn,
  type ColumnRec, type RowRec, type TableRec,
} from '../../lib/db'
import { download, fileName, toCSV, toJSON, toTSV, toXLSX } from '../../lib/export'

const store = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* sin almacenamiento */ } },
}

function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (store.get('dt-theme') === 'dark' ? 'dark' : 'light'))
  useEffect(() => { document.documentElement.dataset.theme = theme; store.set('dt-theme', theme) }, [theme])
  return [theme, setTheme] as const
}

const TOOL_LABEL: Record<TableRec['tool'], string> = { list: 'Lista', page: 'Páginas', email: 'Emails', social: 'Redes', shopify: 'Catálogo', csv: 'CSV', sample: 'Ejemplo' }

export default function App() {
  const [theme, setTheme] = useTheme()
  const tables = useLiveQuery(() => db.tableMeta.orderBy('updatedAt').reverse().toArray(), [])
  const [tableId, setTableId] = useState<string | null>(() => new URLSearchParams(location.search).get('table'))
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null)
  const notify = useCallback((text: string) => setToast({ text, key: Date.now() }), [])

  // La URL manda (el background la cambia al abrir otra tabla); si no hay, la más reciente.
  useEffect(() => {
    const onPop = () => setTableId(new URLSearchParams(location.search).get('table'))
    addEventListener('popstate', onPop)
    return () => removeEventListener('popstate', onPop)
  }, [])
  const current = tables?.find((t) => t.id === tableId) ?? tables?.[0] ?? null
  useEffect(() => {
    if (current) { document.title = `${current.name} · ${APP_NAME}`; if (current.id !== tableId) history.replaceState(null, '', `?table=${current.id}`) }
  }, [current?.id, current?.name])

  const select = (id: string) => { setTableId(id); history.replaceState(null, '', `?table=${id}`) }

  return (
    <Tooltip.Provider delayDuration={300}>
      <Toast.Provider swipeDirection="right">
        <div className="flex h-full flex-col bg-bg text-default">
          {tables === undefined ? null : !current ? (
            <div className="m-auto w-full max-w-md p-6">
              <EmptyState icon={<Table2 className="size-6" />} title="Todavía no hay tablas"
                body="Extrae una lista desde el panel o abre una tabla de ejemplo para probar todo: editar, ordenar y exportar."
                action={<Button onClick={async () => select(await createSampleTable())}>Abrir tabla de ejemplo</Button>} />
            </div>
          ) : (
            <TableView key={current.id} table={current} tables={tables} onSelect={select} theme={theme}
              onTheme={() => setTheme(theme === 'light' ? 'dark' : 'light')} notify={notify} />
          )}
        </div>
        {toast && (
          <Toast.Root key={toast.key} duration={3500} className="rounded-md border border-border bg-bg p-3 text-sm text-default shadow-pop">
            <Toast.Title>{toast.text}</Toast.Title>
          </Toast.Root>
        )}
        <Toast.Viewport className="fixed bottom-4 right-4 z-[var(--z-toast)] flex w-[340px] max-w-[calc(100vw-32px)] flex-col gap-2 outline-none" />
      </Toast.Provider>
    </Tooltip.Provider>
  )
}

// ── Vista de una tabla ─────────────────────────────────────

type Sort = { key: string; dir: 'asc' | 'desc' } | null

function compare(a: string, b: string, type: ColumnType): number {
  if (type === 'number' || type === 'price') {
    const na = parseFloat(a.replace(/[^\d.-]/g, '')), nb = parseFloat(b.replace(/[^\d.-]/g, ''))
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb
  }
  if (type === 'date') {
    const da = Date.parse(a), dbb = Date.parse(b)
    if (!Number.isNaN(da) && !Number.isNaN(dbb)) return da - dbb
  }
  return a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' })
}

function TableView({ table, tables, onSelect, theme, onTheme, notify }: {
  table: TableRec; tables: TableRec[]; onSelect: (id: string) => void; theme: 'light' | 'dark'; onTheme: () => void; notify: (t: string) => void }) {
  // Filas en vivo: se refrescan mientras la extracción escribe (live mode).
  // shortcut: carga todas las filas en memoria; paginar con Dexie si una tabla pasa de ~100k filas.
  const [paused, setPaused] = useState(false)
  const liveRows = useLiveQuery(() => (paused ? Promise.resolve(null) : getRows(table.id)), [table.id, paused, table.rowCount, table.updatedAt])
  const [rows, setRows] = useState<RowRec[]>([])
  useEffect(() => { if (liveRows) setRows(liveRows) }, [liveRows])

  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>(null)
  const [images, setImages] = useState(() => store.get('dt-images') !== 'off')
  useEffect(() => store.set('dt-images', images ? 'on' : 'off'), [images])
  const [editCol, setEditCol] = useState<ColumnRec | null>(null)
  const [confirm, setConfirm] = useState<null | { kind: 'table' } | { kind: 'column'; col: ColumnRec }>(null)
  const [renaming, setRenaming] = useState(false)

  const cols = table.columns.filter((c) => !c.hidden)
  const hidden = table.columns.filter((c) => c.hidden)

  const view = useMemo(() => {
    const needle = q.trim().toLowerCase()
    let out = needle ? rows.filter((r) => cols.some((c) => (r.data[c.key] ?? '').toLowerCase().includes(needle))) : rows
    if (sort) {
      const col = table.columns.find((c) => c.key === sort.key)
      const dir = sort.dir === 'asc' ? 1 : -1
      out = [...out].sort((a, b) => dir * compare(a.data[sort.key] ?? '', b.data[sort.key] ?? '', col?.type ?? 'text'))
    }
    return out
  }, [rows, q, sort, cols.map((c) => c.key).join()])

  const exportAs = async (kind: 'csv' | 'xlsx' | 'json' | 'copy') => {
    const data = view.map((r) => r.data)
    if (kind === 'csv') download(toCSV(cols, data), fileName(table.name, 'csv'), 'text/csv;charset=utf-8')
    if (kind === 'xlsx') download(await toXLSX(cols, data, table.name), fileName(table.name, 'xlsx'), '')
    if (kind === 'json') download(toJSON(cols, data), fileName(table.name, 'json'), 'application/json')
    if (kind === 'copy') await navigator.clipboard.writeText(toTSV(cols, data))
    notify(kind === 'copy' ? `Copiadas ${data.length.toLocaleString('es-PR')} filas` : `Descargado — ${data.length.toLocaleString('es-PR')} filas`)
  }

  const filtered = q.trim() !== '' && view.length !== rows.length
  const live = Date.now() - table.updatedAt < 4000

  return (
    <>
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-surface px-4 py-2">
        <TablePicker tables={tables} current={table} onSelect={onSelect} />
        <IconButton label="Renombrar tabla" size="sm" onClick={() => setRenaming(true)}><Pencil className="size-3.5" /></IconButton>
        <Badge>{TOOL_LABEL[table.tool]}</Badge>
        <span className="text-sm tabular-nums text-muted" aria-live="polite">
          {filtered ? `${view.length.toLocaleString('es-PR')} de ` : ''}{rows.length.toLocaleString('es-PR')} filas
        </span>
        {(live || paused) && (
          <button onClick={() => setPaused(!paused)} className="inline-flex items-center gap-1.5 rounded-pill bg-accent-soft px-2 py-0.5 text-2xs font-semibold text-accent">
            <span aria-hidden className={cn('size-1.5 rounded-pill bg-accent', !paused && 'animate-pulse')} />
            {paused ? 'En pausa · reanudar' : 'En vivo · pausar'}
          </button>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <label className="relative flex items-center">
            <span className="sr-only">Buscar en la tabla</span>
            <Search aria-hidden className="pointer-events-none absolute left-2 size-3.5 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" type="search"
              className="h-8 w-48 rounded-sm border border-border-input bg-bg pl-7 pr-2 text-sm focus:border-accent" />
          </label>
          {hidden.length > 0 && (
            <Menu label="Columnas ocultas" trigger={<Button size="sm" variant="ghost" icon={<EyeOff className="size-3.5" />}>{hidden.length} ocultas</Button>}
              items={hidden.map((c) => ({ label: `Mostrar "${c.name}"`, icon: <Eye className="size-4" />, onSelect: () => updateColumn(table.id, c.key, { hidden: false }) }))} />
          )}
          <IconButton label={images ? 'Ocultar imágenes' : 'Mostrar imágenes'} size="sm" pressed={images} onClick={() => setImages(!images)}>
            {images ? <ImageIcon className="size-4" /> : <ImageOff className="size-4" />}
          </IconButton>
          <IconButton label="Deshacer la última edición" size="sm" onClick={async () => notify((await undoLastEdit(table.id)) ? 'Edición deshecha' : 'No hay ediciones para deshacer')}><Undo2 className="size-4" /></IconButton>
          <IconButton label={theme === 'light' ? 'Modo noche' : 'Modo día'} size="sm" onClick={onTheme}>{theme === 'light' ? <Moon className="size-4" /> : <Sun className="size-4" />}</IconButton>
          <Menu label="Más acciones" trigger={<IconButton label="Más acciones" size="sm"><MoreHorizontal className="size-4" /></IconButton>}
            items={[{ label: 'Borrar tabla', icon: <Trash2 className="size-4" />, danger: true, onSelect: () => setConfirm({ kind: 'table' }) }]} />
          <Menu label="Exportar" trigger={<Button size="sm" icon={<ArrowDownToLine className="size-3.5" />}>Exportar</Button>} items={[
            { label: 'CSV', icon: <FileSpreadsheet className="size-4" />, hint: `${view.length.toLocaleString('es-PR')} filas`, onSelect: () => exportAs('csv') },
            { label: 'JSON', icon: <FileJson className="size-4" />, onSelect: () => exportAs('json') },
            { label: 'Excel (.xlsx)', icon: <FileSpreadsheet className="size-4" />, onSelect: () => exportAs('xlsx') },
            'separator',
            { label: 'Copiar al portapapeles', icon: <Copy className="size-4" />, onSelect: () => exportAs('copy') },
          ]} />
        </div>
      </header>

      {rows.length === 0 && liveRows !== undefined ? (
        <div className="m-auto max-w-md p-6"><EmptyState icon={<Table2 className="size-6" />} title="Esta tabla está vacía" body="Cuando la extracción encuentre filas, aparecen aquí solas." /></div>
      ) : view.length === 0 && q ? (
        <div className="m-auto max-w-md p-6"><EmptyState icon={<Search className="size-6" />} title="Nada coincide con la búsqueda" body={`Ninguna fila contiene "${q}".`}
          action={<Button size="sm" variant="secondary" onClick={() => setQ('')}>Limpiar búsqueda</Button>} /></div>
      ) : cols.length === 0 ? (
        <div className="m-auto max-w-md p-6"><EmptyState icon={<EyeOff className="size-6" />} title="Todas las columnas están ocultas" body="Usa el botón de columnas ocultas para mostrarlas otra vez." /></div>
      ) : (
        <Grid table={table} cols={cols} rows={view} images={images} sort={sort} onSort={setSort}
          onEditCol={setEditCol} onDeleteCol={(c) => setConfirm({ kind: 'column', col: c })} />
      )}

      <RenameModal open={renaming} initial={table.name} title="Renombrar tabla" onClose={() => setRenaming(false)} onSave={(n) => renameTable(table.id, n)} />
      <ColumnModal col={editCol} onClose={() => setEditCol(null)} onSave={(patch) => editCol && updateColumn(table.id, editCol.key, patch)} />
      <Modal open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)} size="sm"
        title={confirm?.kind === 'table' ? '¿Borrar esta tabla?' : '¿Borrar esta columna?'}
        description={confirm?.kind === 'table' ? `Se borran "${table.name}" y sus ${rows.length.toLocaleString('es-PR')} filas. No se puede deshacer.` : confirm?.kind === 'column' ? `La columna "${confirm.col.name}" desaparece de la tabla y de las exportaciones.` : ''}
        footer={<>
          <Button variant="ghost" onClick={() => setConfirm(null)}>Cancelar</Button>
          <Button variant="danger" onClick={async () => {
            if (confirm?.kind === 'table') { await deleteTable(table.id); notify('Tabla borrada') }
            if (confirm?.kind === 'column') { await deleteColumn(table.id, confirm.col.key); notify('Columna borrada') }
            setConfirm(null)
          }}>Borrar</Button>
        </>} />
    </>
  )
}

function TablePicker({ tables, current, onSelect }: { tables: TableRec[]; current: TableRec; onSelect: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const list = tables.filter((t) => t.name.toLowerCase().includes(q.toLowerCase()))
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button className="flex max-w-[360px] items-center gap-2 rounded-sm px-2 py-1 text-left hover:bg-surface-2">
          <Favicon src={current.favicon} />
          <span className="truncate text-md">{current.name}</span>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-muted" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} className="z-[var(--z-dropdown)] flex w-[380px] max-w-[calc(100vw-16px)] flex-col gap-2 rounded-md border border-border bg-bg p-2 shadow-pop">
          <label className="relative flex items-center">
            <span className="sr-only">Buscar tablas</span>
            <Search aria-hidden className="pointer-events-none absolute left-2 size-3.5 text-muted" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar tablas…"
              className="h-8 w-full rounded-sm border border-border-input bg-bg pl-7 pr-2 text-sm focus:border-accent" />
          </label>
          <ul className="max-h-[60vh] overflow-y-auto" aria-label="Tablas">
            {list.length === 0 && <li className="p-3 text-center text-sm text-muted">No hay tablas con ese nombre</li>}
            {list.map((t) => (
              <li key={t.id}>
                <button onClick={() => { onSelect(t.id); setOpen(false) }} aria-current={t.id === current.id}
                  className="flex w-full items-center gap-2 rounded-sm p-2 text-left hover:bg-surface-2 aria-[current=true]:bg-accent-soft">
                  <Favicon src={t.favicon} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{t.name}</span>
                    <span className="text-xs text-muted">{t.rowCount.toLocaleString('es-PR')} filas · {new Date(t.createdAt).toLocaleDateString('es-PR')}</span>
                  </span>
                  <Badge>{TOOL_LABEL[t.tool]}</Badge>
                </button>
              </li>
            ))}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

function Favicon({ src }: { src?: string }) {
  const [bad, setBad] = useState(false)
  if (!src || bad) return <Table2 aria-hidden className="size-4 shrink-0 text-muted" />
  return <img src={src} alt="" className="size-4 shrink-0 rounded-xs" onError={() => setBad(true)} />
}

// ── Grid virtualizada con navegación por teclado ───────────

function colWidth(c: ColumnRec, images: boolean) {
  if (c.width) return c.width
  if (c.type === 'image') return images ? 96 : 220
  if (c.type === 'number' || c.type === 'price' || c.type === 'date') return 130
  if (c.type === 'link') return 240
  return 220
}

function Grid({ table, cols, rows, images, sort, onSort, onEditCol, onDeleteCol }: {
  table: TableRec; cols: ColumnRec[]; rows: RowRec[]; images: boolean; sort: Sort; onSort: (s: Sort) => void
  onEditCol: (c: ColumnRec) => void; onDeleteCol: (c: ColumnRec) => void }) {
  const scroller = useRef<HTMLDivElement>(null)
  const hasImages = images && cols.some((c) => c.type === 'image')
  const rowH = hasImages ? 48 : 32
  const v = useVirtualizer({ count: rows.length, getScrollElement: () => scroller.current, estimateSize: () => rowH, overscan: 12 })
  useEffect(() => { v.measure() }, [rowH])
  const [pos, setPos] = useState<[number, number]>([0, 0])
  const [editing, setEditing] = useState(false)
  const template = `56px ${cols.map((c) => `${colWidth(c, images)}px`).join(' ')}`
  const totalW = 56 + cols.reduce((s, c) => s + colWidth(c, images), 0)

  const focusCell = (r: number, c: number) => {
    setPos([r, c])
    v.scrollToIndex(r, { align: 'auto' })
    requestAnimationFrame(() => requestAnimationFrame(() => scroller.current?.querySelector<HTMLElement>(`[data-cell="${r}-${c}"]`)?.focus()))
  }
  const onKey = (e: KeyboardEvent, r: number, c: number) => {
    if (editing) return
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], PageDown: [15, 0], PageUp: [-15, 0] }
    if (moves[e.key]) {
      e.preventDefault()
      const [dr, dc] = moves[e.key]!
      focusCell(Math.max(0, Math.min(rows.length - 1, r + dr)), Math.max(0, Math.min(cols.length - 1, c + dc)))
    } else if (e.key === 'Home' && e.ctrlKey) { e.preventDefault(); focusCell(0, c) }
    else if (e.key === 'End' && e.ctrlKey) { e.preventDefault(); focusCell(rows.length - 1, c) }
    else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); setEditing(true) }
    else if ((e.ctrlKey || e.metaKey) && e.key === 'c') { navigator.clipboard.writeText(rows[r]?.data[cols[c]?.key ?? ''] ?? '') }
  }

  return (
    <div ref={scroller} role="grid" aria-label={`Filas de ${table.name}`} aria-rowcount={rows.length + 1} aria-colcount={cols.length + 1}
      className="min-h-0 flex-1 overflow-auto">
      <div style={{ width: totalW, minWidth: '100%' }}>
        <div role="row" aria-rowindex={1} className="sticky top-0 z-[var(--z-sticky)] grid border-b border-border bg-surface" style={{ gridTemplateColumns: template, height: 'var(--size-grid-header)' }}>
          <div role="columnheader" className="sticky left-0 flex items-center bg-surface px-3 text-2xs text-muted">#</div>
          {cols.map((c, ci) => {
            const s = sort?.key === c.key ? sort.dir : null
            return (
              <div key={c.key} role="columnheader" aria-colindex={ci + 2} aria-sort={s === 'asc' ? 'ascending' : s === 'desc' ? 'descending' : 'none'} className="flex min-w-0 items-center border-l border-border">
                <button onClick={() => onSort(s === 'asc' ? { key: c.key, dir: 'desc' } : s === 'desc' ? null : { key: c.key, dir: 'asc' })}
                  className="flex h-full min-w-0 flex-1 items-center gap-1.5 px-2 text-left hover:bg-surface-2" title={`Ordenar por ${c.name}`}>
                  <span className="truncate text-2xs font-semibold uppercase tracking-wide text-default">{c.name}</span>
                  <span className="shrink-0 text-2xs text-muted">{TYPE_LABEL[c.type]}</span>
                  {s === 'asc' && <ArrowUp aria-hidden className="size-3 shrink-0" />}{s === 'desc' && <ArrowDown aria-hidden className="size-3 shrink-0" />}
                </button>
                <Menu label={`Opciones de ${c.name}`} trigger={<IconButton label={`Opciones de la columna ${c.name}`} size="sm"><MoreHorizontal className="size-3.5" /></IconButton>} items={[
                  { label: 'Ordenar ascendente', icon: <ArrowUp className="size-4" />, onSelect: () => onSort({ key: c.key, dir: 'asc' }) },
                  { label: 'Ordenar descendente', icon: <ArrowDown className="size-4" />, onSelect: () => onSort({ key: c.key, dir: 'desc' }) },
                  'separator',
                  { label: 'Renombrar o cambiar tipo…', icon: <Pencil className="size-4" />, onSelect: () => onEditCol(c) },
                  { label: 'Mover a la izquierda', icon: <ArrowLeft className="size-4" />, disabled: ci === 0, onSelect: () => moveColumn(table.id, c.key, -1) },
                  { label: 'Mover a la derecha', icon: <ArrowRight className="size-4" />, disabled: ci === cols.length - 1, onSelect: () => moveColumn(table.id, c.key, 1) },
                  { label: 'Ocultar', icon: <EyeOff className="size-4" />, onSelect: () => updateColumn(table.id, c.key, { hidden: true }) },
                  'separator',
                  { label: 'Borrar columna', icon: <Trash2 className="size-4" />, danger: true, onSelect: () => onDeleteCol(c) },
                ]} />
              </div>
            )
          })}
        </div>
        <div style={{ height: v.getTotalSize(), position: 'relative' }}>
          {v.getVirtualItems().map((vr) => {
            const row = rows[vr.index]
            if (!row) return null
            return (
              <div key={row.id} role="row" aria-rowindex={vr.index + 2} className="absolute left-0 grid w-full border-b border-border hover:bg-surface"
                style={{ gridTemplateColumns: template, height: rowH, transform: `translateY(${vr.start}px)` }}>
                <div role="rowheader" className="sticky left-0 flex items-center bg-bg px-3 text-2xs tabular-nums text-muted">{row.idx + 1}</div>
                {cols.map((c, ci) => {
                  const active = pos[0] === vr.index && pos[1] === ci
                  const val = row.data[c.key] ?? ''
                  return (
                    <div key={c.key} role="gridcell" aria-colindex={ci + 2} data-cell={`${vr.index}-${ci}`} tabIndex={active ? 0 : -1}
                      onKeyDown={(e) => onKey(e, vr.index, ci)} onClick={() => setPos([vr.index, ci])}
                      onDoubleClick={() => { setPos([vr.index, ci]); setEditing(true) }}
                      className={cn('flex min-w-0 items-center border-l border-border px-2 text-sm outline-none',
                        (c.type === 'number' || c.type === 'price') && 'justify-end tabular-nums', c.type === 'price' && 'text-success',
                        active && 'bg-accent-soft ring-2 ring-inset ring-focus')}>
                      {active && editing ? (
                        <input autoFocus aria-label={`Editar ${c.name}`} defaultValue={val}
                          onBlur={(e) => { editCell(table.id, row.id!, c.key, e.target.value); setEditing(false) }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') { editCell(table.id, row.id!, c.key, (e.target as HTMLInputElement).value); setEditing(false); focusCell(vr.index, ci) }
                            if (e.key === 'Escape') { setEditing(false); focusCell(vr.index, ci) }
                          }}
                          className="h-7 w-full rounded-xs border border-accent bg-bg px-1 text-sm text-default outline-none" />
                      ) : <Cell value={val} type={c.type} images={images} />}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function Cell({ value, type, images }: { value: string; type: ColumnType; images: boolean }) {
  if (!value) return null
  if (type === 'image' && images) return <img src={value} alt="" loading="lazy" className="size-10 rounded-xs bg-surface-2 object-cover" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
  if (type === 'link' || type === 'image') {
    return <a href={value} target="_blank" rel="noreferrer noopener" tabIndex={-1} className="truncate text-accent underline underline-offset-2" title={value}>{value.replace(/^https?:\/\/(www\.)?/, '')}</a>
  }
  return <span className="truncate" title={value.length > 40 ? value : undefined}>{value}</span>
}

// ── Modales ────────────────────────────────────────────────

function RenameModal({ open, initial, title, onClose, onSave }: { open: boolean; initial: string; title: string; onClose: () => void; onSave: (n: string) => void }) {
  const [v, setV] = useState(initial)
  useEffect(() => { if (open) setV(initial) }, [open, initial])
  const save = () => { if (v.trim()) { onSave(v); onClose() } }
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} size="sm" title={title}
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button onClick={save} disabled={!v.trim()}>Guardar</Button></>}>
      <form onSubmit={(e) => { e.preventDefault(); save() }}>
        <Input label="Nombre" value={v} maxLength={120} autoFocus onChange={(e) => setV(e.target.value)} error={v.trim() ? undefined : 'Escribe un nombre'} />
      </form>
    </Modal>
  )
}

function ColumnModal({ col, onClose, onSave }: { col: ColumnRec | null; onClose: () => void; onSave: (p: { name: string; type: ColumnType }) => void }) {
  const [name, setName] = useState('')
  const [type, setType] = useState<ColumnType>('text')
  useEffect(() => { if (col) { setName(col.name); setType(col.type) } }, [col])
  const save = () => { if (name.trim()) { onSave({ name, type }); onClose() } }
  return (
    <Modal open={!!col} onOpenChange={(o) => !o && onClose()} size="sm" title="Editar columna"
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button onClick={save} disabled={!name.trim()}>Guardar</Button></>}>
      <form onSubmit={(e) => { e.preventDefault(); save() }} className="flex flex-col gap-3">
        <Input label="Nombre" value={name} maxLength={80} autoFocus onChange={(e) => setName(e.target.value)} />
        <div className="flex flex-col gap-1">
          <label htmlFor="col-type" className="text-xs">Tipo</label>
          <select id="col-type" value={type} onChange={(e) => setType(e.target.value as ColumnType)}
            className="h-8 rounded-sm border border-border-input bg-bg px-2 text-base text-default focus:border-accent">
            {COLUMN_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </select>
        </div>
      </form>
    </Modal>
  )
}
