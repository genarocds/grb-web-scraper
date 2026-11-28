import type { ReactNode } from 'react'
import { Progress } from 'radix-ui'
import { AlertTriangle, Info, X } from 'lucide-react'
import { cn } from './button'

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger'
const tones: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-muted',
  accent: 'bg-accent-soft text-accent',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
}

export function Badge({ tone = 'neutral', children, srLabel }: { tone?: Tone; children: ReactNode; srLabel?: string }) {
  return (
    <span className={cn('inline-flex h-5 items-center gap-1 rounded-pill px-2 text-2xs font-semibold', tones[tone])}>
      {srLabel && <span className="sr-only">{srLabel}: </span>}{children}
    </span>
  )
}

export type RunStatus = 'queued' | 'running' | 'succeeded' | 'partial' | 'failed' | 'stopped' | 'out_of_credits'
const runMap: Record<RunStatus, { tone: Tone; label: string }> = {
  queued: { tone: 'neutral', label: 'En cola' },
  running: { tone: 'accent', label: 'Corriendo' },
  succeeded: { tone: 'success', label: 'Completada' },
  partial: { tone: 'warning', label: 'Parcial' },
  failed: { tone: 'danger', label: 'Falló' },
  stopped: { tone: 'neutral', label: 'Detenida' },
  out_of_credits: { tone: 'warning', label: 'Sin créditos' },
}
const dot: Record<Tone, string> = { neutral: 'bg-text-muted', accent: 'bg-accent', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger' }

export function RunStatusLabel({ status }: { status: RunStatus }) {
  const s = runMap[status]
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-default">
      <span aria-hidden className={cn('size-2 rounded-pill', dot[s.tone], status === 'running' && 'animate-pulse')} />
      {s.label}
    </span>
  )
}

export function ProgressBar({ value, label, tone = 'accent' }: { value: number | null; label: string; tone?: 'accent' | 'success' | 'danger' | 'warning' }) {
  return (
    <Progress.Root value={value} aria-label={label} className="relative h-1.5 w-full overflow-hidden rounded-pill bg-surface-2">
      <Progress.Indicator
        className={cn('h-full rounded-pill transition-[width] duration-[var(--duration-base)]', dot[tone], value === null && 'w-1/3 animate-pulse')}
        style={value === null ? undefined : { width: `${value}%` }} />
    </Progress.Root>
  )
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-border px-6 py-8 text-center">
      <span aria-hidden className="text-muted">{icon}</span>
      <p className="text-md text-default">{title}</p>
      <p className="max-w-xs text-sm text-muted">{body}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function Banner({ tone = 'info', title, children, onDismiss }: { tone?: 'info' | 'warning'; title: string; children?: ReactNode; onDismiss?: () => void }) {
  const Icon = tone === 'info' ? Info : AlertTriangle
  return (
    <div role="status" className={cn('flex gap-2 rounded-md p-3', tone === 'info' ? 'bg-accent-soft' : 'bg-warning-soft')}>
      <Icon aria-hidden className={cn('mt-0.5 size-4 shrink-0', tone === 'info' ? 'text-accent' : 'text-warning')} />
      <div className="flex-1 text-sm text-default"><p className="font-semibold">{title}</p>{children}</div>
      {onDismiss && <button aria-label="Cerrar aviso" onClick={onDismiss} className="self-start rounded-xs text-muted hover:text-default"><X className="size-4" /></button>}
    </div>
  )
}

export function CreditMeter({ used, total }: { used: number; total: number }) {
  const left = total - used
  const pct = (left / total) * 100
  const tone = pct === 0 ? 'danger' : pct < 10 ? 'warning' : 'accent'
  const fmt = (n: number) => n.toLocaleString('es-PR')
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <span className="text-xs text-muted">Créditos cloud</span>
        <span className="text-sm tabular-nums text-default"><strong>{fmt(left)}</strong> / {fmt(total)}</span>
      </div>
      <div role="meter" aria-label="Créditos cloud restantes" aria-valuemin={0} aria-valuemax={total} aria-valuenow={left} aria-valuetext={`${fmt(left)} de ${fmt(total)} créditos`}>
        <ProgressBar value={pct} label="Créditos restantes" tone={tone} />
      </div>
    </div>
  )
}
