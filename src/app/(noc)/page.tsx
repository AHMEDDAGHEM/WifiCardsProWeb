'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Gauge,
  RefreshCw,
  Router as RouterIcon,
  ShieldAlert,
  Users,
  Wifi,
} from 'lucide-react'
import { Badge, Button, Card, PageHeader, Select, StatCard } from '@/components/control/ui'
import { ShareDonutChart, TrafficAreaChart } from '@/components/control/charts'
import { toast } from 'sonner'

type RouterMeta = { id: number; name: string; host: string; role: string }
type WanMetric = { name: string; running: boolean; rxMbps: number; txMbps: number; rxGb: number; txGb: number; linkDowns: number; sharePct: number }
type QueueMetric = { name: string; parent: string; rateMbps: number; maxLimitMbps: number; pcqQueues: number; dropped: number }
type NocReading = {
  routerId: number
  routerName: string
  host: string
  osVersion: string
  boardName: string
  uptime: string
  cpuLoad: number
  freeMemMb: number
  totalMemMb: number
  activeUsers: number
  dhcpTotal: number
  dhcpInvalid: number
  containerRunning: boolean | null
  containerName: string | null
  guessersCount: number
  gateway: string
  pingGwMs: number
  pingExtMs: number
  pingLossPct: number
  downloadMbps: number
  uploadMbps: number
  wans: WanMetric[]
  queues: QueueMetric[]
}
type DiagnosisItem = { severity: 'ok' | 'warn' | 'bad'; title: string; detail: string }
type HistoryRow = { createdAt: string; downloadMbps: number; uploadMbps: number; pingExtMs: number; activeUsers: number }
type AlertRow = { id: number; severity: string; message: string; createdAt: string }

export default function NocDashboardPage() {
  const [routers, setRouters] = useState<RouterMeta[]>([])
  const [selectedId, setSelectedId] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [data, setData] = useState<{
    empty?: boolean
    main: NocReading | null
    balancer: NocReading | null
    mainErr?: string | null
    balancerErr?: string | null
    diagnosis: DiagnosisItem[]
    history: HistoryRow[]
    alerts: AlertRow[]
  } | null>(null)

  const loadRouters = useCallback(async () => {
    const r = await fetch('/api/routers').then((res) => res.json())
    const list: RouterMeta[] = r.routers ?? []
    setRouters(list.filter((x) => x.role === 'hotspot'))
  }, [])

  const fetchLive = useCallback(async (save = true) => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (selectedId) qs.set('routerId', selectedId)
      if (!save) qs.set('save', '0')
      const res = await fetch(`/api/noc/live?${qs.toString()}`)
      const json = await res.json()
      setData(json)
    } catch {
      toast.error('تعذر جلب قراءة الشبكة الحية')
    } finally {
      setLoading(false)
    }
  }, [selectedId])

  useEffect(() => {
    loadRouters()
  }, [loadRouters])

  useEffect(() => {
    fetchLive(true)
  }, [fetchLive])

  useEffect(() => {
    if (!autoRefresh) return
    const t = setInterval(() => fetchLive(true), 20000)
    return () => clearInterval(t)
  }, [autoRefresh, fetchLive])

  const main = data?.main
  const bal = data?.balancer
  const wanLines = (bal?.wans ?? main?.wans ?? []).filter((w) =>
    bal ? w.name.toLowerCase().includes('wan') : w.name === 'ether1' || w.name.toLowerCase().includes('wan')
  )
  const chartHistory = (data?.history ?? []).map((h) => ({
    ...h,
    timeLabel: new Date(h.createdAt).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }),
  }))

  return (
    <div className="space-y-6">
      <PageHeader
        title="مركز مراقبة الشبكة (NOC)"
        description="متابعة حية لمسار الدامج ⇄ الراوتر الرئيسي ⇄ السحبيات ⇄ الطوابير والبنج"
        actions={
          <>
            {routers.length > 0 ? (
              <Select
                aria-label="اختر الشبكة"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-44"
              >
                <option value="">الشبكة الافتراضية</option>
                {routers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.host})
                  </option>
                ))}
              </Select>
            ) : null}
            <Button variant={autoRefresh ? 'primary' : 'outline'} onClick={() => setAutoRefresh((v) => !v)}>
              <Activity className="size-4" />
              {autoRefresh ? 'تحديث تلقائي (20ث)' : 'تحديث يدوي'}
            </Button>
            <Button variant="gold" loading={loading} onClick={() => fetchLive(true)}>
              <RefreshCw className="size-4" />
              فحص الآن
            </Button>
          </>
        }
      />

      {data?.empty ? (
        <Card className="p-10 text-center">
          <RouterIcon className="mx-auto size-12 text-primary/60" />
          <h2 className="mt-4 text-lg font-bold text-primary-dark">لا توجد راوترات مضافة بعد</h2>
          <p className="mt-1 text-sm text-muted-foreground">أضف راوتر الشبكة الرئيسي (مثل الفاخر أو الأسطورة) وراوتر الدامج لتبدأ المراقبة الحية.</p>
          <div className="mt-5">
            <Link href="/routers" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-primary-dark">
              إضافة راوتر الآن
            </Link>
          </div>
        </Card>
      ) : null}

      {data?.mainErr ? (
        <Card className="border-red-200 bg-red-50/70 p-4 text-sm text-red-800">
          تعذر الاتصال بالراوتر الرئيسي: {data.mainErr}
        </Card>
      ) : null}

      {main ? (
        <>
          {/* 1. End-to-End Topology Strip */}
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-primary-dark">مسار الشبكة الحي (End-to-End Topology)</h2>
              <span className="text-xs text-muted-foreground">
                {main.boardName} · {main.osVersion} · مدة التشغيل: {main.uptime}
              </span>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              {/* Stage 1: Balancer / WANs */}
              <div className="rounded-xl border border-primary/15 bg-background/70 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-muted-foreground">1. الدامج وخطوط الإنترنت</span>
                  <Badge tone={bal ? (bal.cpuLoad >= 75 ? 'bad' : 'ok') : 'muted'}>
                    {bal ? `${bal.routerName} (${bal.cpuLoad}% CPU)` : 'مباشر'}
                  </Badge>
                </div>
                <div className="mt-3 space-y-1.5">
                  {wanLines.map((w) => (
                    <div key={w.name} className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-primary-dark">
                        {w.running ? '🟢' : '🔴'} {w.name}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {w.rxMbps}M ↓ / {w.txMbps}M ↑ {w.sharePct > 0 ? `(${w.sharePct}%)` : ''}
                      </span>
                    </div>
                  ))}
                  {data?.balancerErr ? <p className="text-xs text-red-600">{data.balancerErr}</p> : null}
                </div>
              </div>

              {/* Stage 2: Main Router */}
              <div className="rounded-xl border border-primary/15 bg-background/70 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-muted-foreground">2. الراوتر الرئيسي</span>
                  <Badge tone={main.cpuLoad >= 80 ? 'bad' : 'ok'}>{main.routerName}</Badge>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-muted-foreground">بنج البوابة ({main.gateway || '—'})</p>
                    <p className="font-bold text-primary-dark tabular-nums">{main.pingGwMs} ms</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">بنج 1.1.1.1 / الفقد</p>
                    <p className="font-bold text-primary-dark tabular-nums">
                      {main.pingExtMs} ms ({main.pingLossPct}%)
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">المعالج / الذاكرة</p>
                    <p className="font-bold tabular-nums">
                      {main.cpuLoad}% · {main.freeMemMb}MB
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">DHCP / الحاوية</p>
                    <p className="font-bold tabular-nums">
                      {main.dhcpInvalid === 0 ? 'سليم' : `${main.dhcpInvalid} معطل`}
                      {main.containerRunning !== null ? (main.containerRunning ? ' · API ✓' : ' · API ✕') : ''}
                    </p>
                  </div>
                </div>
              </div>

              {/* Stage 3: Diagnosis */}
              <div className="rounded-xl border border-primary/15 bg-background/70 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-muted-foreground">3. التشخيص الهندسي التلقائي</span>
                  <ArrowLeft className="size-4 text-primary" />
                </div>
                <div className="mt-3 space-y-2">
                  {(data?.diagnosis ?? []).map((d, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs">
                      {d.severity === 'ok' ? (
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                      ) : d.severity === 'warn' ? (
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                      ) : (
                        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-red-600" />
                      )}
                      <div>
                        <p className="font-bold text-primary-dark">{d.title}</p>
                        <p className="text-muted-foreground">{d.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          {/* 2. KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="السحب الحالي (التحميل / الرفع)"
              value={`${main.downloadMbps} Mbps`}
              sub={`الرفع: ${main.uploadMbps} Mbps`}
              icon={<Gauge />}
              tone="emerald"
            />
            <StatCard
              title="المتصلون الآن (Hotspot)"
              value={main.activeUsers}
              sub={`مخمّنو الكروت المحظورون: ${main.guessersCount}`}
              icon={<Users />}
              tone="gold"
            />
            <StatCard
              title="بنج الإنترنت (1.1.1.1)"
              value={`${main.pingExtMs} ms`}
              sub={`فقد الحزم: ${main.pingLossPct}% · البوابة: ${main.pingGwMs} ms`}
              icon={<Wifi />}
              tone={main.pingExtMs >= 160 ? 'rose' : 'sky'}
            />
            <StatCard
              title="معالج الراوتر / الدامج"
              value={`${main.cpuLoad}%`}
              sub={bal ? `معالج الدامج: ${bal.cpuLoad}%` : `الذاكرة المتاحة: ${main.freeMemMb} MB`}
              icon={<Cpu />}
              tone={main.cpuLoad >= 75 ? 'rose' : 'emerald'}
            />
          </div>

          {/* 3. Charts */}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="p-5 lg:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-primary-dark">منحنى السحب اللحظي والتاريخي (24 ساعة)</h2>
                  <p className="text-xs text-muted-foreground">التحميل والرفع بالميجابايت في الثانية عبر آخر اللقطات المحفوظة</p>
                </div>
              </div>
              {chartHistory.length > 0 ? (
                <TrafficAreaChart data={chartHistory} />
              ) : (
                <p className="py-16 text-center text-sm text-muted-foreground">ستظهر القراءات الزمنية هنا تلقائياً مع كل فحص.</p>
              )}
            </Card>

            <Card className="p-5">
              <h2 className="font-bold text-primary-dark">توزيع الحمل بين الخطوط (WAN %)</h2>
              <p className="text-xs text-muted-foreground">نسبة السحب الحالية لكل مودم/خط ستارلينك</p>
              {wanLines.length > 0 ? (
                <>
                  <ShareDonutChart data={wanLines.map((w) => ({ name: w.name, value: Math.max(0.1, w.rxMbps) }))} />
                  <div className="space-y-1.5 text-xs">
                    {wanLines.map((w) => (
                      <div key={w.name} className="flex justify-between">
                        <span className="font-semibold">{w.name}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {w.rxMbps}M ({w.sharePct}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="py-16 text-center text-sm text-muted-foreground">أضف خط WAN أو اربط الدامج لعرض التوزيع.</p>
              )}
            </Card>
          </div>

          {/* 4. Queue Tree & Alerts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="mb-3 font-bold text-primary-dark">طوابير الجودة والتقسيم العادل (Queue Tree)</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className="border-b border-primary/10 text-muted-foreground">
                      <th className="py-2 font-semibold">الطابور</th>
                      <th className="py-2 font-semibold">السرعة / السقف</th>
                      <th className="py-2 font-semibold">طوابير PCQ</th>
                      <th className="py-2 font-semibold">المسقط</th>
                    </tr>
                  </thead>
                  <tbody>
                    {main.queues.map((q) => (
                      <tr key={q.name} className="border-b border-primary/5">
                        <td className="py-2 font-semibold text-primary-dark">{q.name}</td>
                        <td className="py-2 tabular-nums">
                          {q.rateMbps}M / {q.maxLimitMbps}M
                        </td>
                        <td className="py-2 tabular-nums">{q.pcqQueues || '—'}</td>
                        <td className="py-2 tabular-nums">{q.dropped.toLocaleString()}</td>
                      </tr>
                    ))}
                    {main.queues.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-muted-foreground">
                          لا توجد طوابير Queue Tree مفعّلة.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="p-5">
              <h2 className="mb-3 font-bold text-primary-dark">آخر التنبيهات المسجلة</h2>
              <div className="space-y-2">
                {(data?.alerts ?? []).map((a) => (
                  <div key={a.id} className="flex items-start justify-between gap-3 rounded-xl border border-primary/10 bg-background/60 px-3 py-2 text-xs">
                    <span className="font-medium text-primary-dark">{a.message}</span>
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      {new Date(a.createdAt).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
                {(data?.alerts ?? []).length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">لا توجد تنبيهات حرجة مسجلة.</p>
                ) : null}
              </div>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  )
}
