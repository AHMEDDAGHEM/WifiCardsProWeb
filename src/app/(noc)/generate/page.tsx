'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Printer, Sparkles, Upload } from 'lucide-react'
import { Button, Card, Field, Input, PageHeader, Select } from '@/components/control/ui'
import { toast } from 'sonner'

type RouterMeta = { id: number; name: string; role: string }
type PkgRow = { kind: 'um' | 'hs'; name: string; price: string }

export default function GeneratePage() {
  const nav = useRouter()
  const [routers, setRouters] = useState<RouterMeta[]>([])
  const [routerId, setRouterId] = useState('')
  const [packages, setPackages] = useState<PkgRow[]>([])
  const [kind, setKind] = useState<'um' | 'hs'>('um')
  const [packageName, setPackageName] = useState('')
  const [price, setPrice] = useState('0')
  const [count, setCount] = useState('50')
  const [prefix, setPrefix] = useState('')
  const [userLen, setUserLen] = useState('8')
  const [userMode, setUserMode] = useState('digits')
  const [passMode, setPassMode] = useState('empty') // empty | same | digits | mixed
  const [passLen, setPassLen] = useState('6')
  const [sharedUsers, setSharedUsers] = useState('1')
  const [freeEveryN, setFreeEveryN] = useState('0')
  const [vlan, setVlan] = useState('')
  const [note, setNote] = useState('')
  const [uploadNow, setUploadNow] = useState(true)
  const [csvText, setCsvText] = useState('')
  const [running, setRunning] = useState(false)

  const loadPackages = useCallback(async (rid: string) => {
    if (!rid) return
    const res = await fetch(`/api/packages?routerId=${rid}`).then((r) => r.json())
    const list: PkgRow[] = res.packages ?? []
    setPackages(list)
    const first = list.find((p) => p.kind === kind) ?? list[0]
    if (first) {
      setPackageName(first.name)
      setPrice(first.price === '—' ? '0' : first.price)
    }
  }, [kind])

  useEffect(() => {
    fetch('/api/routers')
      .then((r) => r.json())
      .then((d) => {
        const list = (d.routers ?? []).filter((x: RouterMeta) => x.role === 'hotspot')
        setRouters(list)
        if (list.length > 0) {
          const id = String(list[0].id)
          setRouterId(id)
          loadPackages(id)
        }
      })
  }, [loadPackages])

  function onSelectPkg(name: string) {
    setPackageName(name)
    const found = packages.find((p) => p.name === name && p.kind === kind)
    if (found && found.price !== '—') setPrice(found.price)
  }

  async function onGenerate(e: React.FormEvent) {
    e.preventDefault()
    if (!routerId || !packageName) return
    setRunning(true)
    try {
      const importedCards = csvText.trim()
        ? csvText
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
            .map((line) => {
              const parts = line.split(/[,;\t]/).map((s) => s.trim())
              return { username: parts[0], password: parts[1] ?? '' }
            })
        : undefined

      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routerId: Number(routerId),
          kind,
          packageName,
          price: Number(price || 0),
          count: Number(count || 50),
          prefix,
          userLen: Number(userLen || 8),
          userMode,
          emptyPass: passMode === 'empty',
          sameAsUser: passMode === 'same',
          passLen: Number(passLen || 6),
          passMode: passMode === 'mixed' ? 'mixed' : 'digits',
          sharedUsers: Number(sharedUsers || 1),
          freeEveryN: Number(freeEveryN || 0),
          vlan,
          note,
          uploadNow,
          importedCards,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      toast.success(
        uploadNow
          ? `تم توليد ${json.count} كرت ورفع ${json.uploaded} للراوتر (تخطي ${json.skipped})`
          : `تم حفظ دفعة معلّقة بـ ${json.count} كرت`
      )
      nav.push(`/print/${json.batchId}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل التوليد')
    } finally {
      setRunning(false)
    }
  }

  const filteredPkgs = packages.filter((p) => p.kind === kind)

  return (
    <div className="space-y-6">
      <PageHeader title="توليد واستيراد الكروت" description="ولّد كروتاً جديدة أو استورد من CSV وارفعها للراوتر ثم انتقل لاستوديو الطباعة فوراً" />

      <Card className="p-5">
        <form onSubmit={onGenerate} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="الراوتر" htmlFor="g-r">
            <Select id="g-r" value={routerId} onChange={(e) => { setRouterId(e.target.value); loadPackages(e.target.value) }}>
              {routers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="النظام" htmlFor="g-k">
            <Select id="g-k" value={kind} onChange={(e) => setKind(e.target.value as 'um' | 'hs')}>
              <option value="um">User Manager</option>
              <option value="hs">Hotspot</option>
            </Select>
          </Field>
          <Field label="الباقة" htmlFor="g-p">
            <Select id="g-p" value={packageName} onChange={(e) => onSelectPkg(e.target.value)} required>
              {filteredPkgs.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name} ({p.price})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="سعر الكرت" htmlFor="g-pr">
            <Input id="g-pr" type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
          </Field>

          <Field label="عدد الكروت" htmlFor="g-cnt">
            <Input id="g-cnt" type="number" min={1} max={2000} value={count} onChange={(e) => setCount(e.target.value)} />
          </Field>
          <Field label="بادئة (Prefix)" htmlFor="g-pre">
            <Input id="g-pre" dir="ltr" value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="اختياري" />
          </Field>
          <Field label="طول رقم الكرت" htmlFor="g-ul">
            <Input id="g-ul" type="number" min={4} max={16} value={userLen} onChange={(e) => setUserLen(e.target.value)} />
          </Field>
          <Field label="نمط الكرت" htmlFor="g-um">
            <Select id="g-um" value={userMode} onChange={(e) => setUserMode(e.target.value)}>
              <option value="digits">أرقام فقط</option>
              <option value="lower">حروف صغيرة وأرقام</option>
              <option value="upper">حروف كبيرة وأرقام</option>
              <option value="mixed">مختلط</option>
            </Select>
          </Field>

          <Field label="كلمة المرور" htmlFor="g-pm">
            <Select id="g-pm" value={passMode} onChange={(e) => setPassMode(e.target.value)}>
              <option value="empty">بدون كلمة سر (فارغة)</option>
              <option value="same">نفس رقم الكرت</option>
              <option value="digits">أرقام عشوائية</option>
              <option value="mixed">حروف وأرقام عشوائية</option>
            </Select>
          </Field>
          <Field label="طول كلمة المرور" htmlFor="g-pl">
            <Input id="g-pl" type="number" value={passLen} onChange={(e) => setPassLen(e.target.value)} disabled={passMode === 'empty' || passMode === 'same'} />
          </Field>
          <Field label="أجهزة لكل كرت" htmlFor="g-sh">
            <Input id="g-sh" type="number" min={1} value={sharedUsers} onChange={(e) => setSharedUsers(e.target.value)} />
          </Field>
          <Field label="عرض مجاني كل N كرت" htmlFor="g-fr">
            <Input id="g-fr" type="number" min={0} value={freeEveryN} onChange={(e) => setFreeEveryN(e.target.value)} />
          </Field>

          <Field label="الرفع للراوتر" htmlFor="g-up">
            <Select id="g-up" value={uploadNow ? '1' : '0'} onChange={(e) => setUploadNow(e.target.value === '1')}>
              <option value="1">رفع مباشر للراوتر + حفظ</option>
              <option value="0">حفظ كدفعة معلّقة فقط (أرشيف)</option>
            </Select>
          </Field>
          <Field label="فيلان / برج (اختياري)" htmlFor="g-vl">
            <Input id="g-vl" value={vlan} onChange={(e) => setVlan(e.target.value)} placeholder="AP101" />
          </Field>
          <Field label="ملاحظة الدفعة" htmlFor="g-nt" className="lg:col-span-2">
            <Input id="g-nt" value={note} onChange={(e) => setNote(e.target.value)} placeholder="ملاحظة للموزع..." />
          </Field>

          <div className="lg:col-span-4">
            <label className="mb-1.5 block text-sm font-semibold text-foreground/85">استيراد كروت جاهزة (اختياري — سطر لكل كرت: مستخدم,كلمة_سر)</label>
            <textarea
              rows={3}
              dir="ltr"
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="اتركه فارغاً للتوليد التلقائي، أو الصق كروت CSV هنا..."
              className="block w-full rounded-xl border border-primary/15 bg-white px-3.5 py-2.5 text-sm focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-3 lg:col-span-4">
            <Button type="submit" variant="gold" loading={running}>
              {uploadNow ? <Upload className="size-4" /> : <Sparkles className="size-4" />}
              <Printer className="size-4" />
              {uploadNow ? 'توليد ورفع وفتح الطباعة' : 'حفظ دفعة معلّقة وفتح الطباعة'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
