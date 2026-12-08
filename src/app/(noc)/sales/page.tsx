'use client'

import { useCallback, useEffect, useState } from 'react'
import { BarChart3, Clock, Download, RefreshCw, TrendingUp, Wallet } from 'lucide-react'
import * as XLSX from 'xlsx'
import { Badge, Button, Card, Input, PageHeader, Select, StatCard } from '@/components/control/ui'
import { ShareDonutChart, SimpleBarChart } from '@/components/control/charts'
import { toast } from 'sonner'

type RouterMeta = { id: number; name: string; host: string; role: string }
type SalesReport = {
  todayCount: number
  todayTotal: number
  yesterdayCount: number
  yesterdayTotal: number
  growthVsYesterdayPct: number
  last24Count: number
  last24Total: number
  rangeCount: number
  rangeTotal: number
  byDay: Array<{ day: string; count: number; total: number }>
  byPackage: Array<{ name: string; count: number; total: number }>
  byVlan: Array<{ name: string; count: number; total: number }>
  byHour: Array<{ hour: string; count: number; total: number }>
  bySource: Array<{ source: string; count: number; total: number }>
  recentSales: Array<{ id: number; username: string; packageName: string; price: number; activatedAt: string; dateSource: string; nasPort: string }>
}

export default function SalesPage() {
  const [routers, setRouters] = useState<RouterMeta[]>([])
  const [routerId, setRouterId] = useState('')
  const [days, setDays] = useState('14')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [report, setReport] = useState<SalesReport | null>(null)

  const loadReport = useCallback(async () => {
    const qs = new URLSearchParams({ days })
    if (routerId) qs.set('routerId', routerId)
    if (fromDate) qs.set('from', fromDate)
    if (toDate) qs.set('to', toDate)
    const res = await fetch(`/api/sales/report?${qs.toString()}`).then((r) => r.json())
    setReport(res)
  }, [routerId, days, fromDate, toDate])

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
    loadReport()
  }, [loadReport])

  async function onSync() {
    if (!routerId) {
      toast.error('اختر راوتر رئيسي للمزامنة')
      return
    }
    setSyncing(true)
    try {
      const res = await fetch('/api/sales/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routerId: Number(routerId) }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'فشل المزامنة')
      toast.success(json.note)
      loadReport()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذرت المزامنة')
    } finally {
      setSyncing(false)
    }
  }

  function exportExcel() {
    if (!report) return
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(report.byDay), 'المبيعات اليومية')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(report.byPackage), 'حسب الباقة')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(report.byVlan), 'حسب الفيلان')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(report.byHour), 'ساعات الذروة')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(report.recentSales), 'أحدث التفعيلات')
    XLSX.writeFile(wb, `WifiCardsPro-Sales-${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="المبيعات الدقيقة وتحليل الذروة"
        description="تُحتسب بوقت التفعيل الفعلي (sqldb عبر FTP مؤقت في v6 أو start-time في v7) بدون خلط الكروت القديمة"
        actions={
          <>
            <Select aria-label="الراوتر" value={routerId} onChange={(e) => setRouterId(e.target.value)} className="w-40">
              <option value="">كل الشبكات</option>
              {routers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
            <Select aria-label="الفترة" value={days} onChange={(e) => { setFromDate(''); setToDate(''); setDays(e.target.value) }} className="w-32">
              <option value="7">آخر 7 أيام</option>
              <option value="14">آخر 14 يوماً</option>
              <option value="30">آخر 30 يوماً</option>
            </Select>
            <Input aria-label="من تاريخ" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-36" />
            <Input aria-label="إلى تاريخ" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-36" />
            <Button variant="outline" onClick={exportExcel}>
              <Download className="size-4" />
              Excel
            </Button>
            <Button variant="gold" loading={syncing} onClick={onSync}>
              <RefreshCw className="size-4" />
              مزامنة من الراوتر
            </Button>
          </>
        }
      />

      {report ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard title="مبيعات اليوم (من 00:00)" value={report.todayTotal.toLocaleString()} sub={`${report.todayCount} كرت مفعّل اليوم`} icon={<Wallet />} tone="gold" />
            <StatCard title="مبيعات آخر 24 ساعة" value={report.last24Total.toLocaleString()} sub={`${report.last24Count} كرت خلال 24 ساعة`} icon={<Clock />} tone="emerald" />
            <StatCard
              title="أمس والنمو %"
              value={report.yesterdayTotal.toLocaleString()}
              sub={`${report.yesterdayCount} كرت · النمو: ${report.growthVsYesterdayPct >= 0 ? '+' : ''}${report.growthVsYesterdayPct}%`}
              icon={<TrendingUp />}
              tone={report.growthVsYesterdayPct >= 0 ? 'emerald' : 'rose'}
            />
            <StatCard title="إجمالي الفترة المحددة" value={report.rangeTotal.toLocaleString()} sub={`${report.rangeCount} كرت (${report.bySource.map((s) => s.source).join(' · ') || '—'})`} icon={<BarChart3 />} tone="sky" />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="p-5 lg:col-span-2">
              <h2 className="mb-3 font-bold text-primary-dark">المبيعات اليومية (الإيراد)</h2>
              <SimpleBarChart data={report.byDay} xKey="day" yKey="total" yName="الإيراد" color="#0e5e52" />
            </Card>
            <Card className="p-5">
              <h2 className="mb-3 font-bold text-primary-dark">توزيع الإيراد حسب الباقة</h2>
              <ShareDonutChart data={report.byPackage.map((p) => ({ name: p.name, value: p.total }))} />
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="mb-3 font-bold text-primary-dark">ساعات الذروة في الشراء (24 ساعة)</h2>
              <SimpleBarChart data={report.byHour} xKey="hour" yKey="count" yName="عدد الكروت" color="#d9a21b" />
            </Card>

            <Card className="p-5">
              <h2 className="mb-3 font-bold text-primary-dark">تفصيل الباقات</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead>
                    <tr className="border-b border-primary/10 text-xs text-muted-foreground">
                      <th className="py-2">الباقة</th>
                      <th className="py-2">العدد</th>
                      <th className="py-2">الإيراد</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.byPackage.map((p) => (
                      <tr key={p.name} className="border-b border-primary/5">
                        <td className="py-2 font-bold text-primary-dark">{p.name}</td>
                        <td className="py-2 tabular-nums">{p.count.toLocaleString()}</td>
                        <td className="py-2 font-semibold tabular-nums">{p.total.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="mb-3 font-bold text-primary-dark">المبيعات حسب الفيلان / NAS</h2>
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className="border-b border-primary/10 text-muted-foreground">
                      <th className="py-2">الفيلان / المنفذ</th>
                      <th className="py-2">الكروت</th>
                      <th className="py-2">الإيراد</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.byVlan.slice(0, 40).map((v) => (
                      <tr key={v.name} className="border-b border-primary/5">
                        <td className="py-2 font-bold text-primary-dark">{v.name}</td>
                        <td className="py-2 tabular-nums">{v.count}</td>
                        <td className="py-2 font-semibold tabular-nums">{v.total.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="p-5">
              <h2 className="mb-3 font-bold text-primary-dark">أحدث 60 عملية تفعيل (بيع حقيقي)</h2>
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className="border-b border-primary/10 text-muted-foreground">
                      <th className="py-2">الكرت</th>
                      <th className="py-2">الباقة</th>
                      <th className="py-2">السعر</th>
                      <th className="py-2">وقت التفعيل</th>
                      <th className="py-2">المصدر</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.recentSales.map((s) => (
                      <tr key={s.id} className="border-b border-primary/5">
                        <td className="py-2 font-bold text-primary-dark" dir="ltr">{s.username}</td>
                        <td className="py-2">{s.packageName}</td>
                        <td className="py-2 tabular-nums">{s.price.toLocaleString()}</td>
                        <td className="py-2 tabular-nums">{new Date(s.activatedAt).toLocaleString('ar-YE')}</td>
                        <td className="py-2"><Badge tone="ok">{s.dateSource}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  )
}
