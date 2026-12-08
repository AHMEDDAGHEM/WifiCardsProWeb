import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { decryptSecret } from '@/lib/crypto'
import { withMikrotik } from '@/lib/mikrotik/client'
import { generateBatchCards, uploadCardsToRouter, type CardPatternMode } from '@/lib/mikrotik/cards'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const routerId = Number(body.routerId)
    const router = await prisma.router.findUnique({ where: { id: routerId } })
    if (!router) return NextResponse.json({ error: 'الراوتر غير موجود' }, { status: 404 })

    const kind: 'um' | 'hs' = body.kind === 'hs' ? 'hs' : 'um'
    const packageName = String(body.packageName ?? '').trim()
    const price = Number(body.price || 0)
    const sharedUsers = Math.max(1, Number(body.sharedUsers || 1))
    const uploadNow = body.uploadNow !== false
    const sellingPointId = body.sellingPointId ? Number(body.sellingPointId) : null
    const vlan = String(body.vlan ?? '').trim()
    const note = String(body.note ?? '').trim()

    if (!packageName) return NextResponse.json({ error: 'اختر الباقة' }, { status: 400 })

    let cards: Array<{ username: string; password: string; isFree: boolean }> = []
    if (Array.isArray(body.importedCards) && body.importedCards.length > 0) {
      cards = body.importedCards
        .map((c: { username?: string; password?: string }) => ({
          username: String(c.username ?? '').trim(),
          password: String(c.password ?? '').trim(),
          isFree: false,
        }))
        .filter((c: { username: string }) => c.username.length > 0)
    } else {
      const count = Math.min(2000, Math.max(1, Number(body.count || 20)))
      cards = generateBatchCards({
        count,
        prefix: String(body.prefix ?? '').trim(),
        userLen: Number(body.userLen || 8),
        userMode: (body.userMode as CardPatternMode) || 'digits',
        passLen: Number(body.passLen || 6),
        passMode: (body.passMode as CardPatternMode) || 'digits',
        emptyPass: Boolean(body.emptyPass),
        sameAsUser: Boolean(body.sameAsUser),
        freeEveryN: Number(body.freeEveryN || 0),
      })
    }

    if (cards.length === 0) return NextResponse.json({ error: 'لا توجد كروت للتوليد' }, { status: 400 })

    let uploadRes = { uploaded: 0, skipped: 0 }
    if (uploadNow) {
      const password = decryptSecret(router.passwordEnc)
      const isV7 = (router.osVersion || '').startsWith('7')
      uploadRes = await withMikrotik({ host: router.host, port: router.port, username: router.username, password }, (mk) =>
        uploadCardsToRouter(mk, { isV7, kind, packageName, sharedUsers, cards })
      )
    }

    const batch = await prisma.batch.create({
      data: {
        routerId: router.id,
        packageName,
        kind,
        count: cards.length,
        price,
        status: uploadNow ? 'uploaded' : 'pending',
        sellingPointId,
        vlan,
        note,
        cards: {
          create: cards.map((c) => ({ username: c.username, password: c.password, isFree: c.isFree })),
        },
      },
    })

    return NextResponse.json({ ok: true, batchId: batch.id, count: cards.length, ...uploadRes })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'فشل توليد الكروت' }, { status: 500 })
  }
}
