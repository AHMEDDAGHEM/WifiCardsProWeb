import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { decryptSecret } from '@/lib/crypto'
import { withMikrotik } from '@/lib/mikrotik/client'
import { buildRscScript, uploadCardsToRouter } from '@/lib/mikrotik/cards'

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const id = Number(searchParams.get('id'))
  if (id) {
    const batch = await prisma.batch.findUnique({
      where: { id },
      include: { router: { select: { id: true, name: true, osVersion: true } }, cards: true },
    })
    if (!batch) return NextResponse.json({ error: 'الدفعة غير موجودة' }, { status: 404 })
    return NextResponse.json({ batch })
  }

  const batches = await prisma.batch.findMany({
    orderBy: { createdAt: 'desc' },
    include: { router: { select: { id: true, name: true } } },
    take: 100,
  })
  return NextResponse.json({ batches })
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const id = Number(body.id)
    const action = String(body.action ?? 'upload')
    const batch = await prisma.batch.findUnique({
      where: { id },
      include: { router: true, cards: true },
    })
    if (!batch) return NextResponse.json({ error: 'الدفعة غير موجودة' }, { status: 404 })
    const isV7 = (batch.router.osVersion || '').startsWith('7')

    if (action === 'rsc') {
      const rsc = buildRscScript({
        isV7,
        kind: batch.kind === 'hs' ? 'hs' : 'um',
        packageName: batch.packageName,
        sharedUsers: 1,
        cards: batch.cards,
      })
      return new NextResponse(rsc, {
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Content-Disposition': `attachment; filename="batch-${batch.id}-${batch.packageName}.rsc"`,
        },
      })
    }

    if (action === 'upload') {
      const password = decryptSecret(batch.router.passwordEnc)
      const res = await withMikrotik(
        { host: batch.router.host, port: batch.router.port, username: batch.router.username, password },
        (mk) =>
          uploadCardsToRouter(mk, {
            isV7,
            kind: batch.kind === 'hs' ? 'hs' : 'um',
            packageName: batch.packageName,
            sharedUsers: 1,
            cards: batch.cards,
          })
      )
      await prisma.batch.update({ where: { id }, data: { status: 'uploaded' } })
      return NextResponse.json({ ok: true, ...res })
    }

    return NextResponse.json({ error: 'إجراء غير معروف' }, { status: 400 })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'فشل العملية' }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url)
  const id = Number(searchParams.get('id'))
  if (!id) return NextResponse.json({ error: 'معرف غير صالح' }, { status: 400 })
  await prisma.batch.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
