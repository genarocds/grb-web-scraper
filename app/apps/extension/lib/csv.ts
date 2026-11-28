// Lector de CSV mínimo: comillas, comillas dobles escapadas, saltos de línea dentro de comillas, coma o punto y coma.

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '')
  const firstLine = src.split(/\r?\n/, 1)[0] ?? ''
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === sep) { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += ch
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim()))
}

/** La columna que más parece de URLs o dominios (para preseleccionarla). */
export function guessUrlColumn(rows: string[][]): number {
  const body = rows.slice(1, 200)
  let best = 0, bestScore = -1
  for (let c = 0; c < (rows[0]?.length ?? 0); c++) {
    const score = body.filter((r) => /^(https?:\/\/|www\.)|^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test((r[c] ?? '').trim())).length
    if (score > bestScore) { best = c; bestScore = score }
  }
  return best
}
