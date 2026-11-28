// Capa de datos local (IndexedDB vía Dexie). Toda la UI usa estas funciones; cuando exista el cloud,
// una implementación remota con las mismas firmas se cambia sin tocar las pantallas.

import Dexie, { type EntityTable } from 'dexie'
import type { Column, ColumnType, Item } from '@replica/shared'

export interface ColumnRec extends Column { hidden?: boolean; width?: number }

export interface TableRec {
  id: string
  name: string
  tool: 'list' | 'page' | 'email' | 'social' | 'shopify' | 'csv' | 'sample'
  sourceUrl?: string
  favicon?: string
  columns: ColumnRec[]
  rowCount: number
  createdAt: number
  updatedAt: number
}

export interface RowRec { id?: number; tableId: string; idx: number; hash: string; data: Item }
export interface CellEditRec { id?: number; tableId: string; rowId: number; key: string; before: string; after: string; at: number }

class LocalDB extends Dexie {
  tableMeta!: EntityTable<TableRec, 'id'>
  rows!: EntityTable<RowRec, 'id'>
  cellEdits!: EntityTable<CellEditRec, 'id'>
  constructor() {
    super('replica')
    this.version(1).stores({
      tableMeta: 'id, updatedAt, createdAt',
      rows: '++id, tableId, [tableId+idx], &[tableId+hash]',
      cellEdits: '++id, tableId, rowId',
    })
  }
}

export const db = new LocalDB()

export const DEFAULT_RETENTION = 500

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36))

function hashOf(data: Item): string {
  const s = Object.keys(data).sort().map((k) => k + '=' + data[k]).join('\u0001')
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36) + s.length.toString(36)
}

export async function createTable(input: { name: string; tool: TableRec['tool']; sourceUrl?: string; favicon?: string; columns: Column[] }, retention = DEFAULT_RETENTION): Promise<TableRec> {
  const now = Date.now()
  const rec: TableRec = { id: uid(), rowCount: 0, createdAt: now, updatedAt: now, ...input, name: input.name.trim().slice(0, 120) || 'Sin nombre' }
  await db.tableMeta.add(rec)
  await pruneTables(retention)
  return rec
}

/** Retención: se quedan las N tablas más recientes. */
export async function pruneTables(keep: number) {
  const old = await db.tableMeta.orderBy('updatedAt').reverse().offset(keep).primaryKeys()
  for (const id of old) await deleteTable(id)
}

/** Une columnas nuevas sin cambiar el nombre ni el tipo de las existentes (el usuario pudo editarlas). */
function mergeColumns(current: ColumnRec[], incoming: Column[]): ColumnRec[] {
  const have = new Set(current.map((c) => c.key))
  return [...current, ...incoming.filter((c) => !have.has(c.key))]
}

/** Agrega filas. Las repetidas (mismo contenido) se omiten. Devuelve cuántas se agregaron. */
export async function appendRows(tableId: string, items: Item[], columns: Column[] = []): Promise<number> {
  return db.transaction('rw', db.tableMeta, db.rows, async () => {
    const t = await db.tableMeta.get(tableId)
    if (!t) throw new Error('La tabla ya no existe')
    let idx = t.rowCount
    let added = 0
    for (const data of items) {
      const hash = hashOf(data)
      const dup = await db.rows.where('[tableId+hash]').equals([tableId, hash]).count()
      if (dup) continue
      await db.rows.add({ tableId, idx: idx++, hash, data })
      added++
    }
    await db.tableMeta.update(tableId, { rowCount: idx, updatedAt: Date.now(), columns: mergeColumns(t.columns, columns) })
    return added
  })
}

export async function getRows(tableId: string): Promise<RowRec[]> {
  return db.rows.where('[tableId+idx]').between([tableId, Dexie.minKey], [tableId, Dexie.maxKey]).toArray()
}

export async function renameTable(id: string, name: string) {
  const n = name.trim().slice(0, 120)
  if (n) await db.tableMeta.update(id, { name: n, updatedAt: Date.now() })
}

export async function deleteTable(id: string) {
  await db.transaction('rw', db.tableMeta, db.rows, db.cellEdits, async () => {
    await db.rows.where('tableId').equals(id).delete()
    await db.cellEdits.where('tableId').equals(id).delete()
    await db.tableMeta.delete(id)
  })
}

export async function updateColumn(tableId: string, key: string, patch: Partial<Pick<ColumnRec, 'name' | 'type' | 'hidden' | 'width'>>) {
  const t = await db.tableMeta.get(tableId)
  if (!t) return
  if (patch.name !== undefined) patch.name = patch.name.trim().slice(0, 80) || t.columns.find((c) => c.key === key)?.name
  await db.tableMeta.update(tableId, { columns: t.columns.map((c) => (c.key === key ? { ...c, ...patch } : c)), updatedAt: Date.now() })
}

export async function moveColumn(tableId: string, key: string, dir: -1 | 1) {
  const t = await db.tableMeta.get(tableId)
  if (!t) return
  const cols = [...t.columns]
  const i = cols.findIndex((c) => c.key === key)
  const j = i + dir
  if (i < 0 || j < 0 || j >= cols.length) return
  const a = cols[i]!, b = cols[j]!
  cols[i] = b; cols[j] = a
  await db.tableMeta.update(tableId, { columns: cols, updatedAt: Date.now() })
}

export async function deleteColumn(tableId: string, key: string) {
  const t = await db.tableMeta.get(tableId)
  if (!t) return
  await db.tableMeta.update(tableId, { columns: t.columns.filter((c) => c.key !== key), updatedAt: Date.now() })
}

export async function editCell(tableId: string, rowId: number, key: string, value: string) {
  await db.transaction('rw', db.rows, db.cellEdits, db.tableMeta, async () => {
    const row = await db.rows.get(rowId)
    if (!row) return
    const before = row.data[key] ?? ''
    if (before === value) return
    await db.rows.update(rowId, { data: { ...row.data, [key]: value } })
    await db.cellEdits.add({ tableId, rowId, key, before, after: value, at: Date.now() })
    await db.tableMeta.update(tableId, { updatedAt: Date.now() })
  })
}

export async function undoLastEdit(tableId: string): Promise<boolean> {
  const last = await db.cellEdits.where('tableId').equals(tableId).last()
  if (!last) return false
  await db.transaction('rw', db.rows, db.cellEdits, async () => {
    const row = await db.rows.get(last.rowId)
    if (row) await db.rows.update(last.rowId, { data: { ...row.data, [last.key]: last.before } })
    await db.cellEdits.delete(last.id!)
  })
  return true
}

// ── Datos de ejemplo (para probar sin extraer nada) ─────────────

const SAMPLE: { title: string; price: number; rating: number; cat: string }[] = [
  { title: 'Lámpara de escritorio LED', price: 34.99, rating: 4.6, cat: 'Hogar' },
  { title: 'Audífonos inalámbricos con estuche de carga', price: 59, rating: 4.2, cat: 'Audio' },
  { title: 'Taza térmica de acero 500 ml', price: 18.5, rating: 4.8, cat: 'Cocina' },
  { title: 'Mochila para laptop resistente al agua', price: 45, rating: 4.4, cat: 'Viaje' },
  { title: 'Teclado mecánico compacto', price: 79.9, rating: 4.7, cat: 'Computadoras' },
  { title: 'Botella de agua plegable', price: 12.75, rating: 3.9, cat: 'Deportes' },
  { title: 'Cargador USB-C de 65 W', price: 29.99, rating: 4.5, cat: 'Computadoras' },
  { title: 'Set de 3 plantas artificiales para estantes de sala', price: 24, rating: 4.1, cat: 'Hogar' },
]

export async function createSampleTable(): Promise<string> {
  const cols: Column[] = [
    { key: 't', name: 'Título', type: 'text' as ColumnType },
    { key: 'p', name: 'Precio', type: 'price' },
    { key: 'r', name: 'Rating', type: 'number' },
    { key: 'c', name: 'Categoría', type: 'text' },
    { key: 'l', name: 'Link', type: 'link' },
  ]
  const t = await createTable({ name: 'Tabla de ejemplo', tool: 'sample', columns: cols })
  await appendRows(t.id, SAMPLE.map((s, i) => ({ t: s.title, p: `$${s.price.toFixed(2)}`, r: String(s.rating), c: s.cat, l: `https://example.com/producto/${1001 + i}` })))
  return t.id
}
