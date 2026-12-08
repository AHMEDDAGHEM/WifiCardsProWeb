import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { decryptSecret, encryptSecret } from '@/lib/crypto'
import { withMikrotik } from '@/lib/mikrotik/client'

export async function GET() {
  const routers = await prisma.router.findMany({
    orderBy: [{ role: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      name: true,
      host: true,
      port: true,
      username: true,
      role: true,
      pairedBalancerId: true,
      wanInterfaces: true,
      osVersion: true,
      boardName: true,
      isActive: true,
      lastSyncAt: true,
    },
  })
  return NextResponse.json({ routers })
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const id = body.id ? Number(body.id) : null
    const name = String(body.name ?? '').trim()
    const host = String(body.host ?? '').trim()
    const port = Number(body.port || 8728)
    const username = String(body.username ?? 'admin').trim()
    const password = String(body.password ?? '')
    const role = body.role === 'balancer' ? 'balancer' : 'hotspot'
    const pairedBalancerId = body.pairedBalancerId ? Number(body.pairedBalancerId) : null
    const wanInterfaces = String(body.wanInterfaces ?? '').trim()

    if (!name || !host) {
      return NextResponse.json({ error: 'الاسم وعنوان IP مطلوبان' }, { status: 400 })
    }

    // Test connection if password provided
    let osVersion = ''
    let boardName = ''
    let testPwd = password
    if (!testPwd && id) {
      const existing = await prisma.router.findUnique({ where: { id } })
      if (existing) testPwd = decryptSecret(existing.passwordEnc)
    }

    if (body.testConnection !== false) {
      await withMikrotik({ host, port, username, password: testPwd }, async (mk) => {
        const r = (await mk.list('/system/resource/print'))[0] ?? {}
        osVersion = r.version ?? ''
        boardName = r['board-name'] ?? ''
      })
    }

    if (id) {
      const data: Record<string, unknown> = {
        name, host, port, username, role, pairedBalancerId, wanInterfaces,
      }
      if (password) data.passwordEnc = encryptSecret(password)
      if (osVersion) {
        data.osVersion = osVersion
        data.boardName = boardName
      }
      const updated = await prisma.router.update({ where: { id }, data })
      return NextResponse.json({ router: updated })
    }

    const created = await prisma.router.create({
      data: {
        name,
        host,
        port,
        username,
        passwordEnc: encryptSecret(password),
        role,
        pairedBalancerId,
        wanInterfaces,
        osVersion,
        boardName,
      },
    })
    return NextResponse.json({ router: created })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'فشل حفظ أو اختبار الراوتر' }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url)
  const id = Number(searchParams.get('id'))
  if (!id) return NextResponse.json({ error: 'معرف غير صالح' }, { status: 400 })
  await prisma.router.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
