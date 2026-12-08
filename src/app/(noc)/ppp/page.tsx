'use client'

import { useCallback, useEffect, useState } from 'react'
import { Ban, CheckCircle2, Plus, RefreshCw, Trash2, UserX, Wifi } from 'lucide-react'
import { Badge, Button, Card, Field, Input, PageHeader, Select } from '@/components/control/ui'
import { toast } from 'sonner'

type RouterMeta = { id: number; name: string; role: string }
type PppRow = { id: string; name: string; profile: string; comment: string; disabled: boolean; online: boolean; address: string; uptime: string; activeId: string }

export default function PppPage() {
  const [routers, setRouters] = useState<RouterMeta[]>([])
  const [routerId, setRouterId] = useState('')
  const [loading, setLoading] = useState(true)
  const [secrets, setSecrets] = useState<PppRow[]>([])
  const [profiles, setProfiles] = useState<string[]>([])

  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [profile, setProfile] = useState('default')
  const [comment, setComment] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const qs = routerId ? `?routerId=${routerId}` : ''
      const res = await fetch(`/api/ppp${qs}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      setSecrets(json.secrets ?? [])
      setProfiles(json.profiles ?? [])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر قراءة PPPoE')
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

  async function addSub(e: React.FormEvent) {
    e.preventDefault()
    if (!routerId) return
    const res = await fetch('/api/ppp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ routerId: Number(routerId), action: 'add', name, password, profile, comment }),
    })
    if (res.ok) {
      toast.success(`تمت إضافة المشترك ${name}`)
      setName('')
      setPassword('')
      setComment('')
      load()
    } else toast.error('فشلت الإضافة')
  }

  async function doAct(action: string, extra: Record<string, unknown>) {
    if (!routerId) return
    const res = await fetch('/api/ppp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ routerId: Number(routerId), action, ...extra }),
    })
    if (res.ok) {
      toast.success('تم التنفيذ')
      load()
    } else toast.error('تعذر التنفيذ')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="مشتركو PPPoE"
        description="إدارة خطوط الـ PPPoE الثابتة والمتصلين الآن"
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
        <h2 className="mb-4 font-bold text-primary-dark">إضافة مشترك PPPoE جديد</h2>
        <form onSubmit={addSub} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="اسم المستخدم" htmlFor="pp-n">
            <Input id="pp-n" dir="ltr" value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Field label="كلمة المرور" htmlFor="pp-p">
            <Input id="pp-p" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
          <Field label="الباقة (Profile)" htmlFor="pp-pr">
            <Select id="pp-pr" value={profile} onChange={(e) => setProfile(e.target.value)}>
              {profiles.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="ملاحظة / هاتف" htmlFor="pp-c">
            <Input id="pp-c" value={comment} onChange={(e) => setComment(e.target.value)} />
          </Field>
          <div className="lg:col-span-4">
            <Button type="submit" variant="gold">
              <Plus className="size-4" />
              إضافة المشترك
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <Wifi className="size-5 text-primary" />
          <h2 className="font-bold text-primary-dark">قائمة المشتركين ({secrets.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="border-b border-primary/10 text-muted-foreground">
                <th className="py-2">الحالة</th>
                <th className="py-2">المشترك</th>
                <th className="py-2">الباقة</th>
                <th className="py-2">IP</th>
                <th className="py-2">مدة الاتصال</th>
                <th className="py-2">ملاحظة</th>
                <th className="py-2">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {secrets.map((s) => (
                <tr key={s.id} className="border-b border-primary/5">
                  <td className="py-2">
                    <Badge tone={s.disabled ? 'bad' : s.online ? 'ok' : 'muted'}>
                      {s.disabled ? 'معطّل' : s.online ? 'متصل' : 'غير متصل'}
                    </Badge>
                  </td>
                  <td className="py-2 font-bold text-primary-dark" dir="ltr">{s.name}</td>
                  <td className="py-2">{s.profile}</td>
                  <td className="py-2 tabular-nums" dir="ltr">{s.address}</td>
                  <td className="py-2 tabular-nums">{s.uptime}</td>
                  <td className="py-2">{s.comment || '—'}</td>
                  <td className="flex gap-1.5 py-2">
                    {s.online && s.activeId ? (
                      <Button size="sm" variant="outline" onClick={() => doAct('kick', { activeId: s.activeId })}>
                        <UserX className="size-3.5" />
                        فصل
                      </Button>
                    ) : null}
                    <Button size="sm" variant="outline" onClick={() => doAct('toggle', { id: s.id, disabled: !s.disabled })}>
                      {s.disabled ? <CheckCircle2 className="size-3.5" /> : <Ban className="size-3.5" />}
                      {s.disabled ? 'تفعيل' : 'تعطيل'}
                    </Button>
                    <Button size="icon" variant="danger" aria-label="حذف" onClick={() => doAct('delete', { id: s.id })}>
                      <Trash2 className="size-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
              {secrets.length === 0 && !loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-muted-foreground">
                    لا يوجد مشتركو PPPoE في هذا الراوتر.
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
