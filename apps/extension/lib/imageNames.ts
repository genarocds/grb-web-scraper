// Nombres de archivo y carpeta para las descargas de imágenes. Puro: se prueba con node --test.

const EXT = /\.(jpe?g|png|gif|webp|avif|svg|bmp|ico)$/i

/** Nombre de archivo: el original si tiene extensión de imagen, si no el alt, si no las medidas. */
export function fileNameFor(img: { url: string; alt: string; w: number; h: number }, used: Set<string>): string {
  const clean = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 80)
  let path = ''
  try { path = decodeURIComponent(new URL(img.url).pathname.split('/').pop() ?? '') } catch { /* url rara */ }
  const ext = (path.match(EXT)?.[0] ?? '.jpg').toLowerCase()
  const base = clean(EXT.test(path) ? path.replace(EXT, '') : '') || clean(img.alt) || (img.w ? `imagen-${img.w}x${img.h}` : 'imagen')
  let name = base + ext, n = 2
  while (used.has(name)) name = `${base}-${n++}${ext}`
  used.add(name)
  return name
}

export function folderFor(url?: string, d = new Date()) {
  const host = (() => { try { return new URL(url ?? '').hostname.replace(/^www\./, '') } catch { return 'pagina' } })()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${host}-imagenes-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

