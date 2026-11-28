import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Checkbox as RCheckbox, Slider, Switch, ToggleGroup } from 'radix-ui'
import { Check, Minus } from 'lucide-react'
import { cn } from './button'

export function Field({ label, hint, error, children, id }: { label: string; hint?: string; error?: string; id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-default">{label}</label>
      {children}
      {error ? <p id={`${id}-err`} className="text-xs text-danger">{error}</p>
        : hint ? <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p> : null}
    </div>
  )
}

export function Input({ label, hint, error, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  const id = useId()
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <input
        id={id}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
        className={cn(
          'h-8 rounded-sm border border-border-input bg-bg px-2.5 text-base text-default placeholder:text-text-muted',
          'focus:border-accent focus:outline-2 focus:outline-focus focus:outline-offset-1',
          'aria-invalid:border-danger disabled:bg-surface disabled:opacity-60 read-only:bg-surface', className)}
        {...rest}
      />
    </Field>
  )
}

export function Toggle({ label, description, checked, onCheckedChange, disabled }: {
  label: string; description?: string; checked: boolean; onCheckedChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex flex-col">
        <label htmlFor={id} className="text-base text-default">{label}</label>
        {description && <span id={`${id}-d`} className="text-xs text-muted">{description}</span>}
      </div>
      <Switch.Root id={id} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled}
        aria-describedby={description ? `${id}-d` : undefined}
        className="relative mt-0.5 h-5 w-9 shrink-0 rounded-pill bg-border-input transition-colors data-[state=checked]:bg-accent disabled:opacity-50">
        <Switch.Thumb className="block size-4 translate-x-0.5 rounded-pill bg-bg shadow-card transition-transform duration-[var(--duration-fast)] data-[state=checked]:translate-x-[18px]" />
      </Switch.Root>
    </div>
  )
}

export type TriState = boolean | 'indeterminate'
export function Checkbox({ label, checked, onCheckedChange, disabled }: {
  label: ReactNode; checked: TriState; onCheckedChange?: (v: TriState) => void; disabled?: boolean }) {
  const id = useId()
  return (
    <div className="flex items-center gap-2">
      <RCheckbox.Root id={id} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled}
        className="flex size-4 shrink-0 items-center justify-center rounded-xs border border-border-input bg-bg data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=indeterminate]:border-accent data-[state=indeterminate]:bg-accent disabled:opacity-50">
        <RCheckbox.Indicator className="text-on-accent">
          {checked === 'indeterminate' ? <Minus className="size-3" strokeWidth={3} /> : <Check className="size-3" strokeWidth={3} />}
        </RCheckbox.Indicator>
      </RCheckbox.Root>
      <label htmlFor={id} className="text-base text-default">{label}</label>
    </div>
  )
}

export function Segmented<T extends string>({ label, value, onChange, options }: {
  label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: ReactNode; disabled?: boolean }[] }) {
  return (
    <ToggleGroup.Root type="single" aria-label={label} value={value} onValueChange={(v) => v && onChange(v as T)}
      className="inline-flex w-full rounded-sm bg-surface-2 p-0.5">
      {options.map((o) => (
        <ToggleGroup.Item key={o.value} value={o.value} disabled={o.disabled}
          className="flex h-7 flex-1 items-center justify-center gap-1.5 rounded-xs px-2 text-xs text-muted data-[state=on]:bg-bg data-[state=on]:text-default data-[state=on]:shadow-card hover:text-default disabled:opacity-50">
          {o.icon}{o.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}

export function SliderField({ label, min, max, step = 1, unit, unitLong, defaultValue, onChange }: {
  label: string; min: number; max: number; step?: number; unit: string; unitLong: string; defaultValue: number; onChange?: (v: number) => void }) {
  const [v, setV] = useState(defaultValue)
  const [draft, setDraft] = useState(String(defaultValue))
  const id = useId()
  const commit = (raw: string) => {
    const n = Math.min(max, Math.max(min, Number(raw) || min))
    setV(n); setDraft(String(n)); onChange?.(n)
  }
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-xs text-default">{label}</label>
        <span className="text-xs text-muted">{min}–{max} {unit}</span>
      </div>
      <div className="flex items-center gap-3">
        <Slider.Root value={[v]} min={min} max={max} step={step} onValueChange={([n = min]) => { setV(n); setDraft(String(n)); onChange?.(n) }}
          className="relative flex h-5 flex-1 touch-none items-center select-none">
          <Slider.Track className="relative h-1 grow rounded-pill bg-surface-2"><Slider.Range className="absolute h-full rounded-pill bg-accent" /></Slider.Track>
          <Slider.Thumb aria-label={label} aria-valuetext={`${v} ${unitLong}`} className="block size-4 rounded-pill border-2 border-accent bg-bg shadow-card" />
        </Slider.Root>
        <div className="flex h-8 w-24 items-center rounded-sm border border-border-input bg-bg focus-within:border-accent focus-within:outline-2 focus-within:outline-focus focus-within:outline-offset-1">
          <input id={id} inputMode="numeric" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={(e) => commit(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && commit((e.target as HTMLInputElement).value)}
            className="w-full bg-transparent px-2 text-base tabular-nums outline-none" />
          <span className="pr-2 text-xs text-muted">{unit}</span>
        </div>
      </div>
    </div>
  )
}
