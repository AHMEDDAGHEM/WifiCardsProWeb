'use client'

import { useCallback, useEffect, useState } from 'react'
import { Ban, CheckCircle2, CreditCard, RefreshCw, Trash2 } from 'lucide-react'
import { Badge, Button, Card, Input, PageHeader, Select, StatCard } from '@/components/control/ui'
import { toast } from 'sonner'

type RouterMeta = { id: number; name: string; role: string }
type CardRow = { id: string; username: string; profile: string; uptime: string; bytes: string; lastSeen: string; disabled: boolean; status: string }

export default function RouterCardsPage() {
  const [routers, setRouters] = useState<RouterMeta[]>([])
  const [routerId, setRouterId] = useState('')
  const [kind, setKind] = useState<'um' | 'hs'>('um')
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(true)
  const [cards, setCards] = useState<CardRow[]>([])
  const [counts, setCounts] = useState({ new: 0, used: 0, expired: 0, disabled: 0 })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ kind, filter })
      if (routerId) qs.set('routerId', routerId)
      if (q.trim()) qs.set('q', q.trim())
      const res = await fetch(`/api/cards/manage?${qs.toString()}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      setCards(json.cards ?? [])
      if (json.counts) setCounts(json.counts)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر قراءة الكروت')
    } finally {
      setLoading(false)
    }
  }, [routerId, kind, filter, q])

  useEffect(() => {
    fetch('/api/routers')
      .then((r) => r.json())
      .then((d) => {
        const list = (d.routers ?? []).filter((x: RouterMeta) => x.role === 'hotspot')
        setRouters(list)
        if (list.length > 0 && !routerId) setRouterId(String(list[0].id))
      })
  }, [routerId])

  useEffect(() => {
    load()
  }, [load])

  async function doAction(action: string, extra: Record<string, unknown> = {}) {
    if (!routerId) return
    if (action === 'remove_expired' && !confirm(`حذف جميع الكروت المنتهية (${counts.expired}) من الراوتر؟`)) return
    const res = await fetch('/api/cards/manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ routerId: Number(routerId), kind, action, ...extra }),
    })
    const json = await res.json()
    if (res.ok) {
      toast.success(json.message)
      load()
    } else toast.error(json.error || 'فشل الإجراء')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="الكروت في الراوتر"
        description="إدارة مباشرة لجميع كروت اليوزر منجر والهوتسبوت داخل الراوتر مع حذف المنتهي"
        actions={
          <>
            <Select aria-label="الراوتر" value={routerId} onChange={(e) => setRouterId(e.target.value)} className="w-40">
              {routers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
            <Select aria-label="النظام" value={kind} onChange={(e) => setKind(e.target.value as 'um' | 'hs')} className="w-36">
              <option value="um">User Manager</option>
              <option value="hs">Hotspot</option>
            </Select>
            {counts.expired > 0 ? (
              <Button variant="danger" onClick={() => doAction('remove_expired')}>
                <Trash2 className="size-4" />
                حذف المنتهي ({counts.expired})
              </Button>
            ) : null}
            <Button variant="gold" loading={loading} onClick={load}>
              <RefreshCw className="size-4" />
              تحديث
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="كروت جديدة" value={counts.new.toLocaleString()} icon={<CreditCard />} tone="emerald" />
        <StatCard title="كروت مستخدمة" value={counts.used.toLocaleString()} icon={<CreditCard />} tone="sky" />
        <StatCard title="منتهية الصلاحية" value={counts.expired.toLocaleString()} icon={<CreditCard />} tone="gold" />
        <StatCard title="معطّلة" value={counts.disabled.toLocaleString()} icon={<Ban />} tone="rose" />
      </div>

      <Card className="p-5">
        <div className="mb-4 flex flex-wrap gap-3">
          <Input placeholder="بحث برقم الكرت أو الباقة..." value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
          <Select aria-label="الحالة" value={filter} onChange={(e) => setFilter(e.target.value)} className="w-36">
            <option value="all">الكل</option>
            <option value="new">جديد</option>
            <option value="used">مستخدم</option>
            <option value="expired">منتهي</option>
            <option value="disabled">معطّل</option>
          </Select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="border-b border-primary/10 text-muted-foreground">
                <th className="py-2">الحالة</th>
                <th className="py-2">رقم الكرت</th>
                <th className="py-2">الباقة</th>
                <th className="py-2">المدة</th>
                <th className="py-2">الاستهلاك</th>
                <th className="py-2">آخر ظهور</th>
                <th className="py-2">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {cards.map((c) => (
                <tr key={c.id} className="border-b border-primary/5">
                  <td className="py-2">
                    <Badge tone={c.status === 'جديد' ? 'ok' : c.status === 'مستخدم' ? 'info' : c.status === 'منتهي' ? 'warn' : 'bad'}>
                      {c.status}
                    </Badge>
                  </td>
                  <td className="py-2 font-bold text-primary-dark" dir="ltr">{c.username}</td>
                  <td className="py-2">{c.profile}</td>
                  <td className="py-2 tabular-nums">{c.uptime}</td>
                  <td className="py-2 tabular-nums">{c.bytes}</td>
                  <td className="py-2 tabular-nums" dir="ltr">{c.lastSeen}</td>
                  <td className="flex gap-1.5 py-2">
                    <Button size="sm" variant="outline" onClick={() => doAction('toggle', { id: c.id, disabled: !c.disabled })}>
                      {c.disabled ? <CheckCircle2 className="size-3.5" /> : <Ban className="size-3.5" />}
                      {c.disabled ? 'تفعيل' : 'تعطيل'}
                    </Button>
                    <Button size="icon" variant="danger" aria-label="حذف" onClick={() => doAction('delete', { id: c.id })}>
                      <Trash2 className="size-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
