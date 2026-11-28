import { useEffect, useMemo, useState } from 'react'
import { Download, Globe, Image as ImageIcon, Link2, RefreshCw, X } from 'lucide-react'
import { Badge, Banner, Button, EmptyState, IconButton, ProgressBar, Toggle } from '@replica/ui'
import { pageSupport, type Broadcast, type DownloadState, type ToBackground } from '@replica/shared'
import type { FoundImage } from '@replica/engine'
import { fileNameFor, folderFor } from '../../lib/imageNames'

const send = <T = unknown,>(m: ToBackground) => browser.runtime.sendMessage(m) as Promise<T>

interface Img extends FoundImage { w: number; h: number }

const MIN_SIDE = 32 // íconos más chicos que esto no cuentan como imágenes
const GROUPS: { key: string; label: string; min: number }[] = [
  { key: 'xl', label: 'Muy grandes', min: 1200 },
  { key: 'l', label: 'Grandes', min: 600 },
  { key: 'm', label: 'Medianas', min: 300 },
  { key: 's', label: 'Pequeñas', min: 100 },
  { key: 't', label: 'Diminutas', min: MIN_SIDE },
]

/** Tamaño real (no el que ocupa en la página). Las imágenes que no cargan quedan como 0×0 = tamaño desconocido. */
function measure(url: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const im = new Image()
    const t = setTimeout(() => resolve({ w: 0, h: 0 }), 8000)
    im.onload = () => { clearTimeout(t); resolve({ w: im.naturalWidth, h: im.naturalHeight }) }
    im.onerror = () => { clearTimeout(t); resolve({ w: 0, h: 0 }) }
    im.src = url
  })
}

export function ImageTool({ tab }: { tab: { id: number; url?: string } | null }) {
  const [auto, setAuto] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [images, setImages] = useState<Img[] | null>(null)
  const [source, setSource] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [dl, setDl] = useState<DownloadState>({ status: 'idle', total: 0, done: 0, failed: 0 })

  useEffect(() => {
    const l = (m: unknown) => { const b = m as Broadcast; if (b.type === 'ui:images') setDl({ ...b.state }) }
    browser.runtime.onMessage.addListener(l)
    return () => browser.runtime.onMessage.removeListener(l)
  }, [])

  const sup = pageSupport(tab?.url)

  const scan = async () => {
    if (!tab) return
    setScanning(true); setError(null)
    const r = await send<{ ok: boolean; reason?: string; images?: FoundImage[]; url?: string }>({ type: 'images:scan', tabId: tab.id, autoScroll: auto })
    if (!r?.ok) { setError(r?.reason ?? 'No se pudo escanear.'); setScanning(false); return }
    const sized = await Promise.all((r.images ?? []).map(async (i) => ({ ...i, ...(await measure(i.url)) })))
    setImages(sized.filter((i) => i.w === 0 || Math.max(i.w, i.h) >= MIN_SIDE))
    setSource(r.url)
    setScanning(false)
  }

  const groups = useMemo(() => {
    if (!images) return []
    const out = GROUPS.map((g) => ({ ...g, items: [] as Img[] })).concat({ key: 'u', label: 'Tamaño desconocido', min: 0, items: [] })
    for (const img of images) {
      const side = Math.max(img.w, img.h)
      const g = side === 0 ? out[out.length - 1]! : out.find((g) => side >= g.min)!
      g.items.push(img)
    }
    for (const g of out) g.items.sort((a, b) => b.w * b.h - a.w * a.h)
    return out.filter((g) => g.items.length)
  }, [images])

  const download = (items: Img[]) => {
    const used = new Set<string>()
    send({ type: 'images:download', folder: folderFor(source), items: items.map((i) => ({ url: i.url, name: fileNameFor(i, used) })) })
  }
  const busy = dl.status === 'running'

  return (
    <div className="flex flex-col gap-4 p-3">
      <div className="flex items-start gap-3">
        <span aria-hidden className="flex size-[var(--size-tool-tile)] shrink-0 items-center justify-center rounded-md border border-[color-mix(in_oklab,var(--color-cat-image)_28%,transparent)] bg-[color-mix(in_oklab,var(--color-cat-image)_12%,transparent)] text-cat-image"><ImageIcon className="size-5" /></span>
        <div>
          <h1 className="caps text-cat-image">Imágenes</h1>
          <p className="text-sm text-muted">Encuentra las imágenes de la página y descárgalas en lote.</p>
        </div>
      </div>

      {!sup.ok && <Banner tone="warning" title="Esta página no se puede leer">{sup.reason}</Banner>}
      {error && <Banner tone="warning" title="Algo salió mal">{error}</Banner>}

      <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3">
        <Button block icon={<RefreshCw className={scanning ? 'size-4 animate-spin' : 'size-4'} />} disabled={!sup.ok || !tab || scanning} onClick={scan}>
          {scanning ? 'Escaneando…' : images ? 'Escanear otra vez' : 'Escanear esta página'}
        </Button>
        <div className="flex flex-col gap-2">
          <Button block size="sm" variant="secondary" disabled icon={<Globe className="size-3.5" />}>Varias páginas <Badge>Pronto</Badge></Button>
          <Button block size="sm" variant="secondary" disabled icon={<Link2 className="size-3.5" />}>Lista de URLs <Badge>Pronto</Badge></Button>
        </div>
        <Toggle label="Bajar por la página" description="Para imágenes que cargan al hacer scroll" checked={auto} onCheckedChange={setAuto} />
      </div>

      {dl.status !== 'idle' && (
        <section aria-label="Descarga" className="flex flex-col gap-2 rounded-md bg-surface p-3" role="status">
          <div className="flex items-center justify-between text-sm">
            <span>{busy ? 'Descargando…' : dl.status === 'cancelled' ? 'Descarga cancelada' : 'Descarga lista'} · <span className="tabular-nums">{dl.done}/{dl.total}</span>{dl.failed ? <span className="text-danger"> · {dl.failed} fallaron</span> : null}</span>
            {busy && <Button size="sm" variant="ghost" icon={<X className="size-3.5" />} onClick={() => send({ type: 'images:cancel' })}>Cancelar</Button>}
          </div>
          <ProgressBar value={dl.total ? ((dl.done + dl.failed) / dl.total) * 100 : 0} label="Progreso de la descarga" tone={dl.failed && !busy ? 'warning' : busy ? 'accent' : 'success'} />
          {dl.folder && !busy && <p className="truncate text-xs text-muted">En Descargas › {dl.folder}</p>}
        </section>
      )}

      {images && images.length === 0 && (
        <EmptyState icon={<ImageIcon className="size-6" />} title="No encontramos imágenes" body="Prueba con otra página o activa “Bajar por la página” si las imágenes cargan al hacer scroll." />
      )}

      {images && images.length > 0 && (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm"><strong className="tabular-nums">{images.length}</strong> imágenes encontradas</p>
            <Button size="sm" icon={<Download className="size-3.5" />} disabled={busy} onClick={() => download(images)}>Descargar todas</Button>
          </div>
          {groups.map((g) => (
            <section key={g.key} aria-label={`${g.label}: ${g.items.length}`} className="flex flex-col gap-2 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">{g.label} <span className="font-normal text-muted">· {g.items.length}</span></p>
                  {g.items[0]!.w > 0 && <p className="text-xs tabular-nums text-muted">hasta {g.items[0]!.w}×{g.items[0]!.h}</p>}
                </div>
                <Button size="sm" variant="secondary" disabled={busy} icon={<Download className="size-3.5" />} onClick={() => download(g.items)}>Descargar {g.items.length}</Button>
              </div>
              <ul className="grid grid-cols-3 gap-2">
                {g.items.map((img) => (
                  <li key={img.url} className="group relative overflow-hidden rounded-md bg-surface-2">
                    <img src={img.url} alt={img.alt || `Imagen ${img.w ? `${img.w}×${img.h}` : 'sin tamaño conocido'}`} loading="lazy" className="aspect-square w-full object-cover" />
                    <span className="absolute bottom-1 left-1 rounded-xs bg-[color-mix(in_oklab,var(--color-bg)_80%,transparent)] px-1 text-2xs tabular-nums">{img.w ? `${img.w}×${img.h}` : '?'}</span>
                    <span className="absolute right-1 top-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                      <IconButton label="Descargar esta imagen" size="sm" variant="secondary" disabled={busy} onClick={() => download([img])}><Download className="size-3.5" /></IconButton>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  )
}
