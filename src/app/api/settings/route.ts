import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET() {
  const rows = await prisma.setting.findMany()
  const map: Record<string, string> = {}
  for (const r of rows) map[r.key] = r.value
  return NextResponse.json({
    currency: map.currency || 'ر.ي',
    tgToken: map.tg_token || '',
    tgChatId: map.tg_chat_id || '',
  })
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    if (body.action === 'save') {
      const pairs: Array<[string, string]> = [
        ['currency', String(body.currency ?? 'ر.ي')],
        ['tg_token', String(body.tgToken ?? '').trim()],
        ['tg_chat_id', String(body.tgChatId ?? '').trim()],
      ]
      for (const [key, value] of pairs) {
        await prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } })
      }
      return NextResponse.json({ ok: true })
    }

    if (body.action === 'send_closing') {
      const rows = await prisma.setting.findMany()
      const map: Record<string, string> = {}
      for (const r of rows) map[r.key] = r.value
      const token = map.tg_token
      const chatId = map.tg_chat_id
      const currency = map.currency || 'ر.ي'
      if (!token || !chatId) {
        return NextResponse.json({ error: 'أدخل Bot Token و Chat ID واحفظهما أولاً' }, { status: 400 })
      }

      const now = new Date()
      const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      const start24h = new Date(now.getTime() - 24 * 3600 * 1000)

      const [todaySales, sales24, points, lastSnap] = await Promise.all([
        prisma.cardSale.findMany({ where: { activatedAt: { gte: startToday } } }),
        prisma.cardSale.findMany({ where: { activatedAt: { gte: start24h } } }),
        prisma.sellingPoint.findMany({ include: { debts: true } }),
        prisma.nocSnapshot.findFirst({ orderBy: { createdAt: 'desc' }, include: { router: true } }),
      ])

      const todayTotal = todaySales.reduce((a, b) => a + b.price, 0)
      const total24 = sales24.reduce((a, b) => a + b.price, 0)
      const debtTotal = points.reduce((s, p) => s + p.debts.reduce((a, b) => a + (b.amount - b.paidAmount), 0), 0)

      const text = [
        `📊 *تقرير الإغلاق اليومي — WifiCardsPro NOC*`,
        `📅 ${now.toLocaleString('ar-YE')}`,
        ``,
        `💰 *مبيعات اليوم (من 00:00):* ${todayTotal.toLocaleString()} ${currency} (${todaySales.length} كرت)`,
        `⏱ *مبيعات آخر 24 ساعة:* ${total24.toLocaleString()} ${currency} (${sales24.length} كرت)`,
        `📒 *إجمالي الديون المتبقية:* ${debtTotal.toLocaleString()} ${currency}`,
        lastSnap
          ? `📡 *آخر فحص (${lastSnap.router.name}):* ${lastSnap.activeUsers} متصل | سحب ${lastSnap.downloadMbps}M | بنج ${lastSnap.pingExtMs}ms | CPU ${lastSnap.cpuLoad}%`
          : '',
      ]
        .filter(Boolean)
        .join('\n')

      const tgRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'Markdown' }),
      })
      const tgJson = await tgRes.json()
      if (!tgRes.ok || !tgJson.ok) {
        return NextResponse.json({ error: tgJson.description || 'فشل الإرسال لتيليجرام' }, { status: 400 })
      }
      return NextResponse.json({ ok: true })
    }

    return NextResponse.json({ error: 'إجراء غير معروف' }, { status: 400 })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'خطأ في الإعدادات' }, { status: 500 })
  }
}
