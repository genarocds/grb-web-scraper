import type { ReactNode } from 'react'
import { Dialog, DropdownMenu } from 'radix-ui'
import { X } from 'lucide-react'
import { cn } from './button'

export function Modal({ open, onOpenChange, title, description, children, footer, size = 'md' }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string
  children?: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' }) {
  const w = { sm: 'max-w-[400px]', md: 'max-w-[560px]', lg: 'max-w-[720px]' }[size]
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[var(--z-overlay)] bg-overlay" />
        <Dialog.Content className={cn('fixed left-1/2 top-1/2 z-[var(--z-modal)] w-[calc(100vw-16px)] -translate-x-1/2 -translate-y-1/2 rounded-lg bg-bg shadow-pop', w)}>
          <div className="flex items-start justify-between gap-4 border-b border-border p-4">
            <div>
              <Dialog.Title className="text-md text-default">{title}</Dialog.Title>
              {description && <Dialog.Description className="mt-1 text-sm text-muted">{description}</Dialog.Description>}
            </div>
            <Dialog.Close aria-label="Cerrar" className="rounded-xs text-muted hover:text-default"><X className="size-4" /></Dialog.Close>
          </div>
          {children && <div className="p-4">{children}</div>}
          {footer && <div className="flex justify-end gap-2 border-t border-border p-3">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export type MenuItem = { label: string; icon?: ReactNode; onSelect?: () => void; danger?: boolean; disabled?: boolean; hint?: string } | 'separator'

export function Menu({ trigger, items, label }: { trigger: ReactNode; items: MenuItem[]; label?: string }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content sideOffset={4} align="start" aria-label={label}
          className="z-[var(--z-dropdown)] min-w-48 rounded-md border border-border bg-bg p-1 shadow-pop">
          {items.map((it, i) => it === 'separator'
            ? <DropdownMenu.Separator key={i} className="my-1 h-px bg-border" />
            : (
              <DropdownMenu.Item key={i} disabled={it.disabled} onSelect={it.onSelect}
                className={cn('flex h-8 cursor-default items-center gap-2 rounded-xs px-2 text-base outline-none',
                  'data-[highlighted]:bg-surface-2 data-[disabled]:opacity-50', it.danger ? 'text-danger' : 'text-default')}>
                <span aria-hidden className="text-muted">{it.icon}</span>
                <span className="flex-1">{it.label}</span>
                {it.hint && <span className="text-xs text-muted">{it.hint}</span>}
              </DropdownMenu.Item>
            ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
