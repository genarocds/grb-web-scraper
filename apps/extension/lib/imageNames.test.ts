import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileNameFor, folderFor } from './imageNames.ts'

test('usa el nombre original si tiene extensión de imagen', () => {
  assert.equal(fileNameFor({ url: 'https://x.com/a/Foto%20Grande.PNG?v=2', alt: '', w: 10, h: 10 }, new Set()), 'Foto-Grande.png')
})
test('sin extensión: usa el alt, y si no hay alt, las medidas', () => {
  assert.equal(fileNameFor({ url: 'https://x.com/img?id=9', alt: 'Zapato rojo ñandú', w: 10, h: 10 }, new Set()), 'Zapato-rojo-nandu.jpg')
  assert.equal(fileNameFor({ url: 'https://x.com/img?id=9', alt: '', w: 640, h: 480 }, new Set()), 'imagen-640x480.jpg')
})
test('no repite nombres dentro de la misma descarga', () => {
  const used = new Set<string>()
  const i = { url: 'https://x.com/a.jpg', alt: '', w: 1, h: 1 }
  assert.deepEqual([fileNameFor(i, used), fileNameFor(i, used), fileNameFor(i, used)], ['a.jpg', 'a-2.jpg', 'a-3.jpg'])
})
test('carpeta con el sitio y la fecha', () => {
  assert.equal(folderFor('https://www.tienda.com/x', new Date(2026, 10, 27, 9, 5)), 'tienda.com-imagenes-20261127-0905')
})
