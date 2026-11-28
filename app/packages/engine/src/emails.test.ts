import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crawlEmails, extractEmails, extractLinks, normalizeUrls } from './emails.ts'

test('texto, mailto con parámetros, mayúsculas y repetidos', () => {
  const html = `<p>Escríbenos: Ventas@Tienda.com</p><a href="mailto:ventas@tienda.com?subject=Hola">correo</a><a href="mailto:soporte%40tienda.com">x</a>`
  assert.deepEqual(extractEmails(html).sort(), ['soporte@tienda.com', 'ventas@tienda.com'])
})

test('ofuscados y con códigos HTML', () => {
  const html = `<p>info (at) negocio (dot) com</p><p>ana [at] estudio.pr</p><span>pedro&#64;taller.com</span><p>luis arroba casa punto com</p>`
  assert.deepEqual(extractEmails(html).sort(), ['ana@estudio.pr', 'info@negocio.com', 'luis@casa.com', 'pedro@taller.com'])
})

test('no confunde imágenes ni ejemplos con emails', () => {
  const html = `<img src="logo@2x.png"><p>usuario@example.com</p><p>x@sentry.io</p><script>var a="hide@script.com"</script>`
  assert.deepEqual(extractEmails(html), [])
})

test('links internos: mismo sitio, sin anclas ni archivos, contacto primero, con tope', () => {
  const html = `<a href="/tienda">t</a><a href="/contacto#form">c</a><a href="https://otro.com/x">o</a><a href="/menu.pdf">m</a><a href="tel:123">t</a><a href="#top">a</a>`
  assert.deepEqual(extractLinks(html, 'https://www.sitio.com/', true, 10), ['https://www.sitio.com/contacto', 'https://www.sitio.com/tienda'])
  assert.equal(extractLinks(html, 'https://sitio.com/', false, 10).length, 3)
  assert.equal(extractLinks(html, 'https://sitio.com/', true, 1).length, 1)
})

test('normaliza URLs pegadas', () => {
  assert.deepEqual(normalizeUrls(['tienda.com', ' https://tienda.com/ ', '', 'no es url', '"https://b.pr/x"']), ['https://tienda.com/', 'https://b.pr/x'])
})

test('crawl: sigue links internos, reintenta 5xx una vez, no reintenta 404, falla solo si falla la semilla', async () => {
  const pages: Record<string, string> = {
    'https://a.com/': '<a href="/contacto">c</a><a href="/roto">r</a>',
    'https://a.com/contacto': '<p>hola@a.com</p>',
  }
  const calls: string[] = []
  const fetcher = async (u: string) => { calls.push(u); return pages[u] ? { ok: true, status: 200, text: pages[u]! } : { ok: false, status: u.endsWith('roto') ? 404 : 500, text: '' } }
  const r = await crawlEmails('https://a.com/', { depth: 1, maxLinks: 10, sameHost: true, delayMs: 0 }, fetcher, () => false)
  assert.deepEqual(r, { emails: ['hola@a.com'], pages: 2 })
  assert.equal(calls.filter((c) => c.endsWith('roto')).length, 1)
  const bad = await crawlEmails('https://caido.com/', { depth: 1, maxLinks: 10, sameHost: true, delayMs: 0 }, fetcher, () => false)
  assert.equal(bad.error, 'La página respondió 500')
  assert.equal(calls.filter((c) => c === 'https://caido.com/').length, 2)
})
