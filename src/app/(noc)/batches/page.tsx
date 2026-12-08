'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Copy, Download, Printer, Trash2, Upload } from 'lucide-react'
import { Badge, Button, Card, PageHeader } from '@/components/control/ui'
import { toast } from 'sonner'

type BatchRow = {
  id: number
  packageName: string
  kind: string
  count: number
  price: number
  status: string
  vlan: string
  note: string
  createdAt: string
  router: { id: number; name: string }
}

export default function BatchesPage() {
  const [batches, setBatches] = useState<BatchRow[]>([])
  const [filter, setFilter] = useState<'all' | 'pending' | 'uploaded'>('all')
  const [busyId, setBusyId] = useState<number | null>(null)

  const load = useCallback(async () => {
    const res = await fetch('/api/batches').then((r) => r.json())
    setBatches(res.batches ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function uploadBatch(id: number) {
    setBusyId(id)
    try {
      const res = await fetch('/api/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action: 'upload' }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      toast.success(`تم رفع ${json.uploaded} كرت للراوتر`)
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل الرفع')
    } finally {
      setBusyId(null)
    }
  }

  async function downloadRsc(b: BatchRow) {
    const res = await fetch('/api/batches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: b.id, action: 'rsc' }),
    })
    const text = await res.text()
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `batch-${b.id}-${b.packageName}.rsc`
    a.click()
  }

  async function copyWhatsApp(id: number) {
    const res = await fetch(`/api/batches?id=${id}`).then((r) => r.json())
    const cards = (res.batch?.cards ?? []) as Array<{ username: string; password: string }>
    const txt = cards.map((c, i) => `${i + 1}. ${c.username}${c.password ? ` / ${c.password}` : ''}`).join('\n')
    await navigator.clipboard.writeText(txt)
    toast.success(`تم نسخ ${cards.length} كرت للواتساب`)
  }

  async function removeBatch(id: number) {
    if (!confirm('حذف الدفعة من السجل؟')) return
    await fetch(`/api/batches?id=${id}`, { method: 'DELETE' })
    toast.success('تم الحذف')
    load()
  }

  const list = batches.filter((b) => (filter === 'all' ? true : b.status === filter))

  return (
    <div className="space-y-6">
      <PageHeader
        title="الدفعات واستوديو الطباعة"
        description="إدارة الدفعات المولّدة والمعلّقة، الطباعة الاحترافية (كروت قص + QR + جداول)، وتصدير .rsc"
        actions={
          <div className="flex gap-2">
            <Button variant={filter === 'all' ? 'primary' : 'outline'} onClick={() => setFilter('all')}>الكل ({batches.length})</Button>
            <Button variant={filter === 'uploaded' ? 'primary' : 'outline'} onClick={() => setFilter('uploaded')}>مرفوعة</Button>
            <Button variant={filter === 'pending' ? 'primary' : 'outline'} onClick={() => setFilter('pending')}>معلّقة</Button>
          </div>
        }
      />

      <div className="space-y-3">
        {list.map((b) => (
          <Card key={b.id} className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-primary-dark">دفعة #{b.id} — {b.packageName}</span>
                  <Badge tone={b.status === 'uploaded' ? 'ok' : 'warn'}>{b.status === 'uploaded' ? 'مرفوعة للراوتر' : 'معلّقة'}</Badge>
                  <Badge tone="info">{b.router.name}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  العدد: <strong>{b.count}</strong> كرت · السعر: <strong>{b.price}</strong> · الإجمالي: <strong>{(b.count * b.price).toLocaleString()}</strong> · {new Date(b.createdAt).toLocaleString('ar-YE')}
                  {b.note ? ` · ${b.note}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/print/${b.id}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-bold text-primary-dark hover:bg-accent-soft">
                  <Printer className="size-3.5" />
                  طباعة كروت / جدول
                </Link>
                {b.status === 'pending' ? (
                  <Button size="sm" variant="primary" loading={busyId === b.id} onClick={() => uploadBatch(b.id)}>
                    <Upload className="size-3.5" />
                    رفع للراوتر
                  </Button>
                ) : null}
                <Button size="sm" variant="outline" onClick={() => downloadRsc(b)}>
                  <Download className="size-3.5" />
                  .rsc
                </Button>
                <Button size="sm" variant="outline" onClick={() => copyWhatsApp(b.id)}>
                  <Copy className="size-3.5" />
                  نسخ
                </Button>
                <Button size="icon" variant="danger" aria-label="حذف" onClick={() => removeBatch(b.id)}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          </Card>
        ))}
        {list.length === 0 ? (
          <Card className="p-10 text-center text-sm text-muted-foreground">
            لا توجد دفعات بعد. اذهب إلى صفحة «توليد الكروت» لإنشاء أول دفعة وطباعتها.
          </Card>
        ) : null}
      </div>
    </div>
  )
}
