// Exportación: CSV (UTF-8 con BOM para que Excel abra bien los acentos), JSON y portapapeles (TSV).

import type { ColumnRec } from './db'
import type { Item } from '@replica/shared'

export function toCSV(cols: ColumnRec[], rows: Item[]): string {
  const esc = (v: string) => (/[",\r\n]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  // Evita inyección de fórmulas al abrir en Excel o Sheets (=, +, -, @ al inicio).
  const safe = (v: string) => (/^[=+\-@\t\r]/.test(v) && !/^-?\d/.test(v) ? `'${v}` : v)
  const lines = [cols.map((c) => esc(c.name)).join(',')]
  for (const r of rows) lines.push(cols.map((c) => esc(safe(r[c.key] ?? ''))).join(','))
  return '﻿' + lines.join('\r\n') + '\r\n'
}

export function toJSON(cols: ColumnRec[], rows: Item[]): string {
  return JSON.stringify(rows.map((r) => Object.fromEntries(cols.map((c) => [c.name, r[c.key] ?? '']))), null, 2)
}

export function toTSV(cols: ColumnRec[], rows: Item[]): string {
  const clean = (v: string) => v.replace(/[\t\r\n]+/g, ' ')
  return [cols.map((c) => clean(c.name)).join('\t'), ...rows.map((r) => cols.map((c) => clean(r[c.key] ?? '')).join('\t'))].join('\n')
}

export function fileName(base: string, ext: string): string {
  const d = new Date()
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const safe = base.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'tabla'
  return `${safe}-${stamp}.${ext}`
}

export function download(content: string, name: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
