'use client'

import { useEffect, useState } from 'react'
import { Ban, CheckCircle2, RotateCcw, Search, Trash2, UserX } from 'lucide-react'
import { Badge, Button, Card, Input, PageHeader, Select } from '@/components/control/ui'
import { toast } from 'sonner'

type RouterMeta = { id: number; name: string; role: string }
type CardDetails = {
  routerId: number
  routerName: string
  username: string
  system: string
  profile: string
  disabled: boolean
  uptimeUsed: string
  downloadUsed: string
  uploadUsed: string
  lastSeen: string
  sharedUsers: string
  activatedAt: string | null
  dateSource: string | null
  price: number | null
  active: { id: string; ip: string; mac: string; server: string; uptime: string } | null
  sessions: Array<{ from: string; till: string; uptime: string; nasPort: string; ip: string; mac: string; cause: string; active: boolean; bytes: string }>
  diagnosis: Array<{ tone: 'ok' | 'warn' | 'bad'; text: string }>
  umId: string | null
  hsId: string | null
}

export default function SearchCardPage() {
  const [routers, setRouters] = useState<RouterMeta[]>([])
  const [routerId, setRouterId] = useState('')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [acting, setActing] = useState(false)
  const [card, setCard] = useState<CardDetails | null>(null)

  useEffect(() => {
    fetch('/api/routers')
      .then((r) => r.json())
      .then((d) => {
        const list = (d.routers ?? []).filter((x: RouterMeta) => x.role === 'hotspot')
        setRouters(list)
        if (list.length > 0) setRouterId(String(list[0].id))
      })
  }, [])

  async function doSearch(e?: React.FormEvent) {
    e?.preventDefault()
    if (!query.trim()) return
    setLoading(true)
    try {
      const qs = new URLSearchParams({ q: query.trim() })
      if (routerId) qs.set('routerId', routerId)
      const res = await fetch(`/api/cards/lookup?${qs.toString()}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'فشل البحث')
      setCard(json)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر البحث')
    } finally {
      setLoading(false)
    }
  }

  async function doAction(action: string) {
    if (!card) return
    if (action === 'delete' && !confirm(`هل أنت متأكد من حذف الكرت ${card.username} نهائياً؟`)) return
    setActing(true)
    try {
      const res = await fetch('/api/cards/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routerId: card.routerId,
          action,
          username: card.username,
          umId: card.umId,
          hsId: card.hsId,
          activeId: card.active?.id ?? null,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      toast.success('تم تنفيذ الإجراء بنجاح')
      doSearch()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل تنفيذ الإجراء')
    } finally {
      setActing(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="البحث الشامل وتشخيص الكرت" description="ابحث برقم الكرت أو عنوان IP أو MAC لعرض حالته الحقيقية وتشخيصه والتحكم به فوراً" />

      <Card className="p-5">
        <form onSubmit={doSearch} className="flex flex-wrap gap-3">
          <Select aria-label="الراوتر" value={routerId} onChange={(e) => setRouterId(e.target.value)} className="w-44">
            {routers.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
          <Input
            placeholder="أدخل رقم الكرت أو IP (مثل 10.0.35.60) أو MAC..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-64 flex-1"
            dir="ltr"
          />
          <Button type="submit" variant="gold" loading={loading}>
            <Search className="size-4" />
            فحص الكرت
          </Button>
        </form>
      </Card>

      {card ? (
        <>
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold text-primary-dark" dir="ltr">
                    {card.username}
                  </h2>
                  <Badge tone="info">{card.system}</Badge>
                  <Badge tone={card.disabled ? 'bad' : 'ok'}>{card.disabled ? 'معطّل' : 'مفعّل'}</Badge>
                  {card.active ? <Badge tone="ok">متصل الآن</Badge> : null}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {card.diagnosis.map((d, i) => (
                    <Badge key={i} tone={d.tone}>
                      {d.text}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {card.active ? (
                  <Button size="sm" variant="outline" loading={acting} onClick={() => doAction('kick')}>
                    <UserX className="size-4" />
                    طرد الجلسة
                  </Button>
                ) : null}
                {card.disabled ? (
                  <Button size="sm" variant="primary" loading={acting} onClick={() => doAction('enable')}>
                    <CheckCircle2 className="size-4" />
                    تفعيل
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" loading={acting} onClick={() => doAction('disable')}>
                    <Ban className="size-4" />
                    تعطيل
                  </Button>
                )}
                {card.hsId ? (
                  <Button size="sm" variant="outline" loading={acting} onClick={() => doAction('reset')}>
                    <RotateCcw className="size-4" />
                    تصفير العدادات
                  </Button>
                ) : null}
                <Button size="sm" variant="danger" loading={acting} onClick={() => doAction('delete')}>
                  <Trash2 className="size-4" />
                  حذف
                </Button>
              </div>
            </div>

            <div className="mt-5 grid gap-4 border-t border-primary/10 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-xs text-muted-foreground">الباقة / الأجهزة المسموحة</p>
                <p className="font-bold text-primary-dark">
                  {card.profile} ({card.sharedUsers} أجهزة)
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">الوقت المستخدم</p>
                <p className="font-bold tabular-nums">{card.uptimeUsed}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">التحميل / الرفع المستهلك</p>
                <p className="font-bold tabular-nums">
                  {card.downloadUsed} ↓ / {card.uploadUsed} ↑
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">تاريخ التفعيل الفعلي / آخر ظهور</p>
                <p className="font-bold tabular-nums">
                  {card.activatedAt ? new Date(card.activatedAt).toLocaleString('ar-YE') : card.lastSeen}
                </p>
              </div>
            </div>

            {card.active ? (
              <div className="mt-4 rounded-xl bg-emerald-50/70 p-3 text-xs text-emerald-900">
                متصل حالياً: <strong>{card.active.ip}</strong> · MAC: <strong dir="ltr">{card.active.mac}</strong> · السيرفر: <strong>{card.active.server}</strong> · مدة الجلسة: <strong>{card.active.uptime}</strong>
              </div>
            ) : null}
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 font-bold text-primary-dark">آخر الجلسات المسجلة على الراوتر</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-primary/10 text-muted-foreground">
                    <th className="py-2">البداية</th>
                    <th className="py-2">النهاية</th>
                    <th className="py-2">المدة</th>
                    <th className="py-2">الفيلان / NAS</th>
                    <th className="py-2">MAC / IP</th>
                    <th className="py-2">الحجم</th>
                    <th className="py-2">سبب الخروج</th>
                  </tr>
                </thead>
                <tbody>
                  {card.sessions.map((s, idx) => (
                    <tr key={idx} className="border-b border-primary/5">
                      <td className="py-2 tabular-nums" dir="ltr">{s.from}</td>
                      <td className="py-2 tabular-nums" dir="ltr">{s.active ? 'نشط الآن' : s.till}</td>
                      <td className="py-2 tabular-nums">{s.uptime}</td>
                      <td className="py-2 font-semibold">{s.nasPort || '—'}</td>
                      <td className="py-2 tabular-nums" dir="ltr">{s.mac} ({s.ip})</td>
                      <td className="py-2 tabular-nums">{s.bytes}</td>
                      <td className="py-2">{s.cause || '—'}</td>
                    </tr>
                  ))}
                  {card.sessions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-muted-foreground">
                        لا توجد جلسات محفوظة حالياً لهذا الكرت.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : null}
    </div>
  )
}
