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
    if (!router) return NextResponse.json({ packages: [] })

    const password = decryptSecret(router.passwordEnc)
    const isV7 = (router.osVersion || '').startsWith('7')

    const packages = await withMikrotik({ host: router.host, port: router.port, username: router.username, password }, async (mk) => {
      const list: Array<{ id: string; kind: 'um' | 'hs'; name: string; price: string; validity: string; rateLimit: string; sharedUsers: string }> = []
      const umPath = isV7 ? '/user-manager/profile/print' : '/tool/user-manager/profile/print'
      const umRows = await mk.list(umPath).catch(() => [] as RosRow[])
      for (const p of umRows) {
        list.push({
          id: p['.id'] ?? '',
          kind: 'um',
          name: p.name ?? '',
          price: p.price ?? '0',
          validity: p.validity ?? '—',
          rateLimit: p['rate-limit'] ?? 'مفتوح',
          sharedUsers: p['shared-users'] ?? '1',
        })
      }
      const hsRows = await mk.list('/ip/hotspot/user/profile/print').catch(() => [] as RosRow[])
      for (const p of hsRows) {
        list.push({
          id: p['.id'] ?? '',
          kind: 'hs',
          name: p.name ?? '',
          price: '—',
          validity: p['session-timeout'] ?? '—',
          rateLimit: p['rate-limit'] ?? 'مفتوح',
          sharedUsers: p['shared-users'] ?? '1',
        })
      }
      return list
    })

    return NextResponse.json({ routerId: router.id, routerName: router.name, isV7, packages })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'تعذر قراءة الباقات' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const routerId = Number(body.routerId)
    const action = String(body.action ?? 'save')
    const kind = body.kind === 'hs' ? 'hs' : 'um'
    const router = await prisma.router.findUnique({ where: { id: routerId } })
    if (!router) return NextResponse.json({ error: 'الراوتر غير موجود' }, { status: 404 })

    const password = decryptSecret(router.passwordEnc)
    const isV7 = (router.osVersion || '').startsWith('7')

    await withMikrotik({ host: router.host, port: router.port, username: router.username, password }, async (mk) => {
      if (action === 'delete') {
        const id = String(body.id ?? '')
        const base = kind === 'hs' ? '/ip/hotspot/user/profile' : isV7 ? '/user-manager/profile' : '/tool/user-manager/profile'
        await mk.run(`${base}/remove`, { numbers: id })
        return
      }

      const name = String(body.name ?? '').trim()
      const price = String(body.price ?? '0').trim()
      const validity = String(body.validity ?? '30d').trim()
      const rateLimit = String(body.rateLimit ?? '').trim()
      const sharedUsers = String(body.sharedUsers ?? '1').trim()
      if (!name) throw new Error('اسم الباقة مطلوب')

      if (kind === 'hs') {
        const params: Record<string, string> = { name, 'shared-users': sharedUsers }
        if (rateLimit) params['rate-limit'] = rateLimit
        if (validity && validity !== '—') params['session-timeout'] = validity
        if (body.id) await mk.run('/ip/hotspot/user/profile/set', { numbers: String(body.id), ...params })
        else await mk.run('/ip/hotspot/user/profile/add', params)
      } else if (isV7) {
        const params: Record<string, string> = { name, price, validity, 'name-for-users': name }
        if (body.id) await mk.run('/user-manager/profile/set', { numbers: String(body.id), ...params })
        else await mk.run('/user-manager/profile/add', params)
      } else {
        const params: Record<string, string> = { customer: 'admin', name, price, validity, 'name-for-users': name }
        if (body.id) await mk.run('/tool/user-manager/profile/set', { numbers: String(body.id), ...params })
        else await mk.run('/tool/user-manager/profile/add', params)
      }
    })

    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'فشل حفظ الباقة' }, { status: 500 })
  }
}
