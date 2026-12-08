'use client'

import { useCallback, useEffect, useState } from 'react'
import { Gauge, RefreshCw } from 'lucide-react'
import { Badge, Button, Card, PageHeader, Select } from '@/components/control/ui'
import { SimpleBarChart, TrafficAreaChart } from '@/components/control/charts'

type RouterMeta = { id: number; name: string; role: string }
type WanMetric = { name: string; running: boolean; rxMbps: number; txMbps: number; rxGb: number; txGb: number; linkDowns: number; sharePct: number }

export default function WanPage() {
  const [routers, setRouters] = useState<RouterMeta[]>([])
  const [routerId, setRouterId] = useState('')
  const [loading, setLoading] = useState(true)
  const [wans, setWans] = useState<WanMetric[]>([])
  const [sourceName, setSourceName] = useState('')
  const [history, setHistory] = useState<Array<Record<string, unknown>>>([])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ save: '0' })
      if (routerId) qs.set('routerId', routerId)
      const res = await fetch(`/api/noc/live?${qs.toString()}`).then((r) => r.json())
      const target = res.balancer ?? res.main
      setSourceName(target?.routerName ?? '')
      setWans(target?.wans ?? [])
      setHistory(
        (res.history ?? []).map((h: { createdAt: string; pingExtMs: number; downloadMbps: number }) => ({
          ...h,
          timeLabel: new Date(h.createdAt).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }),
        }))
      )
    } finally {
      setLoading(false)
    }
  }, [routerId])

  useEffect(() => {
    fetch('/api/routers')
      .then((r) => r.json())
      .then((d) => setRouters((d.routers ?? []).filter((x: RouterMeta) => x.role === 'hotspot')))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div className="space-y-6">
      <PageHeader
        title="المودمات والدامج (WAN Analytics)"
        description={sourceName ? `قراءة حية من: ${sourceName}` : 'مراقبة سرعة واستهلاك ونسبة توزيع كل خط إنترنت'}
        actions={
          <>
            <Select aria-label="الشبكة" value={routerId} onChange={(e) => setRouterId(e.target.value)} className="w-44">
              <option value="">الشبكة الافتراضية</option>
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {wans.map((w) => (
          <Card key={w.name} className="p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gauge className="size-5 text-primary" />
                <h3 className="font-bold text-primary-dark">{w.name}</h3>
              </div>
              <Badge tone={w.running ? 'ok' : 'bad'}>{w.running ? 'متصل' : 'مفصول'}</Badge>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-muted-foreground">التحميل الحالي</p>
                <p className="text-lg font-bold text-primary-dark tabular-nums">{w.rxMbps} Mbps</p>
              </div>
              <div>
                <p className="text-muted-foreground">الرفع الحالي</p>
                <p className="text-lg font-bold text-primary-dark tabular-nums">{w.txMbps} Mbps</p>
              </div>
              <div>
                <p className="text-muted-foreground">إجمالي السحب / الرفع</p>
                <p className="font-semibold tabular-nums">
                  {w.rxGb} GB / {w.txGb} GB
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">حصة التوزيع / الانقطاع</p>
                <p className="font-semibold tabular-nums">
                  {w.sharePct > 0 ? `${w.sharePct}%` : '—'} · فصل {w.linkDowns}
                </p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 font-bold text-primary-dark">مقارنة الاستهلاك التراكمي للخطوط (GB)</h2>
          <SimpleBarChart data={wans} xKey="name" yKey="rxGb" yName="التحميل (GB)" color="#0e5e52" />
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 font-bold text-primary-dark">منحنى البنج الخارجي (ms) عبر 24 ساعة</h2>
          <TrafficAreaChart data={history} dataKeyA="pingExtMs" nameA="البنج (ms)" dataKeyB="activeUsers" nameB="المتصلون" />
        </Card>
      </div>
    </div>
  )
}
