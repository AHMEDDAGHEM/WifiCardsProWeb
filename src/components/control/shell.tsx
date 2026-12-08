'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Activity,
  BarChart3,
  Cable,
  Cpu,
  CreditCard,
  Gauge,
  Layers,
  Menu,
  Network,
  Printer,
  Radio,
  Router,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Wallet,
  Wifi,
  X,
} from 'lucide-react'
import { cn } from '@/lib/cn'

type NavItem = { href: string; label: string; icon: typeof Activity }

const NAV: NavItem[] = [
  { href: '/', label: 'مركز المراقبة (NOC)', icon: Activity },
  { href: '/sales', label: 'المبيعات والدقة', icon: BarChart3 },
  { href: '/generate', label: 'توليد واستيراد الكروت', icon: Sparkles },
  { href: '/batches', label: 'الدفعات والطباعة', icon: Printer },
  { href: '/cards', label: 'الكروت في الراوتر', icon: CreditCard },
  { href: '/packages', label: 'الباقات والبروفايلات', icon: Layers },
  { href: '/search', label: 'البحث عن كرت', icon: Search },
  { href: '/wan', label: 'المودمات والدامج', icon: Gauge },
  { href: '/vlans', label: 'الفيلانات والأبراج', icon: Network },
  { href: '/consumers', label: 'السحبيات والطوابير', icon: Cpu },
  { href: '/ppp', label: 'مشتركو PPPoE', icon: Cable },
  { href: '/security', label: 'الأمان والحماية', icon: ShieldCheck },
  { href: '/debts', label: 'نقاط البيع والديون', icon: Wallet },
  { href: '/routers', label: 'الراوترات والربط', icon: Router },
  { href: '/settings', label: 'الإعدادات والأتمتة', icon: Settings },
]

const MOBILE = ['/', '/sales', '/wan', '/consumers']

function isActive(path: string, href: string) {
  return href === '/' ? path === '/' : path.startsWith(href)
}

export default function ControlShell({ children }: { children: ReactNode }) {
  const path = usePathname()
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [path])

  const nav = (
    <nav aria-label="أقسام لوحة التحكم" className="flex-1 space-y-1 overflow-y-auto px-3">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = isActive(path, href)
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.93rem] font-medium transition-colors',
              active
                ? 'bg-white/[0.12] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                : 'text-white/70 hover:bg-white/[0.06] hover:text-white'
            )}
          >
            <Icon className={cn('size-5 shrink-0', active && 'text-accent-soft')} aria-hidden />
            <span className="flex-1 truncate">{label}</span>
          </Link>
        )
      })}
    </nav>
  )

  const brand = (
    <div className="flex items-center gap-3 px-5 py-5">
      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-primary-dark shadow-sm">
        <Wifi className="size-5" aria-hidden />
      </div>
      <div className="leading-tight">
        <p className="font-bold text-white">WifiCardsPro</p>
        <p className="text-xs text-white/55">مركز الشبكات والمبيعات</p>
      </div>
    </div>
  )

  const foot = (
    <div className="border-t border-white/10 p-4 text-xs text-white/55">
      <div className="flex items-center gap-2">
        <Radio className="size-4 text-aqua" aria-hidden />
        <span>وضع التشغيل المحلي (LAN / VPN)</span>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside className="hidden w-64 shrink-0 flex-col bg-primary-dark text-white lg:flex">
        {brand}
        {nav}
        {foot}
      </aside>

      {open ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-primary-dark/60 backdrop-blur-xs" onClick={() => setOpen(false)} />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-primary-dark text-white shadow-2xl">
            <div className="flex items-center justify-between pe-3">
              {brand}
              <button
                type="button"
                aria-label="إغلاق القائمة"
                onClick={() => setOpen(false)}
                className="grid size-10 place-items-center rounded-xl text-white/70 hover:bg-white/10 hover:text-white"
              >
                <X className="size-5" />
              </button>
            </div>
            {nav}
            {foot}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-primary/10 bg-white/80 px-4 py-3 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2.5">
            <div className="grid size-9 place-items-center rounded-xl bg-primary text-white">
              <Wifi className="size-4" />
            </div>
            <span className="font-bold text-primary-dark">WifiCardsPro NOC</span>
          </div>
          <button
            type="button"
            aria-label="فتح القائمة"
            onClick={() => setOpen(true)}
            className="grid size-10 place-items-center rounded-xl border border-primary/15 bg-white text-primary-dark"
          >
            <Menu className="size-5" />
          </button>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-24 sm:p-6 lg:p-8 lg:pb-8">{children}</main>

        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-primary/10 bg-white/95 backdrop-blur-md lg:hidden">
          {NAV.filter((n) => MOBILE.includes(n.href)).map(({ href, label, icon: Icon }) => {
            const active = isActive(path, href)
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  'flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold',
                  active ? 'text-primary' : 'text-muted-foreground'
                )}
              >
                <Icon className="size-5" />
                <span className="truncate max-w-[72px]">{label.split(' ')[0]}</span>
              </Link>
            )
          })}
        </nav>
      </div>
    </div>
  )
}
