'use client'

import { useCallback, useEffect, useState } from 'react'
import { Plus, Wallet } from 'lucide-react'
import { Button, Card, Field, Input, PageHeader, Select, StatCard } from '@/components/control/ui'
import { toast } from 'sonner'

type DebtEntry = { id: number; amount: number; paidAmount: number; note: string; createdAt: string }
type SellingPoint = { id: number; name: string; code: string; commissionPct: number; phone: string; debts: DebtEntry[] }

export default function DebtsPage() {
  const [points, setPoints] = useState<SellingPoint[]>([])
  const [pName, setPName] = useState('')
  const [pComm, setPComm] = useState('10')
  const [dPointId, setDPointId] = useState('')
  const [dAmount, setDAmount] = useState('')
  const [dNote, setDNote] = useState('')

  const load = useCallback(async () => {
    const res = await fetch('/api/debts').then((r) => r.json())
    setPoints(res.points ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function addPoint(e: React.FormEvent) {
    e.preventDefault()
    await fetch('/api/debts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'point', name: pName, commissionPct: Number(pComm || 0) }),
    })
    toast.success('تمت إضافة نقطة البيع')
    setPName('')
    load()
  }

  async function addDebt(e: React.FormEvent) {
    e.preventDefault()
    if (!dPointId || !dAmount) return
    await fetch('/api/debts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'debt', sellingPointId: Number(dPointId), amount: Number(dAmount), note: dNote }),
    })
    toast.success('تم تسجيل الدين / الدفعة')
    setDAmount('')
    setDNote('')
    load()
  }

  async function payDebt(entry: DebtEntry) {
    const rem = entry.amount - entry.paidAmount
    if (rem <= 0) return
    await fetch('/api/debts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'pay', id: entry.id, amount: rem }),
    })
    toast.success('تم تسجيل السداد بالكامل')
    load()
  }

  const totalDebt = points.reduce((s, p) => s + p.debts.reduce((a, b) => a + (b.amount - b.paidAmount), 0), 0)

  return (
    <div className="space-y-6">
      <PageHeader title="نقاط البيع والديون" description="إدارة الموزعين ونسب العمولة ومتابعة المبالغ المتبقية والسداد" />

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard title="عدد نقاط البيع" value={points.length} icon={<Wallet />} tone="emerald" />
        <StatCard title="إجمالي المبالغ المتبقية (الديون)" value={totalDebt.toLocaleString()} icon={<Wallet />} tone="gold" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 font-bold text-primary-dark">إضافة نقطة بيع / موزع</h2>
          <form onSubmit={addPoint} className="grid gap-3 sm:grid-cols-2">
            <Field label="اسم النقطة / الموزع" htmlFor="sp-n">
              <Input id="sp-n" value={pName} onChange={(e) => setPName(e.target.value)} required />
            </Field>
            <Field label="نسبة العمولة %" htmlFor="sp-c">
              <Input id="sp-c" type="number" value={pComm} onChange={(e) => setPComm(e.target.value)} />
            </Field>
            <div className="sm:col-span-2">
              <Button type="submit" variant="primary">
                <Plus className="size-4" />
                إضافة موزع
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 font-bold text-primary-dark">تسجيل عهدة / دين جديد</h2>
          <form onSubmit={addDebt} className="grid gap-3 sm:grid-cols-2">
            <Field label="نقطة البيع" htmlFor="d-p">
              <Select id="d-p" value={dPointId} onChange={(e) => setDPointId(e.target.value)} required>
                <option value="">اختر الموزع</option>
                {points.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="المبلغ" htmlFor="d-a">
              <Input id="d-a" type="number" value={dAmount} onChange={(e) => setDAmount(e.target.value)} required />
            </Field>
            <Field label="ملاحظة" htmlFor="d-m" className="sm:col-span-2">
              <Input id="d-m" value={dNote} onChange={(e) => setDNote(e.target.value)} placeholder="دفعة كروت فئة 500..." />
            </Field>
            <div className="sm:col-span-2">
              <Button type="submit" variant="gold">
                <Plus className="size-4" />
                تسجيل الدين
              </Button>
            </div>
          </form>
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="mb-3 font-bold text-primary-dark">كشف الموزعين والديون</h2>
        <div className="space-y-4">
          {points.map((p) => {
            const rem = p.debts.reduce((a, b) => a + (b.amount - b.paidAmount), 0)
            return (
              <div key={p.id} className="rounded-xl border border-primary/10 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-primary-dark">{p.name}</h3>
                    <p className="text-xs text-muted-foreground">العمولة: {p.commissionPct}%</p>
                  </div>
                  <p className="font-bold text-primary-dark tabular-nums">المتبقي: {rem.toLocaleString()}</p>
                </div>
                {p.debts.length > 0 ? (
                  <div className="mt-3 space-y-1.5 text-xs">
                    {p.debts.map((d) => {
                      const left = d.amount - d.paidAmount
                      return (
                        <div key={d.id} className="flex items-center justify-between rounded-lg bg-background/70 px-3 py-2">
                          <span>
                            {d.note || 'عهدة'} — المبلغ {d.amount.toLocaleString()} (مدفوع {d.paidAmount.toLocaleString()})
                          </span>
                          {left > 0 ? (
                            <Button size="sm" variant="outline" onClick={() => payDebt(d)}>
                              سداد {left.toLocaleString()}
                            </Button>
                          ) : (
                            <span className="font-semibold text-emerald-700">مسدد ✓</span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      </Card>
    </div>
  )
}
