import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { decryptSecret } from '@/lib/crypto'
import { withMikrotik } from '@/lib/mikrotik/client'
import { inspectTopConsumers } from '@/lib/mikrotik/noc'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const routerId = Number(searchParams.get('routerId'))
    const routers = await prisma.router.findMany({ where: { isActive: true }, orderBy: { id: 'asc' } })
    const router = (routerId ? routers.find((r) => r.id === routerId) : null) ?? routers.find((r) => r.role === 'hotspot') ?? routers[0]
    if (!router) return NextResponse.json({ consumers: [] })

    const password = decryptSecret(router.passwordEnc)
    const consumers = await withMikrotik({ host: router.host, port: router.port, username: router.username, password }, (mk) =>
      inspectTopConsumers(mk)
    )
    return NextResponse.json({ routerName: router.name, consumers })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'تعذر قراءة المستهلكين' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const routerId = Number(body.routerId)
    const activeId = String(body.activeId ?? '')
    const action = String(body.action ?? 'kick')
    const router = await prisma.router.findUnique({ where: { id: routerId } })
    if (!router || !activeId) return NextResponse.json({ error: 'بيانات غير مكتملة' }, { status: 400 })

    const password = decryptSecret(router.passwordEnc)
    await withMikrotik({ host: router.host, port: router.port, username: router.username, password }, async (mk) => {
      if (action === 'kick') {
        await mk.run('/ip/hotspot/active/remove', { numbers: activeId })
      }
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'تعذر تنفيذ الإجراء' }, { status: 500 })
  }
}
