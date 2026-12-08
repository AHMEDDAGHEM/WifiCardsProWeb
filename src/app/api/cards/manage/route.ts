import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { decryptSecret } from '@/lib/crypto'
import { withMikrotik, type RosRow } from '@/lib/mikrotik/client'
import { formatBytes } from '@/lib/mikrotik/format'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const routerId = Number(searchParams.get('routerId'))
    const kind = searchParams.get('kind') === 'hs' ? 'hs' : 'um'
    const filter = searchParams.get('filter') || 'all'
    const search = (searchParams.get('q') || '').trim().toLowerCase()

    const routers = await prisma.router.findMany({ where: { isActive: true }, orderBy: { id: 'asc' } })
    const router = (routerId ? routers.find((r) => r.id === routerId) : null) ?? routers.find((r) => r.role === 'hotspot') ?? routers[0]
    if (!router) return NextResponse.json({ cards: [], total: 0 })

    const password = decryptSecret(router.passwordEnc)
    const isV7 = (router.osVersion || '').startsWith('7')

    const allCards = await withMikrotik({ host: router.host, port: router.port, username: router.username, password }, async (mk) => {
      if (kind === 'hs') {
        const rows = await mk.list('/ip/hotspot/user/print').catch(() => [] as RosRow[])
        return rows.map((u) => {
          const disabled = u.disabled === 'true'
          const used = Number(u['bytes-in'] ?? 0) + Number(u['bytes-out'] ?? 0) > 0 || (u.uptime ?? '0s') !== '0s'
          return {
            id: u['.id'] ?? '',
            username: u.name ?? '',
            profile: u.profile ?? '—',
            uptime: u.uptime ?? '0s',
            bytes: formatBytes(Number(u['bytes-in'] ?? 0) + Number(u['bytes-out'] ?? 0)),
            lastSeen: '—',
            disabled,
            status: disabled ? 'معطّل' : used ? 'مستخدم' : 'جديد',
          }
        })
      }

      const umRows = await mk.list(isV7 ? '/user-manager/user/print' : '/tool/user-manager/user/print').catch(() => [] as RosRow[])
      return umRows.map((u) => {
        const disabled = u.disabled === 'true'
        const username = u.username ?? u.name ?? ''
        const prof = u['actual-profile'] ?? ''
        const ls = u['last-seen'] ?? 'never'
        const used = ls !== 'never' || Number(u['download-used'] ?? 0) > 0
        const expired = !isV7 && used && !prof
        return {
          id: u['.id'] ?? '',
          username,
          profile: prof || (expired ? 'منتهي' : '—'),
          uptime: u['uptime-used'] ?? '0s',
          bytes: formatBytes(Number(u['download-used'] ?? 0) + Number(u['upload-used'] ?? 0)),
          lastSeen: ls,
          disabled,
          status: disabled ? 'معطّل' : expired ? 'منتهي' : used ? 'مستخدم' : 'جديد',
        }
      })
    })

    const filtered = allCards.filter((c) => {
      if (filter === 'new' && c.status !== 'جديد') return false
      if (filter === 'used' && c.status !== 'مستخدم') return false
      if (filter === 'expired' && c.status !== 'منتهي') return false
      if (filter === 'disabled' && !c.disabled) return false
      if (search && !c.username.toLowerCase().includes(search) && !c.profile.toLowerCase().includes(search)) return false
      return true
    })

    return NextResponse.json({
      routerId: router.id,
      routerName: router.name,
      total: allCards.length,
      filteredCount: filtered.length,
      counts: {
        new: allCards.filter((c) => c.status === 'جديد').length,
        used: allCards.filter((c) => c.status === 'مستخدم').length,
        expired: allCards.filter((c) => c.status === 'منتهي').length,
        disabled: allCards.filter((c) => c.disabled).length,
      },
      cards: filtered.slice(0, 200),
    })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'تعذر قراءة الكروت' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const routerId = Number(body.routerId)
    const kind = body.kind === 'hs' ? 'hs' : 'um'
    const action = String(body.action ?? '')
    const router = await prisma.router.findUnique({ where: { id: routerId } })
    if (!router) return NextResponse.json({ error: 'الراوتر غير موجود' }, { status: 404 })

    const password = decryptSecret(router.passwordEnc)
    const isV7 = (router.osVersion || '').startsWith('7')
    const base = kind === 'hs' ? '/ip/hotspot/user' : isV7 ? '/user-manager/user' : '/tool/user-manager/user'

    const msg = await withMikrotik({ host: router.host, port: router.port, username: router.username, password }, async (mk) => {
      if (action === 'remove_expired') {
        if (kind === 'um' && !isV7) {
          const rows = await mk.list('/tool/user-manager/user/print')
          let removed = 0
          for (const u of rows) {
            if (!u['actual-profile'] && (u['last-seen'] ?? 'never') !== 'never' && u['.id']) {
              await mk.run('/tool/user-manager/user/remove', { numbers: u['.id'] })
              removed++
            }
          }
          return `تم حذف ${removed} كرت منتهي`
        }
        return 'حذف المنتهي متاح مباشرة لـ User Manager v6'
      }
      if (action === 'toggle' && body.id) {
        await mk.run(`${base}/set`, { numbers: String(body.id), disabled: body.disabled ? 'yes' : 'no' })
        return body.disabled ? 'تم تعطيل الكرت' : 'تم تفعيل الكرت'
      }
      if (action === 'delete' && body.id) {
        await mk.run(`${base}/remove`, { numbers: String(body.id) })
        return 'تم حذف الكرت'
      }
      throw new Error('إجراء غير معروف')
    })

    return NextResponse.json({ ok: true, message: msg })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'فشل تنفيذ الإجراء' }, { status: 500 })
  }
}
