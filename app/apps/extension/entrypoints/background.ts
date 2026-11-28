// Service worker: orquesta el selector y las extracciones, escribe en IndexedDB y avisa a la UI.
// El estado del trabajo vive en storage.session para sobrevivir a reinicios del service worker.

import { collectImages, crawlEmails } from '@replica/engine'
import { pageSupport, type Broadcast, type DownloadState, type JobState, type ResumeState, type ToBackground, type ToContent } from '@replica/shared'
import { appendRows, createTable, db } from '../lib/db'

const PICKER_FILE = '/content-scripts/picker.js'

export default defineBackground(() => {
  browser.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {})

  let job: JobState = { status: 'idle', rows: 0, pages: 0 }
  let jobConfig: Extract<ToBackground, { type: 'job:start' }> | null = null
  const ready = browser.storage.session.get(['job', 'jobConfig']).then((s) => {
    if (s.job) job = s.job as JobState
    if (s.jobConfig) jobConfig = s.jobConfig as typeof jobConfig
  })

  const broadcast = (m: Broadcast) => browser.runtime.sendMessage(m).catch(() => {})
  const setJob = async (patch: Partial<JobState>) => {
    job = { ...job, ...patch }
    await browser.storage.session.set({ job })
    broadcast({ type: 'ui:job', state: job })
  }
  const toTab = (tabId: number, m: ToContent) => browser.tabs.sendMessage(tabId, m)

  async function inject(tabId: number) {
    await browser.scripting.executeScript({ target: { tabId }, files: [PICKER_FILE] })
  }

  async function startRun(resume?: ResumeState) {
    if (!jobConfig || !job.jobId || !job.tableId) return
    const { tabId, target, loadMore, speed } = jobConfig
    await inject(tabId)
    await toTab(tabId, { type: 'run', job: { jobId: job.jobId, tableId: job.tableId, tabId, target, loadMore, speed }, resume })
  }

  // Descargas de imágenes: de a 3, sin diálogo, a una carpeta en Descargas. Siguen aunque se cierre el panel.
  // shortcut: cuenta como hecha cuando Chrome acepta la descarga, no cuando termina; usar downloads.onChanged si hace falta.
  let dl: DownloadState = { status: 'idle', total: 0, done: 0, failed: 0 }
  async function runDownloads(folder: string, items: { url: string; name: string }[]) {
    dl = { status: 'running', total: items.length, done: 0, failed: 0, folder }
    broadcast({ type: 'ui:images', state: dl })
    const queue = [...items]
    const worker = async () => {
      for (let it = queue.shift(); it && dl.status === 'running'; it = queue.shift()) {
        try { await browser.downloads.download({ url: it.url, filename: `${folder}/${it.name}`, conflictAction: 'uniquify', saveAs: false }); dl.done++ }
        catch { dl.failed++ }
        broadcast({ type: 'ui:images', state: dl })
      }
    }
    await Promise.all([worker(), worker(), worker()])
    if (dl.status === 'running') dl = { ...dl, status: 'done' }
    broadcast({ type: 'ui:images', state: dl })
  }

  // Emails: los sitios van uno por uno y en orden (una fila por sitio, como los pegó el usuario).
  // shortcut: lee el HTML con fetch, sin ejecutar JavaScript; los sitios que pintan los correos con JS no salen. Mejora: pestañas en segundo plano.
  async function fetchPage(url: string) {
    const res = await fetch(url, { redirect: 'follow', credentials: 'omit', signal: AbortSignal.timeout(15000) })
    const type = res.headers.get('content-type') ?? ''
    return { ok: res.ok && /html|text\/plain/i.test(type), status: res.ok && !/html|text/i.test(type) ? 415 : res.status, text: res.ok ? await res.text() : '' }
  }
  async function runEmails(tableId: string, urls: string[], options: Parameters<typeof crawlEmails>[1]) {
    let found = 0
    const stop = () => job.status !== 'running'
    for (const url of urls) {
      if (stop()) break
      const sup = pageSupport(url)
      const r = sup.ok ? await crawlEmails(url, options, fetchPage, stop) : { emails: [], pages: 0, error: sup.reason }
      found += r.emails.length
      await appendRows(tableId, [{ url, emails: r.emails.join(', '), count: String(r.emails.length), status: r.error ?? `OK · ${r.pages} páginas` }])
      await setJob({ rows: job.rows + 1, pages: job.pages + r.pages })
    }
    const stopped = job.status === 'stopping'
    await setJob({ status: stopped ? 'stopped' : 'done', finishedAt: Date.now(), endReason: `${job.rows} de ${urls.length} sitios · ${found} emails` })
  }

  // Mantiene vivo el service worker mientras el content script corre (el puerto abierto cuenta como actividad).
  browser.runtime.onConnect.addListener((port) => {
    if (port.name !== 'job-keepalive') return
    port.onMessage.addListener(() => {})
  })

  browser.runtime.onMessage.addListener((raw, sender, reply) => {
    const msg = raw as ToBackground
    const handle = async (): Promise<unknown> => {
      await ready
      switch (msg.type) {
        case 'job:get': return job

        case 'pick:start': {
          const tab = await browser.tabs.get(msg.tabId)
          const sup = pageSupport(tab.url)
          if (!sup.ok) return { ok: false, reason: sup.reason }
          try { await inject(msg.tabId) } catch (e) { return { ok: false, reason: 'No se pudo acceder a esta página. Recárgala e intenta otra vez.' } }
          await toTab(msg.tabId, { type: 'pick', mode: msg.mode })
          await browser.tabs.update(msg.tabId, { active: true })
          if (msg.mode === 'list') await setJob({ status: 'picking', tabId: msg.tabId, rows: 0, pages: 0, error: undefined, endReason: undefined })
          return { ok: true }
        }
        case 'pick:cancel': {
          await toTab(msg.tabId, { type: 'pick:cancel' }).catch(() => {})
          if (job.status === 'picking') await setJob({ status: 'idle' })
          return
        }
        case 'cs:pickCancelled': {
          if (job.status === 'picking') await setJob({ status: 'idle' })
          broadcast({ type: 'ui:pickCancelled' })
          return
        }
        case 'cs:picked': {
          const r = msg.result
          const host = (() => { try { return new URL(r.url).hostname.replace(/^www\./, '') } catch { return '' } })()
          const table = await createTable({ name: (r.title || host || 'Lista').slice(0, 80), tool: 'list', sourceUrl: r.url, favicon: r.favicon, columns: r.columns })
          const added = await appendRows(table.id, r.preview, r.columns)
          await setJob({ status: 'preview', tableId: table.id, tabId: sender.tab?.id, rows: added, pages: 1 })
          broadcast({ type: 'ui:picked', tableId: table.id, result: r })
          return
        }
        case 'cs:buttonPicked': {
          broadcast({ type: 'ui:buttonPicked', selector: msg.selector, label: msg.label })
          return
        }
        case 'job:start': {
          if (job.status === 'running') return { ok: false, reason: 'Ya hay una extracción corriendo.' }
          jobConfig = msg
          const jobId = crypto.randomUUID()
          await browser.storage.session.set({ jobConfig })
          await setJob({ status: 'running', kind: 'list', total: undefined, jobId, tableId: msg.tableId, tabId: msg.tabId, pages: 1, startedAt: Date.now(), finishedAt: undefined, error: undefined, endReason: undefined })
          try { await startRun() } catch (e) {
            await setJob({ status: 'error', error: 'No se pudo iniciar en esta página. Recárgala e intenta otra vez.', finishedAt: Date.now() })
          }
          return { ok: true }
        }
        case 'emails:start': {
          if (job.status === 'running' || job.status === 'stopping') return { ok: false, reason: 'Ya hay una extracción corriendo.' }
          const table = await createTable({ name: msg.name, tool: 'email', columns: [
            { key: 'url', name: 'URL', type: 'link' }, { key: 'emails', name: 'Emails', type: 'email' },
            { key: 'count', name: 'Cantidad', type: 'number' }, { key: 'status', name: 'Estado', type: 'text' }] })
          await setJob({ status: 'running', kind: 'emails', jobId: crypto.randomUUID(), tableId: table.id, tabId: undefined, rows: 0, pages: 0, total: msg.urls.length,
            startedAt: Date.now(), finishedAt: undefined, error: undefined, endReason: undefined })
          runEmails(table.id, msg.urls, msg.options)
          return { ok: true, tableId: table.id }
        }
        case 'job:stop': {
          if (job.kind === 'emails' && job.status === 'running') { await setJob({ status: 'stopping' }); return }
          if (job.status !== 'running' || !job.tabId) return
          await setJob({ status: 'stopping' })
          await toTab(job.tabId, { type: 'stop' }).catch(async () => { await setJob({ status: 'stopped', endReason: 'Detenido', finishedAt: Date.now() }) })
          return
        }
        case 'cs:rows': {
          if (msg.jobId !== job.jobId || !job.tableId) return
          await appendRows(job.tableId, msg.items, msg.columns)
          const t = await db.tableMeta.get(job.tableId)
          await setJob({ rows: t?.rowCount ?? job.rows, pages: Math.max(job.pages, msg.page) })
          return
        }
        case 'cs:navigating': {
          if (msg.jobId !== job.jobId) return
          await browser.storage.session.set({ [`resume:${msg.jobId}`]: msg.state })
          await setJob({ pages: Math.max(job.pages, msg.page - 1) })
          return
        }
        case 'cs:done': {
          if (msg.jobId !== job.jobId) return
          const stopped = job.status === 'stopping' || msg.reason === 'Detenido'
          await setJob({ status: stopped ? 'stopped' : 'done', endReason: msg.reason, finishedAt: Date.now() })
          await browser.storage.session.remove(`resume:${msg.jobId}`)
          return
        }
        case 'cs:error': {
          if (msg.jobId !== job.jobId) return
          await setJob({ status: 'error', error: msg.error, finishedAt: Date.now() })
          return
        }
        case 'images:scan': {
          const tab = await browser.tabs.get(msg.tabId)
          const sup = pageSupport(tab.url)
          if (!sup.ok) return { ok: false, reason: sup.reason }
          try {
            const [res] = await browser.scripting.executeScript({ target: { tabId: msg.tabId }, func: collectImages, args: [msg.autoScroll] })
            return { ok: true, images: res?.result ?? [], title: tab.title, url: tab.url }
          } catch { return { ok: false, reason: 'No se pudo leer esta página. Recárgala e intenta otra vez.' } }
        }
        case 'images:download': {
          if (dl.status === 'running') return { ok: false, reason: 'Ya hay una descarga en curso.' }
          runDownloads(msg.folder, msg.items)
          return { ok: true }
        }
        case 'images:cancel': {
          if (dl.status === 'running') dl = { ...dl, status: 'cancelled' }
          broadcast({ type: 'ui:images', state: dl })
          return
        }
        case 'table:open': {
          const base = browser.runtime.getURL('/datatable.html')
          const url = msg.tableId ? `${base}?table=${encodeURIComponent(msg.tableId)}` : base
          const [existing] = await browser.tabs.query({ url: base + '*' })
          if (existing?.id) await browser.tabs.update(existing.id, { url, active: true })
          else await browser.tabs.create({ url })
          return
        }
      }
    }
    handle().then(reply, (e) => reply({ ok: false, reason: String(e?.message ?? e) }))
    return true
  })

  // Paginación con recarga completa: cuando la pestaña termina de cargar y el content script ya no responde,
  // se vuelve a inyectar y se reanuda con el estado guardado justo antes del clic.
  browser.tabs.onUpdated.addListener(async (tabId, info) => {
    await ready
    if (info.status !== 'complete' || job.status !== 'running' || tabId !== job.tabId || !job.jobId) return
    const alive = await browser.tabs.sendMessage(tabId, { type: 'ping' }).catch(() => null) as { running?: boolean } | null
    if (alive?.running) return
    const key = `resume:${job.jobId}`
    const resume = (await browser.storage.session.get(key))[key] as ResumeState | undefined
    if (!resume) { await setJob({ status: 'error', error: 'La página se recargó y no se pudo continuar.', finishedAt: Date.now() }); return }
    try { await startRun(resume) } catch { await setJob({ status: 'error', error: 'No se pudo continuar en la página nueva.', finishedAt: Date.now() }) }
  })

  // Si cierran la pestaña a mitad de la extracción, se conserva lo extraído.
  browser.tabs.onRemoved.addListener(async (tabId) => {
    await ready
    if ((job.status === 'running' || job.status === 'stopping') && tabId === job.tabId) {
      await setJob({ status: 'stopped', endReason: 'Se cerró la pestaña', finishedAt: Date.now() })
    }
  })
})
