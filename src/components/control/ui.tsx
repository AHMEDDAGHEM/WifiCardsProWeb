import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/cn'

const VARIANT = {
  primary: 'bg-primary text-white hover:bg-primary-dark shadow-sm',
  gold: 'bg-accent text-primary-dark hover:bg-accent-soft shadow-sm',
  outline: 'border border-primary/15 bg-white text-foreground hover:border-primary/30 hover:bg-primary/[0.03]',
  ghost: 'text-muted-foreground hover:bg-primary/[0.06] hover:text-foreground',
  danger: 'border border-red-200 bg-white text-red-700 hover:bg-red-50',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANT
  size?: 'sm' | 'md' | 'icon'
  loading?: boolean
}) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60',
        size === 'md' && 'min-h-11 px-4 text-sm',
        size === 'sm' && 'min-h-9 px-3 text-[0.8rem]',
        size === 'icon' && 'size-10',
        VARIANT[variant],
        className
      )}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  )
}

export const inputClass =
  'block w-full min-h-11 rounded-xl border border-primary/15 bg-white px-3.5 py-2.5 text-[0.95rem] text-foreground placeholder:text-muted-foreground/60 transition-colors focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10'

export function Field({ label, hint, htmlFor, children, className }: { label: string; hint?: string; htmlFor: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-foreground/85">
        {label}
      </label>
      {children}
      {hint ? <p className="mt-1 text-xs leading-5 text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cn(inputClass, p.className)} />
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cn(inputClass, 'pe-8', p.className)} />

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('rounded-2xl border border-primary/10 bg-white shadow-[0_1px_2px_rgba(8,51,45,0.04)]', className)}>{children}</div>
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold text-primary-dark">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}

export function Badge({ tone = 'ok', children }: { tone?: 'ok' | 'warn' | 'bad' | 'info' | 'muted'; children: ReactNode }) {
  const cls = {
    ok: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    warn: 'bg-amber-50 text-amber-800 ring-amber-200',
    bad: 'bg-red-50 text-red-700 ring-red-200',
    info: 'bg-sky-50 text-sky-800 ring-sky-200',
    muted: 'bg-slate-100 text-slate-600 ring-slate-200',
  }[tone]
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', cls)}>{children}</span>
}

export function StatCard({
  title,
  value,
  sub,
  icon,
  tone = 'emerald',
}: {
  title: string
  value: string | number
  sub?: string
  icon: ReactNode
  tone?: 'emerald' | 'gold' | 'sky' | 'rose'
}) {
  const bg = {
    emerald: 'bg-primary/10 text-primary',
    gold: 'bg-accent/15 text-amber-700',
    sky: 'bg-sky-50 text-sky-700',
    rose: 'bg-rose-50 text-rose-700',
  }[tone]
  return (
    <Card className="p-5 transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-muted-foreground">{title}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-primary-dark tabular-nums">{value}</p>
          {sub ? <p className="mt-1 text-xs text-muted-foreground">{sub}</p> : null}
        </div>
        <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl [&>svg]:size-5', bg)}>{icon}</span>
      </div>
    </Card>
  )
}
