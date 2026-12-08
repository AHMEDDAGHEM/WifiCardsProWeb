'use client'

import { useEffect, useState } from 'react'
import { Save, Send } from 'lucide-react'
import { Button, Card, Field, Input, PageHeader, Select } from '@/components/control/ui'
import { toast } from 'sonner'

export default function SettingsPage() {
  const [currency, setCurrency] = useState('ر.ي')
  const [tgToken, setTgToken] = useState('')
  const [tgChatId, setTgChatId] = useState('')
  const [saving, setSaving] = useState(false)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    fetch('/api/settings')
      .then((r) => r.json())
      .then((d) => {
        if (d.currency) setCurrency(d.currency)
        if (d.tgToken) setTgToken(d.tgToken)
        if (d.tgChatId) setTgChatId(d.tgChatId)
      })
  }, [])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save', currency, tgToken, tgChatId }),
      })
      if (!res.ok) throw new Error('فشل الحفظ')
      toast.success('تم حفظ الإعدادات بنجاح')
    } catch {
      toast.error('تعذر حفظ الإعدادات')
    } finally {
      setSaving(false)
    }
  }

  async function sendClosing() {
    setSending(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send_closing' }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      toast.success('تم إرسال تقرير الإغلاق اليومي إلى تيليجرام بنجاح')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشل إرسال التقرير')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="الإعدادات والأتمتة وتيليجرام" description="إعداد العملة وربط بوت تيليجرام لإرسال تقارير الإغلاق اليومي والتنبيهات" />

      <Card className="p-5">
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <Field label="العملة الافتراضية" htmlFor="s-cur">
            <Select id="s-cur" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              <option value="ر.ي">ريال يمني (ر.ي)</option>
              <option value="ر.س">ريال سعودي (ر.س)</option>
              <option value="$">دولار ($)</option>
            </Select>
          </Field>
          <Field label="Telegram Chat ID" htmlFor="s-chat">
            <Input id="s-chat" dir="ltr" value={tgChatId} onChange={(e) => setTgChatId(e.target.value)} placeholder="123456789" />
          </Field>
          <Field label="Telegram Bot Token" htmlFor="s-tok" className="sm:col-span-2">
            <Input id="s-tok" dir="ltr" value={tgToken} onChange={(e) => setTgToken(e.target.value)} placeholder="123456:ABC-DEF..." />
          </Field>
          <div className="flex flex-wrap gap-3 sm:col-span-2">
            <Button type="submit" variant="gold" loading={saving}>
              <Save className="size-4" />
              حفظ الإعدادات
            </Button>
            <Button type="button" variant="primary" loading={sending} onClick={sendClosing}>
              <Send className="size-4" />
              إرسال تقرير الإغلاق اليومي الآن
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
