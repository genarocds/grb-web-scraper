import { useState } from 'react'
import { Mail, Play } from 'lucide-react'
import { Banner, Button, SliderField, Toggle } from '@replica/ui'
import type { JobState, ToBackground } from '@replica/shared'
import { Progress } from './App'
import { UrlSource } from './UrlSource'

const send = <T = unknown,>(m: ToBackground) => browser.runtime.sendMessage(m) as Promise<T>

export function EmailTool({ job }: { job: JobState }) {
  const [urls, setUrls] = useState<string[]>([])
  const [nameHint, setNameHint] = useState('')
  const [deep, setDeep] = useState(true)
  const [opts, setOpts] = useState({ depth: 1, maxLinks: 10, sameHost: true, delayMs: 1500 })
  const [started, setStarted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const start = async () => {
    setError(null)
    const name = `Emails · ${nameHint}`
    const r = await send<{ ok: boolean; reason?: string }>({ type: 'emails:start', name, urls, options: deep ? opts : { ...opts, depth: 0 } })
    if (!r?.ok) setError(r?.reason ?? 'No se pudo iniciar.')
    else setStarted(true)
  }

  const busy = job.status === 'running' || job.status === 'stopping'
  if (job.kind === 'emails' && (busy || started)) return <Progress job={job} onNew={() => setStarted(false)} />

  return (
    <div className="flex flex-col gap-4 p-3">
      <div className="flex items-start gap-3">
        <span aria-hidden className="flex size-[var(--size-tool-tile)] shrink-0 items-center justify-center rounded-md border border-[color-mix(in_oklab,var(--color-cat-email)_28%,transparent)] bg-[color-mix(in_oklab,var(--color-cat-email)_12%,transparent)] text-cat-email"><Mail className="size-5" /></span>
        <div>
          <h1 className="caps text-cat-email">Emails</h1>
          <p className="text-sm text-muted">Revisa una lista de sitios y junta sus correos en una tabla.</p>
        </div>
      </div>
      {error && <Banner tone="warning" title="Algo salió mal">{error}</Banner>}
      {busy && job.kind !== 'emails' && <Banner tone="warning" title="Hay otra extracción corriendo">Espera a que termine o detenla.</Banner>}

      <UrlSource id="em" noun="sitios" pasteLabel="Sitios, uno por línea" placeholder={'tienda.com\nhttps://www.restaurante.pr'}
        onChange={(u, n) => { setUrls(u); setNameHint(n) }} onError={setError} />

      <fieldset className="flex flex-col gap-3 rounded-md bg-surface p-3">
        <legend className="sr-only">Ajustes</legend>
        <Toggle label="Escaneo profundo" description="También revisa las páginas internas (contacto, nosotros…)" checked={deep} onCheckedChange={setDeep} />
        {deep && (
          <>
            <SliderField label="Profundidad" min={1} max={5} unit="niveles" unitLong="niveles" defaultValue={opts.depth} onChange={(v) => setOpts({ ...opts, depth: v })} />
            <SliderField label="Links por página" min={1} max={50} unit="links" unitLong="links" defaultValue={opts.maxLinks} onChange={(v) => setOpts({ ...opts, maxLinks: v })} />
            <Toggle label="Solo el mismo sitio" checked={opts.sameHost} onCheckedChange={(v) => setOpts({ ...opts, sameHost: v })} />
          </>
        )}
        <SliderField label="Espera entre páginas" min={0} max={5000} step={100} unit="ms" unitLong="milisegundos" defaultValue={opts.delayMs} onChange={(v) => setOpts({ ...opts, delayMs: v })} />
      </fieldset>

      <Button size="lg" block icon={<Play className="size-4" />} disabled={!urls.length || busy} onClick={start}>
        {urls.length ? `Buscar emails en ${urls.length} sitios` : 'Buscar emails'}
      </Button>
    </div>
  )
}
