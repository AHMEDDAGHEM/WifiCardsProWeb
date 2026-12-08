'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Download, Network, RefreshCw, Users, WifiOff } from 'lucide-react'
import * as XLSX from 'xlsx'
import { Badge, Button, Card, Input, PageHeader, Select, StatCard } from '@/components/control/ui'
import { SimpleBarChart } from '@/components/control/charts'
import { toast } from 'sonner'

type RouterMeta = { id: number; name: string; role: string }
type VlanRow = {
  name: string
  vlanId: number
  parent: string
  running: boolean
  activeUsers: number
  rxGb: number
  txGb: number
  conflicts: number
  status: 'نشط' | 'خامل' | 'معطل'
  salesCount: number
  salesTotal: number
}

export default function VlansPage() {
  const [routers, setRouters] = useState<RouterMeta[]>([])
  const [routerId, setRouterId] = useState('')
  const [loading, setLoading] = useState(true)
  const [vlans, setVlans] = useState<VlanRow[]>([])
  const [conflictsCount, setConflictsCount] = useState(0)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const qs = routerId ? `?routerId=${routerId}` : ''
      const res = await fetch(`/api/vlans${qs}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      setVlans(json.vlans ?? [])
      setConflictsCount(json.conflictsCount ?? 0)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر قراءة الفيلانات')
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

  const filtered = useMemo(
    () =>
      vlans.filter((v) => {
        if (statusFilter !== 'all' && v.status !== statusFilter) return false
        if (search && !v.name.toLowerCase().includes(search.toLowerCase()) && !String(v.vlanId).includes(search)) return false
        return true
      }),
    [vlans, statusFilter, search]
  )

  const topActive = vlans.slice(0, 10)

  function exportVlans() {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filtered), 'الفيلانات')
    XLSX.writeFile(wb, `WifiCardsPro-VLANs-${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="الفيلانات والأبراج (VLANs)"
        description="متابعة المتصلين، الاستهلاك (GB)، المبيعات لكل برج، والفيلانات الخاملة أو المعطلة"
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
            <Button variant="outline" onClick={exportVlans}>
              <Download className="size-4" />
              Excel
            </Button>
            <Button variant="gold" loading={loading} onClick={load}>
              <RefreshCw className="size-4" />
              تحديث
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="إجمالي الفيلانات" value={vlans.length} icon={<Network />} tone="emerald" />
        <StatCard title="المتصلون عبر الفيلانات" value={vlans.reduce((a, b) => a + b.activeUsers, 0)} icon={<Users />} tone="gold" />
        <StatCard title="فيلانات خاملة / معطلة" value={vlans.filter((v) => v.status !== 'نشط').length} icon={<WifiOff />} tone="sky" />
        <StatCard title="تعارضات DHCP" value={conflictsCount} icon={<Network />} tone={conflictsCount > 0 ? 'rose' : 'emerald'} />
      </div>

      {topActive.length > 0 ? (
        <Card className="p-5">
          <h2 className="mb-3 font-bold text-primary-dark">أعلى 10 فيلانات من حيث المتصلين الآن</h2>
          <SimpleBarChart data={topActive} xKey="name" yKey="activeUsers" yName="المتصلون" color="#0e5e52" />
        </Card>
      ) : null}

      <Card className="p-5">
        <div className="mb-4 flex flex-wrap gap-3">
          <Input placeholder="بحث باسم الفيلان أو VLAN ID..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
          <Select aria-label="فلتر الحالة" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
            <option value="all">كل الحالات</option>
            <option value="نشط">نشط فقط</option>
            <option value="خامل">خامل فقط</option>
            <option value="معطل">معطل فقط</option>
          </Select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead>
              <tr className="border-b border-primary/10 text-xs text-muted-foreground">
                <th className="py-2">الحالة</th>
                <th className="py-2">الفيلان</th>
                <th className="py-2">VLAN ID</th>
                <th className="py-2">المتصلون</th>
                <th className="py-2">السحب (GB)</th>
                <th className="py-2">مبيعات 30 يوم</th>
                <th className="py-2">تعارض DHCP</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 150).map((v) => (
                <tr key={v.name} className="border-b border-primary/5">
                  <td className="py-2">
                    <Badge tone={v.status === 'نشط' ? 'ok' : v.status === 'خامل' ? 'warn' : 'bad'}>{v.status}</Badge>
                  </td>
                  <td className="py-2 font-bold text-primary-dark">{v.name}</td>
                  <td className="py-2 tabular-nums">{v.vlanId}</td>
                  <td className="py-2 font-bold tabular-nums">{v.activeUsers}</td>
                  <td className="py-2 tabular-nums">
                    {v.txGb} ↓ / {v.rxGb} ↑
                  </td>
                  <td className="py-2 tabular-nums">
                    {v.salesTotal > 0 ? `${v.salesTotal.toLocaleString()} (${v.salesCount})` : '—'}
                  </td>
                  <td className="py-2 tabular-nums">{v.conflicts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
