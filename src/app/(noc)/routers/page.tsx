'use client'

import { useCallback, useEffect, useState } from 'react'
import { Plus, RefreshCw, Router as RouterIcon, Trash2 } from 'lucide-react'
import { Badge, Button, Card, Field, Input, PageHeader, Select } from '@/components/control/ui'
import { toast } from 'sonner'

type RouterRow = {
  id: number
  name: string
  host: string
  port: number
  username: string
  role: string
  pairedBalancerId: number | null
  wanInterfaces: string
  osVersion: string
  boardName: string
  lastSyncAt: string | null
}

export default function RoutersPage() {
  const [routers, setRouters] = useState<RouterRow[]>([])
  const [saving, setSaving] = useState(false)
  const [syncingId, setSyncingId] = useState<number | null>(null)

  const [name, setName] = useState('')
  const [host, setHost] = useState('')
  const [port, setPort] = useState('8728')
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'hotspot' | 'balancer'>('hotspot')
  const [pairedBalancerId, setPairedBalancerId] = useState('')
  const [wanInterfaces, setWanInterfaces] = useState('')

  const load = useCallback(async () => {
    const res = await fetch('/api/routers').then((r) => r.json())
    setRouters(res.routers ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const balancers = routers.filter((r) => r.role === 'balancer')

  async function onAdd(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/routers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          host,
          port: Number(port || 8728),
          username,
          password,
          role,
          pairedBalancerId: pairedBalancerId ? Number(pairedBalancerId) : null,
          wanInterfaces,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'فشل الإضافة')
      toast.success(`تم حفظ واختبار ${name} بنجاح`)
      setName('')
      setHost('')
      setPassword('')
      setWanInterfaces('')
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر الاتصال بالراوتر')
    } finally {
      setSaving(false)
    }
  }

  async function onSync(id: number) {
    setSyncingId(id)
    try {
      const res = await fetch('/api/sales/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routerId: id }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'فشل المزامنة')
      toast.success(`${json.note}`)
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطأ في المزامنة')
    } finally {
      setSyncingId(null)
    }
  }

  async function onPairBalancer(router: RouterRow, balId: string) {
    try {
      const res = await fetch('/api/routers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: router.id,
          name: router.name,
          host: router.host,
          port: router.port,
          username: router.username,
          role: router.role,
          pairedBalancerId: balId ? Number(balId) : null,
          wanInterfaces: router.wanInterfaces,
          testConnection: false,
        }),
      })
      if (!res.ok) throw new Error('فشل تحديث الربط')
      toast.success('تم تحديث ربط الدامج بنجاح')
      load()
    } catch {
      toast.error('تعذر تحديث ربط الدامج')
    }
  }

  async function onDelete(id: number) {
    await fetch(`/api/routers?id=${id}`, { method: 'DELETE' })
    toast.success('تم حذف الراوتر')
    load()
  }

  return (
    <div className="space-y-6">
      <PageHeader title="الراوترات والربط" description="أضف راوترات الشبكة الرئيسية واربط كل شبكة براوتر الدامج الخاص بها" />

      <Card className="p-5">
        <h2 className="mb-4 font-bold text-primary-dark">إضافة راوتر جديد (مع اختبار اتصال فوري)</h2>
        <form onSubmit={onAdd} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="اسم الشبكة / الراوتر" htmlFor="r-name">
            <Input id="r-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: شبكة الفاخر" required />
          </Field>
          <Field label="عنوان IP أو الدومين" htmlFor="r-host">
            <Input id="r-host" dir="ltr" value={host} onChange={(e) => setHost(e.target.value)} placeholder="10.0.0.1" required />
          </Field>
          <Field label="منفذ API" htmlFor="r-port">
            <Input id="r-port" dir="ltr" value={port} onChange={(e) => setPort(e.target.value)} />
          </Field>
          <Field label="النوع" htmlFor="r-role">
            <Select id="r-role" value={role} onChange={(e) => setRole(e.target.value as 'hotspot' | 'balancer')}>
              <option value="hotspot">راوتر رئيسي (Hotspot / UM)</option>
              <option value="balancer">راوتر دمج (Load Balancer)</option>
            </Select>
          </Field>
          <Field label="اسم المستخدم" htmlFor="r-user">
            <Input id="r-user" dir="ltr" value={username} onChange={(e) => setUsername(e.target.value)} required />
          </Field>
          <Field label="كلمة المرور" htmlFor="r-pass">
            <Input id="r-pass" dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
          <Field label="ربط بالدامج (اختياري)" htmlFor="r-bal">
            <Select id="r-bal" value={pairedBalancerId} onChange={(e) => setPairedBalancerId(e.target.value)} disabled={role === 'balancer'}>
              <option value="">بدون دامج مرتبط</option>
              {balancers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.host})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="منافذ WAN (اختياري، مفصولة بفاصلة)" htmlFor="r-wans">
            <Input id="r-wans" dir="ltr" value={wanInterfaces} onChange={(e) => setWanInterfaces(e.target.value)} placeholder="WAN1-Starlink1,WAN2-Starlink2" />
          </Field>
          <div className="sm:col-span-2 lg:col-span-4">
            <Button type="submit" variant="gold" loading={saving}>
              <Plus className="size-4" />
              اختبار وحفظ الراوتر
            </Button>
          </div>
        </form>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {routers.map((r) => (
          <Card key={r.id} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
                  <RouterIcon className="size-5" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-primary-dark">{r.name}</h3>
                    <Badge tone={r.role === 'balancer' ? 'info' : 'ok'}>{r.role === 'balancer' ? 'دامج' : 'رئيسي'}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground" dir="ltr">
                    {r.host}:{r.port} · {r.boardName || 'MikroTik'} {r.osVersion}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                {r.role === 'hotspot' ? (
                  <Button size="sm" variant="primary" loading={syncingId === r.id} onClick={() => onSync(r.id)}>
                    <RefreshCw className="size-3.5" />
                    مزامنة المبيعات
                  </Button>
                ) : null}
                <Button size="icon" variant="danger" aria-label="حذف" onClick={() => onDelete(r.id)}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
            {r.role === 'hotspot' && balancers.length > 0 ? (
              <div className="mt-3 flex items-center gap-2">
                <span className="text-xs font-semibold text-muted-foreground">الدامج المرتبط:</span>
                <Select
                  aria-label="الدامج المرتبط"
                  value={r.pairedBalancerId ? String(r.pairedBalancerId) : ''}
                  onChange={(e) => onPairBalancer(r, e.target.value)}
                  className="min-h-9 py-1 text-xs"
                >
                  <option value="">تلقائي ({balancers[0].name})</option>
                  {balancers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.host})
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
            {r.lastSyncAt ? (
              <p className="mt-3 text-xs text-muted-foreground">
                آخر مزامنة مبيعات: {new Date(r.lastSyncAt).toLocaleString('ar-YE')}
              </p>
            ) : null}
          </Card>
        ))}
      </div>
    </div>
  )
}
