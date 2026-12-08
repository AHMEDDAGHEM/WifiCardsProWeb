import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const routerId = Number(searchParams.get('routerId')) || undefined
  const days = Math.min(90, Math.max(1, Number(searchParams.get('days')) || 14))
  const fromParam = searchParams.get('from')
  const toParam = searchParams.get('to')

  const now = new Date()
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startYesterday = new Date(startToday.getTime() - 86400 * 1000)
  const start24h = new Date(now.getTime() - 24 * 3600 * 1000)

  const startRange = fromParam ? new Date(`${fromParam}T00:00:00`) : new Date(now.getTime() - days * 86400 * 1000)
  const endRange = toParam ? new Date(`${toParam}T23:59:59.999`) : now

  const whereBase = routerId ? { routerId } : {}
  const [sales, yestSales] = await Promise.all([
    prisma.cardSale.findMany({
      where: { ...whereBase, activatedAt: { gte: startRange, lte: endRange } },
      orderBy: { activatedAt: 'asc' },
    }),
    prisma.cardSale.findMany({
      where: { ...whereBase, activatedAt: { gte: startYesterday, lt: startToday } },
    }),
  ])

  let todayCount = 0
  let todayTotal = 0
  let last24Count = 0
  let last24Total = 0

  const byDay = new Map<string, { day: string; count: number; total: number }>()
  const byPkg = new Map<string, { name: string; count: number; total: number }>()
  const byVlan = new Map<string, { name: string; count: number; total: number }>()
  const byHour = Array.from({ length: 24 }, (_, h) => ({ hour: `${String(h).padStart(2, '0')}:00`, count: 0, total: 0 }))
  const bySource = new Map<string, { source: string; count: number; total: number }>()

  for (const s of sales) {
    const dt = new Date(s.activatedAt)
    if (dt >= startToday) {
      todayCount++
      todayTotal += s.price
    }
    if (dt >= start24h) {
      last24Count++
      last24Total += s.price
    }
    const dayKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
    const dRow = byDay.get(dayKey) ?? { day: dayKey, count: 0, total: 0 }
    dRow.count++
    dRow.total += s.price
    byDay.set(dayKey, dRow)

    const pName = s.packageName || 'غير محدد'
    const pRow = byPkg.get(pName) ?? { name: pName, count: 0, total: 0 }
    pRow.count++
    pRow.total += s.price
    byPkg.set(pName, pRow)

    const vName = s.nasPort || 'غير محدد'
    const vRow = byVlan.get(vName) ?? { name: vName, count: 0, total: 0 }
    vRow.count++
    vRow.total += s.price
    byVlan.set(vName, vRow)

    const h = dt.getHours()
    byHour[h].count++
    byHour[h].total += s.price

    const src = s.dateSource || 'unknown'
    const sRow = bySource.get(src) ?? { source: src, count: 0, total: 0 }
    sRow.count++
    sRow.total += s.price
    bySource.set(src, sRow)
  }

  const yesterdayTotal = yestSales.reduce((a, b) => a + b.price, 0)
  const yesterdayCount = yestSales.length
  const growthVsYesterdayPct = yesterdayTotal > 0 ? Number((((last24Total - yesterdayTotal) * 100) / yesterdayTotal).toFixed(1)) : 0

  return NextResponse.json({
    todayCount,
    todayTotal,
    yesterdayCount,
    yesterdayTotal,
    growthVsYesterdayPct,
    last24Count,
    last24Total,
    rangeCount: sales.length,
    rangeTotal: sales.reduce((a, b) => a + b.price, 0),
    byDay: Array.from(byDay.values()),
    byPackage: Array.from(byPkg.values()).sort((a, b) => b.total - a.total),
    byVlan: Array.from(byVlan.values()).sort((a, b) => b.total - a.total),
    byHour,
    bySource: Array.from(bySource.values()),
    recentSales: sales.slice(-60).reverse(),
  })
}
