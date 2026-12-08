import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { decryptSecret } from '@/lib/crypto'
import { withMikrotik } from '@/lib/mikrotik/client'
import { inspectVlansLive } from '@/lib/mikrotik/noc'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const routerId = Number(searchParams.get('routerId'))
    const routers = await prisma.router.findMany({ where: { isActive: true }, orderBy: { id: 'asc' } })
    const router = (routerId ? routers.find((r) => r.id === routerId) : null) ?? routers.find((r) => r.role === 'hotspot') ?? routers[0]
    if (!router) return NextResponse.json({ vlans: [], conflictsCount: 0 })

    const password = decryptSecret(router.passwordEnc)
    const [{ vlans, conflictsCount }, sales] = await Promise.all([
      withMikrotik({ host: router.host, port: router.port, username: router.username, password }, (mk) => inspectVlansLive(mk)),
      prisma.cardSale.groupBy({
        by: ['nasPort'],
        where: { routerId: router.id, activatedAt: { gte: new Date(Date.now() - 30 * 86400 * 1000) } },
        _count: { _all: true },
        _sum: { price: true },
      }),
    ])

    const revByNas = new Map<string, { count: number; total: number }>()
    for (const s of sales) {
      if (!s.nasPort) continue
      revByNas.set(s.nasPort, { count: s._count._all, total: s._sum.price ?? 0 })
    }

    const enriched = vlans.map((v) => {
      const s = revByNas.get(v.name) ?? revByNas.get(`hs-${v.name}`) ?? { count: 0, total: 0 }
      return { ...v, salesCount: s.count, salesTotal: s.total }
    })

    return NextResponse.json({ routerName: router.name, vlans: enriched, conflictsCount })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'تعذر قراءة الفيلانات' }, { status: 500 })
  }
}
