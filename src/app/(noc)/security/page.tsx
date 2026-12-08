'use client'

import { useCallback, useEffect, useState } from 'react'
import { Ban, CheckCircle2, Power, RefreshCw, ShieldAlert, ShieldCheck, Trash2, Wrench } from 'lucide-react'
import { Badge, Button, Card, Input, PageHeader, Select, StatCard } from '@/components/control/ui'
import { toast } from 'sonner'

type RouterMeta = { id: number; name: string; role: string }
type SecData = {
  routerId: number
  routerName: string
  failedLogins: Array<{ time: string; topics: string; message: string }>
  guessers: Array<{ id: string; address: string; comment: string; timeout: string }>
  bindings: Array<{ id: string; mac: string; address: string; type: string; comment: string; disabled: boolean }>
  conflicts: Array<{ id: string; address: string; mac: string; server: string }>
  schedulers: Array<{ id: string; name: string; interval: string; nextRun: string; runCount: number; disabled: boolean }>
}

export default function SecurityPage() {
  const [routers, setRouters] = useState<RouterMeta[]>([])
  const [routerId, setRouterId] = useState('')
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<SecData | null>(null)
  const [blockIp, setBlockIp] = useState('')
  const [blockMac, setBlockMac] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const qs = routerId ? `?routerId=${routerId}` : ''
      const res = await fetch(`/api/security${qs}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      setData(json)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر قراءة بيانات الحماية')
    } finally {
      setLoading(false)
    }
  }, [routerId])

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

  async function runAction(action: string, extra: Record<string, string> = {}) {
    if (!data) return
    if (action === 'reboot' && !confirm(`هل أنت متأكد من إعادة تشغيل راوتر ${data.routerName} الآن؟`)) return
    try {
      const res = await fetch('/api/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routerId: data.routerId, action, ...extra }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      toast.success(json.message)
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل الإجراء')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="الأمان والحماية وصيانة الراوتر"
        description="مراقبة محاولات الدخول الفاشلة، مخمّني الكروت، الأجهزة المتجاوزة، تعارضات DHCP، وأزرار الصيانة الفورية"
        actions={
          <>
            <Select aria-label="الراوتر" value={routerId} onChange={(e) => setRouterId(e.target.value)} className="w-44">
              {routers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
            <Button variant="gold" loading={loading} onClick={load}>
              <RefreshCw className="size-4" />
              تحديث
            </Button>
          </>
        }
      />

      {data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard title="محاولات الدخول الفاشلة" value={data.failedLogins.length} icon={<ShieldAlert />} tone="gold" />
            <StatCard title="مخمّنو الكروت المحظورون" value={data.guessers.length} icon={<Ban />} tone={data.guessers.length > 0 ? 'rose' : 'emerald'} />
            <StatCard title="تعارضات DHCP" value={data.conflicts.length} icon={<ShieldCheck />} tone={data.conflicts.length > 0 ? 'rose' : 'emerald'} />
            <StatCard title="الأجهزة المتجاوزة / المحظورة" value={data.bindings.length} icon={<Wrench />} tone="sky" />
          </div>

          {/* Maintenance & Quick Block Actions */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="mb-3 font-bold text-primary-dark">أدوات الصيانة والحماية الفورية</h2>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => runAction('clear_conflicts')}>
                  <Trash2 className="size-4" />
                  تنظيف تعارضات DHCP ({data.conflicts.length})
                </Button>
                <Button variant="outline" onClick={() => runAction('clean_um_sessions')}>
                  <Wrench className="size-4" />
                  حذف جلسات UM المغلقة
                </Button>
                <Button variant="danger" onClick={() => runAction('reboot')}>
                  <Power className="size-4" />
                  إعادة تشغيل الراوتر
                </Button>
              </div>
            </Card>

            <Card className="p-5">
              <h2 className="mb-3 font-bold text-primary-dark">حظر سريع لمتطفل (IP أو MAC)</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex gap-2">
                  <Input placeholder="IP (10.0.x.x)" dir="ltr" value={blockIp} onChange={(e) => setBlockIp(e.target.value)} />
                  <Button
                    variant="danger"
                    onClick={() => {
                      runAction('block_ip', { address: blockIp })
                      setBlockIp('')
                    }}
                  >
                    حظر IP
                  </Button>
                </div>
                <div className="flex gap-2">
                  <Input placeholder="MAC (AA:BB:CC:...)" dir="ltr" value={blockMac} onChange={(e) => setBlockMac(e.target.value)} />
                  <Button
                    variant="danger"
                    onClick={() => {
                      runAction('block_mac', { mac: blockMac })
                      setBlockMac('')
                    }}
                  >
                    حظر MAC
                  </Button>
                </div>
              </div>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="mb-3 font-bold text-primary-dark">سجل محاولات الدخول الفاشلة (آخر 60)</h2>
              <div className="max-h-80 space-y-1.5 overflow-y-auto text-xs">
                {data.failedLogins.map((l, i) => (
                  <div key={i} className="rounded-lg border border-primary/10 bg-background/60 px-3 py-2">
                    <span className="font-bold text-primary-dark tabular-nums" dir="ltr">{l.time}</span> — {l.message}
                  </div>
                ))}
                {data.failedLogins.length === 0 ? <p className="py-6 text-center text-muted-foreground">لا توجد محاولات فاشلة حديثة.</p> : null}
              </div>
            </Card>

            <Card className="p-5">
              <h2 className="mb-3 font-bold text-primary-dark">مخمّنو الكروت (card-guessers) والـ IP Binding</h2>
              <div className="max-h-80 space-y-2 overflow-y-auto text-xs">
                {data.guessers.map((g) => (
                  <div key={g.id} className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50/50 px-3 py-2">
                    <div>
                      <span className="font-bold text-red-800" dir="ltr">{g.address}</span>
                      <span className="ms-2 text-muted-foreground">{g.comment}</span>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => runAction('unblock_guesser', { id: g.id })}>
                      <CheckCircle2 className="size-3.5" />
                      فك الحظر
                    </Button>
                  </div>
                ))}
                {data.bindings.map((b) => (
                  <div key={b.id} className="flex items-center justify-between rounded-lg border border-primary/10 px-3 py-2">
                    <div>
                      <Badge tone={b.type === 'blocked' ? 'bad' : 'info'}>{b.type}</Badge>
                      <span className="ms-2 font-bold" dir="ltr">{b.mac || b.address}</span>
                      <span className="ms-2 text-muted-foreground">{b.comment}</span>
                    </div>
                    <Button size="sm" variant="danger" onClick={() => runAction('remove_binding', { id: b.id })}>
                      حذف
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  )
}
