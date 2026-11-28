import { test } from 'node:test'
import assert from 'node:assert/strict'
import { guessUrlColumn, parseCsv } from './csv.ts'

test('comillas, comas y saltos dentro de comillas, BOM y CRLF', () => {
  assert.deepEqual(parseCsv('﻿nombre,web\r\n"Café, Inc.","https://a.com"\r\n"Dice ""hola""\nadiós",b.com\r\n'),
    [['nombre', 'web'], ['Café, Inc.', 'https://a.com'], ['Dice "hola"\nadiós', 'b.com']])
})
test('punto y coma como separador y filas vacías fuera', () => {
  assert.deepEqual(parseCsv('a;b\n1;2\n\n;\n'), [['a', 'b'], ['1', '2']])
})
test('adivina la columna de URLs', () => {
  assert.equal(guessUrlColumn(parseCsv('nombre,telefono,sitio\nA,787-555-1234,tienda.com\nB,787,www.b.pr\nC,1,https://c.com/x')), 2)
})
