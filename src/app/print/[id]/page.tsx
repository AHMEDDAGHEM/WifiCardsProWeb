'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import QRCode from 'qrcode'
import { ArrowRight, Printer } from 'lucide-react'
import { Button, Input, Select } from '@/components/control/ui'

type CardItem = { id: number; username: string; password: string; isFree: boolean }
type BatchDetail = {
  id: number
  packageName: string
  price: number
  count: number
  note: string
  router: { name: string }
  cards: CardItem[]
}

export default function PrintStudioPage() {
  const params = useParams<{ id: string }>()
  const [batch, setBatch] = useState<BatchDetail | null>(null)
  const [mode, setMode] = useState<'cards' | 'table'>('cards')
  const [cols, setCols] = useState('4')
  const [networkTitle, setNetworkTitle] = useState('شبكة الأسطورة / الفاخر')
  const [promoBadge, setPromoBadge] = useState('إنترنت فائق السرعة')
  const [theme, setTheme] = useState<'emerald' | 'gold' | 'dark'>('emerald')
  const [showQr, setShowQr] = useState(true)
  const [qrs, setQrs] = useState<Record<string, string>>({})

  useEffect(() => {
    fetch(`/api/batches?id=${params.id}`)
      .then((r) => r.json())
      .then(async (d) => {
        if (!d.batch) return
        setBatch(d.batch)
        setNetworkTitle(d.batch.router?.name || 'شبكة الواي فاي')
        const map: Record<string, string> = {}
        for (const c of d.batch.cards.slice(0, 300)) {
          map[c.username] = await QRCode.toDataURL(`http://10.0.0.1/login?username=${c.username}&password=${c.password}`, {
            width: 90,
            margin: 1,
          })
        }
        setQrs(map)
      })
  }, [params.id])

  if (!batch) return <div className="p-10 text-center text-sm">جاري تجهيز استوديو الطباعة...</div>

  const headerCls =
    theme === 'emerald'
      ? 'bg-[#0e5e52] text-white'
      : theme === 'gold'
        ? 'bg-[#d9a21b] text-[#08332d]'
        : 'bg-[#08332d] text-white'

  const gridCols = cols === '3' ? 'grid-cols-3' : cols === '5' ? 'grid-cols-5' : 'grid-cols-4'

  return (
    <div className="min-h-screen bg-slate-100 p-4 print:bg-white print:p-0">
      {/* Toolbar hidden when printing */}
      <div className="mx-auto mb-6 flex max-w-6xl flex-wrap items-end gap-3 rounded-2xl border border-primary/15 bg-white p-4 shadow-sm print:hidden">
        <Link href="/batches" className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-primary/15 px-3 text-sm font-semibold">
          <ArrowRight className="size-4" />
          الدفعات
        </Link>
        <div className="w-40">
          <label className="mb-1 block text-xs font-bold">نمط الطباعة</label>
          <Select value={mode} onChange={(e) => setMode(e.target.value as 'cards' | 'table')}>
            <option value="cards">كروت قص (Vouchers)</option>
            <option value="table">جدول للموزعين</option>
          </Select>
        </div>
        {mode === 'cards' ? (
          <>
            <div className="w-28">
              <label className="mb-1 block text-xs font-bold">الأعمدة</label>
              <Select value={cols} onChange={(e) => setCols(e.target.value)}>
                <option value="3">3 أعمدة</option>
                <option value="4">4 أعمدة</option>
                <option value="5">5 أعمدة</option>
              </Select>
            </div>
            <div className="w-32">
              <label className="mb-1 block text-xs font-bold">اللون</label>
              <Select value={theme} onChange={(e) => setTheme(e.target.value as 'emerald' | 'gold' | 'dark')}>
                <option value="emerald">زمردي</option>
                <option value="gold">ذهبي</option>
                <option value="dark">داكن</option>
              </Select>
            </div>
            <div className="w-44">
              <label className="mb-1 block text-xs font-bold">اسم الشبكة على الكرت</label>
              <Input value={networkTitle} onChange={(e) => setNetworkTitle(e.target.value)} />
            </div>
            <div className="w-40">
              <label className="mb-1 block text-xs font-bold">شارة ترويجية</label>
              <Input value={promoBadge} onChange={(e) => setPromoBadge(e.target.value)} />
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-primary/15 px-3 text-xs font-bold">
              <input type="checkbox" checked={showQr} onChange={(e) => setShowQr(e.target.checked)} />
              إظهار QR
            </label>
          </>
        ) : null}
        <Button variant="gold" onClick={() => window.print()} className="ms-auto">
          <Printer className="size-4" />
          طباعة / حفظ PDF
        </Button>
      </div>

      {/* Printable A4 Sheet */}
      <div className="mx-auto max-w-6xl bg-white p-4 shadow print:max-w-none print:p-2 print:shadow-none">
        {mode === 'cards' ? (
          <div className={`grid ${gridCols} gap-2`}>
            {batch.cards.map((c, idx) => (
              <div
                key={c.id}
                className="break-inside-avoid overflow-hidden rounded-lg border border-dashed border-slate-400 bg-white text-center"
              >
                <div className={`flex items-center justify-between px-2 py-1 text-[10px] font-bold ${headerCls}`}>
                  <span className="truncate">{networkTitle}</span>
                  <span>{c.isFree ? 'مجاني 🎁' : `${batch.price}`}</span>
                </div>
                <div className="flex items-center justify-between gap-1.5 p-2">
                  <div className="min-w-0 flex-1 text-right">
                    <p className="text-[9px] text-slate-500">
                      #{idx + 1} · {batch.packageName}
                    </p>
                    <p className="mt-0.5 text-sm font-extrabold tracking-wider text-slate-900 tabular-nums" dir="ltr">
                      {c.username}
                    </p>
                    {c.password ? (
                      <p className="text-[11px] font-semibold text-slate-700 tabular-nums" dir="ltr">
                        Pass: {c.password}
                      </p>
                    ) : null}
                    {promoBadge ? <p className="mt-0.5 truncate text-[9px] text-emerald-700">{promoBadge}</p> : null}
                  </div>
                  {showQr && qrs[c.username] ? (
                    <img src={qrs[c.username]} alt="QR" className="size-12 shrink-0 rounded border border-slate-200" />
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div>
            <div className="mb-3 flex items-center justify-between border-b pb-2 text-sm font-bold">
              <span>
                {networkTitle} — دفعة #{batch.id} ({batch.packageName})
              </span>
              <span>
                العدد: {batch.count} · السعر: {batch.price} · الإجمالي: {(batch.count * batch.price).toLocaleString()}
              </span>
            </div>
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border p-1.5">#</th>
                  <th className="border p-1.5">رقم الكرت</th>
                  <th className="border p-1.5">كلمة المرور</th>
                  <th className="border p-1.5">الباقة</th>
                  <th className="border p-1.5">السعر</th>
                </tr>
              </thead>
              <tbody>
                {batch.cards.map((c, idx) => (
                  <tr key={c.id}>
                    <td className="border p-1.5 tabular-nums">{idx + 1}</td>
                    <td className="border p-1.5 font-bold tabular-nums" dir="ltr">{c.username}</td>
                    <td className="border p-1.5 tabular-nums" dir="ltr">{c.password || '—'}</td>
                    <td className="border p-1.5">{batch.packageName}</td>
                    <td className="border p-1.5 tabular-nums">{c.isFree ? 'مجاني' : batch.price}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
