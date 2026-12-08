import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { decryptSecret } from '@/lib/crypto'
import { withMikrotik, type RosRow } from '@/lib/mikrotik/client'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const routerId = Number(searchParams.get('routerId'))
    const routers = await prisma.router.findMany({ where: { isActive: true }, orderBy: { id: 'asc' } })
    const router = (routerId ? routers.find((r) => r.id === routerId) : null) ?? routers.find((r) => r.role === 'hotspot') ?? routers[0]
    if (!router) return NextResponse.json({ secrets: [], profiles: [] })

    const password = decryptSecret(router.passwordEnc)
    const data = await withMikrotik({ host: router.host, port: router.port, username: router.username, password }, async (mk) => {
      const secrets = await mk.list('/ppp/secret/print').catch(() => [] as RosRow[])
      const active = await mk.list('/ppp/active/print').catch(() => [] as RosRow[])
      const profiles = await mk.list('/ppp/profile/print').catch(() => [] as RosRow[])
      const activeMap = new Map(active.map((a) => [a.name ?? '', a]))

      const rows = secrets.map((s) => {
        const act = activeMap.get(s.name ?? '')
        return {
          id: s['.id'] ?? '',
          name: s.name ?? '',
          password: s.password ?? '',
          profile: s.profile ?? 'default',
          service: s.service ?? 'any',
          comment: s.comment ?? '',
          disabled: s.disabled === 'true',
          online: Boolean(act),
          address: act?.address ?? s['remote-address'] ?? '—',
          uptime: act?.uptime ?? '—',
          activeId: act?.['.id'] ?? '',
        }
      })

      return { secrets: rows, profiles: profiles.map((p) => p.name ?? '').filter(Boolean) }
    })

    return NextResponse.json({ routerId: router.id, routerName: router.name, ...data })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'تعذر قراءة PPPoE' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const routerId = Number(body.routerId)
    const action = String(body.action ?? 'add')
    const router = await prisma.router.findUnique({ where: { id: routerId } })
    if (!router) return NextResponse.json({ error: 'الراوتر غير موجود' }, { status: 404 })
    const password = decryptSecret(router.passwordEnc)

    await withMikrotik({ host: router.host, port: router.port, username: router.username, password }, async (mk) => {
      if (action === 'add') {
        await mk.run('/ppp/secret/add', {
          name: String(body.name ?? ''),
          password: String(body.password ?? ''),
          profile: String(body.profile ?? 'default'),
          service: 'pppoe',
          comment: String(body.comment ?? ''),
        })
      } else if (action === 'toggle' && body.id) {
        await mk.run('/ppp/secret/set', { numbers: String(body.id), disabled: body.disabled ? 'yes' : 'no' })
      } else if (action === 'kick' && body.activeId) {
        await mk.run('/ppp/active/remove', { numbers: String(body.activeId) })
      } else if (action === 'delete' && body.id) {
        await mk.run('/ppp/secret/remove', { numbers: String(body.id) })
      }
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'فشل العملية' }, { status: 500 })
  }
}
