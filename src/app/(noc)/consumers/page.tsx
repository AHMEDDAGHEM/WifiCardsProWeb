'use client'

import { useCallback, useEffect, useState } from 'react'
import { Cpu, RefreshCw, UserX } from 'lucide-react'
import { Button, Card, PageHeader, Select } from '@/components/control/ui'
import { SimpleBarChart } from '@/components/control/charts'
import { toast } from 'sonner'

type RouterMeta = { id: number; name: string; role: string }
type Consumer = {
  id: string
  user: string
  address: string
  mac: string
  server: string
  uptime: string
  downMbps: number
  upMbps: number
  totalGb: number
}

export default function ConsumersPage() {
  const [routers, setRouters] = useState<RouterMeta[]>([])
  const [routerId, setRouterId] = useState('')
  const [loading, setLoading] = useState(true)
  const [consumers, setConsumers] = useState<Consumer[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const qs = routerId ? `?routerId=${routerId}` : ''
      const res = await fetch(`/api/consumers${qs}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      setConsumers(json.consumers ?? [])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر قراءة السحبيات')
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

  async function kickUser(c: Consumer) {
    if (!routerId) return
    const res = await fetch('/api/consumers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ routerId: Number(routerId), activeId: c.id, action: 'kick' }),
    })
    if (res.ok) {
      toast.success(`تم فصل ${c.user}`)
      load()
    } else {
      toast.error('تعذر فصل المستخدم')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="رادار السحبيات (Top Consumers)"
        description="قياس السرعة الحية (Mbps) لكل متصل الآن عبر عينتين متتاليتين مع زر فصل فوري"
        actions={
          <>
            <Select aria-label="الشبكة" value={routerId} onChange={(e) => setRouterId(e.target.value)} className="w-44">
              {routers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
            <Button variant="gold" loading={loading} onClick={load}>
              <RefreshCw className="size-4" />
              قياس السرعة الآن
            </Button>
          </>
        }
      />

      {consumers.length > 0 ? (
        <Card className="p-5">
          <div className="mb-3 flex items-center gap-2">
            <Cpu className="size-5 text-primary" />
            <h2 className="font-bold text-primary-dark">أعلى 12 مستخدماً سحباً للسرعة الآن (Mbps)</h2>
          </div>
          <SimpleBarChart data={consumers.slice(0, 12)} xKey="user" yKey="downMbps" yName="التحميل (Mbps)" color="#d9a21b" />
        </Card>
      ) : null}

      <Card className="p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead>
              <tr className="border-b border-primary/10 text-xs text-muted-foreground">
                <th className="py-2">الكرت / المستخدم</th>
                <th className="py-2">IP</th>
                <th className="py-2">السيرفر / الفيلان</th>
                <th className="py-2">التحميل الآن</th>
                <th className="py-2">الرفع الآن</th>
                <th className="py-2">حجم الجلسة</th>
                <th className="py-2">المدة</th>
                <th className="py-2">إجراء</th>
              </tr>
            </thead>
            <tbody>
              {consumers.slice(0, 50).map((c) => (
                <tr key={c.id || c.user} className="border-b border-primary/5">
                  <td className="py-2 font-bold text-primary-dark">{c.user}</td>
                  <td className="py-2 tabular-nums" dir="ltr">
                    {c.address}
                  </td>
                  <td className="py-2">{c.server}</td>
                  <td className="py-2 font-bold text-emerald-700 tabular-nums">{c.downMbps} Mbps</td>
                  <td className="py-2 tabular-nums">{c.upMbps} Mbps</td>
                  <td className="py-2 tabular-nums">{c.totalGb} GB</td>
                  <td className="py-2 tabular-nums">{c.uptime}</td>
                  <td className="py-2">
                    <Button size="sm" variant="danger" onClick={() => kickUser(c)}>
                      <UserX className="size-3.5" />
                      طرد
                    </Button>
                  </td>
                </tr>
              ))}
              {consumers.length === 0 && !loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-muted-foreground">
                    لا يوجد متصلون نشطون حالياً.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
