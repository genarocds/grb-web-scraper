import { useState, type ReactNode } from 'react'
import { Accordion as RAccordion, Tabs as RTabs } from 'radix-ui'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { cn } from './button'
import { Badge } from './feedback'
import { Checkbox, type TriState } from './form'

export type Cat = 'list' | 'page' | 'email' | 'image' | 'shopify' | 'social' | 'text'

/* Medido: tarjeta en una columna, tile de ícono 36px con fondo y borde teñidos del color de la categoría,
   título en mayúsculas (caps) del color de la categoría, descripción en text-muted y una barra corta de acento. */
export function ToolCard({ icon, title, body, cat, badge, disabled, disabledReason, selected, onClick }: {
  icon: ReactNode; title: string; body: string; cat: Cat; badge?: ReactNode; disabled?: boolean; disabledReason?: string; selected?: boolean; onClick?: () => void }) {
  const c = `var(--color-cat-${cat})`
  return (
    <button onClick={onClick} disabled={disabled} aria-pressed={selected}
      style={{ ['--c' as string]: c, minHeight: 'var(--size-tool-card-min-h)', padding: 'var(--size-tool-card-pad)', gap: 'var(--size-tool-card-gap)' }}
      className="group flex w-full items-start rounded-lg border bg-surface text-left transition-colors
        border-[color-mix(in_oklab,var(--c)_22%,transparent)] hover:border-[color-mix(in_oklab,var(--c)_60%,transparent)]
        aria-pressed:outline-2 aria-pressed:outline-focus aria-pressed:outline-offset-2
        disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:border-border">
      <span aria-hidden className="flex shrink-0 items-center justify-center rounded-md border text-[var(--c)]
        bg-[color-mix(in_oklab,var(--c)_12%,transparent)] border-[color-mix(in_oklab,var(--c)_28%,transparent)]"
        style={{ width: 'var(--size-tool-tile)', height: 'var(--size-tool-tile)' }}>{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center justify-between gap-2"><span className="caps truncate text-[var(--c)]">{title}</span>{badge}</span>
        <span className="line-clamp-2 text-sm text-muted">{disabled ? disabledReason : body}</span>
        <span aria-hidden className="mt-1 h-0.5 w-6 rounded-pill bg-[color-mix(in_oklab,var(--c)_45%,transparent)]" />
      </span>
    </button>
  )
}

export function Tabs({ label, tabs }: { label: string; tabs: { value: string; label: string; content: ReactNode }[] }) {
  return (
    <RTabs.Root defaultValue={tabs[0]?.value}>
      <RTabs.List aria-label={label} className="flex gap-1 border-b border-border">
        {tabs.map((t) => (
          <RTabs.Trigger key={t.value} value={t.value}
            className="-mb-px h-8 border-b-2 border-transparent px-2.5 text-sm text-muted hover:text-default data-[state=active]:border-accent data-[state=active]:font-semibold data-[state=active]:text-default">
            {t.label}
          </RTabs.Trigger>
        ))}
      </RTabs.List>
      {tabs.map((t) => <RTabs.Content key={t.value} value={t.value} className="pt-3">{t.content}</RTabs.Content>)}
    </RTabs.Root>
  )
}

export function ConfigAccordion({ groups }: { groups: { value: string; title: string; summary: string; error?: boolean; content: ReactNode }[] }) {
  return (
    <RAccordion.Root type="multiple" className="divide-y divide-border rounded-md border border-border">
      {groups.map((g) => (
        <RAccordion.Item key={g.value} value={g.value}>
          <RAccordion.Header>
            <RAccordion.Trigger className="group flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-surface">
              <ChevronRight aria-hidden className="size-4 text-muted transition-transform group-data-[state=open]:rotate-90" />
              <span className="flex-1 text-base font-semibold text-default">{g.title}</span>
              {g.error ? <Badge tone="danger">Revisar</Badge> : <span className="text-xs text-muted">{g.summary}</span>}
            </RAccordion.Trigger>
          </RAccordion.Header>
          <RAccordion.Content className="px-3 pb-3 pl-9">{g.content}</RAccordion.Content>
        </RAccordion.Item>
      ))}
    </RAccordion.Root>
  )
}

/* ── TreeView tri-estado (Sitemap Explorer) */
export type Node = { id: string; label: string; count?: number; children?: Node[] }
const leaves = (n: Node): string[] => (n.children ? n.children.flatMap(leaves) : [n.id])

export function TreeView({ nodes, label }: { nodes: Node[]; label: string }) {
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [open, setOpen] = useState<Set<string>>(new Set(nodes[0] ? [nodes[0].id] : []))
  const state = (n: Node): TriState => {
    const l = leaves(n); const k = l.filter((x) => sel.has(x)).length
    return k === 0 ? false : k === l.length ? true : 'indeterminate'
  }
  const toggle = (n: Node) => {
    const l = leaves(n); const on = state(n) !== true
    setSel((s) => { const x = new Set(s); l.forEach((id) => (on ? x.add(id) : x.delete(id))); return x })
  }
  const render = (n: Node, depth: number): ReactNode => {
    const isOpen = open.has(n.id)
    const st = state(n)
    return (
      <li key={n.id} role="treeitem" aria-expanded={n.children ? isOpen : undefined} aria-checked={st === 'indeterminate' ? 'mixed' : st} aria-selected={false}>
        <div className="flex h-8 items-center gap-1 rounded-xs hover:bg-surface" style={{ paddingLeft: depth * 16 + 4 }}>
          {n.children ? (
            <button aria-label={isOpen ? `Contraer ${n.label}` : `Expandir ${n.label}`}
              onClick={() => setOpen((o) => { const x = new Set(o); isOpen ? x.delete(n.id) : x.add(n.id); return x })}
              className="flex size-5 items-center justify-center rounded-xs text-muted hover:text-default">
              {isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
            </button>
          ) : <span className="size-5" />}
          <Checkbox checked={state(n)} onCheckedChange={() => toggle(n)} label={<span className="font-mono text-sm">{n.label}</span>} />
          {n.count !== undefined && <span className="ml-auto pr-2 text-xs tabular-nums text-muted">{n.count.toLocaleString('es-PR')}</span>}
        </div>
        {n.children && isOpen && <ul role="group">{n.children.map((c) => render(c, depth + 1))}</ul>}
      </li>
    )
  }
  const total = nodes.flatMap(leaves).length
  return (
    <div className="flex flex-col gap-2">
      <p aria-live="polite" className="text-xs text-muted">{sel.size} de {total} grupos seleccionados</p>
      <ul role="tree" aria-label={label} aria-multiselectable className="rounded-md border border-border p-1">{nodes.map((n) => render(n, 0))}</ul>
    </div>
  )
}

