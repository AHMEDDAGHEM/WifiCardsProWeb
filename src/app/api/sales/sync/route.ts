import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { decryptSecret } from '@/lib/crypto'
import { withMikrotik } from '@/lib/mikrotik/client'
import { fetchRouterSalesAndPackages } from '@/lib/mikrotik/noc'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const routerId = Number(body.routerId)
    const router = await prisma.router.findUnique({ where: { id: routerId } })
    if (!router) return NextResponse.json({ error: 'الراوتر غير موجود' }, { status: 404 })

    const password = decryptSecret(router.passwordEnc)
    const result = await withMikrotik({ host: router.host, port: router.port, username: router.username, password }, (mk) =>
      fetchRouterSalesAndPackages(mk, { host: router.host, username: router.username, password })
    )

    await prisma.router.update({
      where: { id: router.id },
      data: { osVersion: result.osVersion, boardName: result.boardName, lastSyncAt: new Date() },
    })

    for (const p of result.packages) {
      if (!p.name) continue
      await prisma.package.upsert({
        where: { routerId_name_kind: { routerId: router.id, name: p.name, kind: p.kind } },
        update: { price: p.price, validity: p.validity },
        create: { routerId: router.id, name: p.name, price: p.price, validity: p.validity, kind: p.kind },
      })
    }

    // Batch upsert sales inside transaction
    let synced = 0
    await prisma.$transaction(async (tx) => {
      for (const s of result.sales) {
        await tx.cardSale.upsert({
          where: { routerId_username: { routerId: router.id, username: s.username } },
          update: {
            packageName: s.packageName,
            price: s.price,
            activatedAt: s.activatedAt,
            dateSource: s.dateSource,
            nasPort: s.nasPort || undefined,
          },
          create: {
            routerId: router.id,
            username: s.username,
            packageName: s.packageName,
            price: s.price,
            activatedAt: s.activatedAt,
            dateSource: s.dateSource,
            nasPort: s.nasPort,
            uptimeSec: s.uptimeSec,
            bytesTotal: s.bytesTotal,
          },
        })
        synced++
      }
    })

    return NextResponse.json({ ok: true, synced, packages: result.packages.length, note: result.note })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'فشلت مزامنة المبيعات' }, { status: 500 })
  }
}
