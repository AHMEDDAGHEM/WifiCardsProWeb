'use client'

import { useCallback, useEffect, useState } from 'react'
import { Layers, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Badge, Button, Card, Field, Input, PageHeader, Select } from '@/components/control/ui'
import { toast } from 'sonner'

type RouterMeta = { id: number; name: string; role: string }
type PkgRow = { id: string; kind: 'um' | 'hs'; name: string; price: string; validity: string; rateLimit: string; sharedUsers: string }

export default function PackagesPage() {
  const [routers, setRouters] = useState<RouterMeta[]>([])
  const [routerId, setRouterId] = useState('')
  const [loading, setLoading] = useState(true)
  const [packages, setPackages] = useState<PkgRow[]>([])

  const [kind, setKind] = useState<'um' | 'hs'>('um')
  const [name, setName] = useState('')
  const [price, setPrice] = useState('200')
  const [validity, setValidity] = useState('1w1d')
  const [rateLimit, setRateLimit] = useState('')
  const [sharedUsers, setSharedUsers] = useState('1')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const qs = routerId ? `?routerId=${routerId}` : ''
      const res = await fetch(`/api/packages${qs}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      setPackages(json.packages ?? [])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر قراءة الباقات')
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

  async function onCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!routerId) return
    setSaving(true)
    try {
      const res = await fetch('/api/packages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routerId: Number(routerId), action: 'save', kind, name, price, validity, rateLimit, sharedUsers }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      toast.success(`تمت إضافة الباقة ${name}`)
      setName('')
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل الحفظ')
    } finally {
      setSaving(false)
    }
  }

  async function onDelete(p: PkgRow) {
    if (!routerId || !confirm(`حذف الباقة ${p.name} من الراوتر؟`)) return
    const res = await fetch('/api/packages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ routerId: Number(routerId), action: 'delete', kind: p.kind, id: p.id }),
    })
    if (res.ok) {
      toast.success('تم الحذف')
      load()
    } else toast.error('تعذر الحذف')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="الباقات والبروفايلات (Router Profiles)"
        description="إدارة باقات User Manager وHotspot مباشرة على الراوتر"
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

      <Card className="p-5">
        <h2 className="mb-4 font-bold text-primary-dark">إنشاء باقة جديدة على الراوتر</h2>
        <form onSubmit={onCreate} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <Field label="النظام" htmlFor="pk-k">
            <Select id="pk-k" value={kind} onChange={(e) => setKind(e.target.value as 'um' | 'hs')}>
              <option value="um">User Manager</option>
              <option value="hs">Hotspot</option>
            </Select>
          </Field>
          <Field label="اسم الباقة" htmlFor="pk-n">
            <Input id="pk-n" dir="ltr" value={name} onChange={(e) => setName(e.target.value)} placeholder="prof-500" required />
          </Field>
          <Field label="السعر" htmlFor="pk-p">
            <Input id="pk-p" type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
          </Field>
          <Field label="الصلاحية" htmlFor="pk-v">
            <Input id="pk-v" dir="ltr" value={validity} onChange={(e) => setValidity(e.target.value)} placeholder="1w1d" />
          </Field>
          <Field label="السرعة (اختياري)" htmlFor="pk-r">
            <Input id="pk-r" dir="ltr" value={rateLimit} onChange={(e) => setRateLimit(e.target.value)} placeholder="2M/4M" />
          </Field>
          <Field label="عدد الأجهزة" htmlFor="pk-s">
            <Input id="pk-s" type="number" value={sharedUsers} onChange={(e) => setSharedUsers(e.target.value)} />
          </Field>
          <div className="lg:col-span-6">
            <Button type="submit" variant="gold" loading={saving}>
              <Plus className="size-4" />
              إضافة الباقة للراوتر
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <Layers className="size-5 text-primary" />
          <h2 className="font-bold text-primary-dark">الباقات الموجودة في الراوتر ({packages.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead>
              <tr className="border-b border-primary/10 text-xs text-muted-foreground">
                <th className="py-2">النظام</th>
                <th className="py-2">الاسم</th>
                <th className="py-2">السعر</th>
                <th className="py-2">الصلاحية</th>
                <th className="py-2">السرعة</th>
                <th className="py-2">الأجهزة</th>
                <th className="py-2">حذف</th>
              </tr>
            </thead>
            <tbody>
              {packages.map((p) => (
                <tr key={`${p.kind}-${p.id}-${p.name}`} className="border-b border-primary/5">
                  <td className="py-2">
                    <Badge tone={p.kind === 'um' ? 'ok' : 'info'}>{p.kind === 'um' ? 'User Manager' : 'Hotspot'}</Badge>
                  </td>
                  <td className="py-2 font-bold text-primary-dark" dir="ltr">{p.name}</td>
                  <td className="py-2 tabular-nums">{p.price}</td>
                  <td className="py-2 tabular-nums" dir="ltr">{p.validity}</td>
                  <td className="py-2 tabular-nums" dir="ltr">{p.rateLimit}</td>
                  <td className="py-2 tabular-nums">{p.sharedUsers}</td>
                  <td className="py-2">
                    <Button size="icon" variant="danger" aria-label="حذف" onClick={() => onDelete(p)}>
                      <Trash2 className="size-4" />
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
