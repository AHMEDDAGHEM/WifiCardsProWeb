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
    if (!router) return NextResponse.json({ failedLogins: [], guessers: [], bindings: [], conflicts: [], schedulers: [] })

    const password = decryptSecret(router.passwordEnc)
    const data = await withMikrotik({ host: router.host, port: router.port, username: router.username, password }, async (mk) => {
      const logs = await mk.list('/log/print').catch(() => [] as RosRow[])
      const failedLogins = logs
        .filter((l) => {
          const msg = (l.message ?? '').toLowerCase()
          return (
            msg.includes('login failed') ||
            msg.includes('invalid user') ||
            msg.includes('cannot log in') ||
            msg.includes('no more sessions') ||
            msg.includes('radius timeout') ||
            msg.includes('فشل')
          )
        })
        .slice(-60)
        .reverse()
        .map((l) => ({
          time: l.time ?? '',
          topics: l.topics ?? '',
          message: l.message ?? '',
        }))

      const guessers = (await mk.list('/ip/firewall/address-list/print', ['?list=card-guessers']).catch(() => [] as RosRow[])).map((g) => ({
        id: g['.id'] ?? '',
        address: g.address ?? '',
        comment: g.comment ?? '',
        timeout: g.timeout ?? '',
      }))

      const bindings = (await mk.list('/ip/hotspot/ip-binding/print').catch(() => [] as RosRow[]))
        .filter((b) => b.type === 'bypassed' || b.type === 'blocked')
        .map((b) => ({
          id: b['.id'] ?? '',
          mac: b['mac-address'] ?? '',
          address: b.address ?? '',
          type: b.type ?? '',
          comment: b.comment ?? '',
          disabled: b.disabled === 'true',
        }))

      const leases = await mk.list('/ip/dhcp-server/lease/print').catch(() => [] as RosRow[])
      const conflicts = leases
        .filter((l) => l.status === 'conflict')
        .map((l) => ({
          id: l['.id'] ?? '',
          address: l.address ?? '',
          mac: l['mac-address'] ?? '',
          server: l.server ?? '',
        }))

      const schedulers = (await mk.list('/system/scheduler/print').catch(() => [] as RosRow[])).map((s) => ({
        id: s['.id'] ?? '',
        name: s.name ?? '',
        interval: s.interval ?? '',
        nextRun: s['next-run'] ?? '',
        runCount: Number(s['run-count'] ?? 0),
        disabled: s.disabled === 'true',
      }))

      return { failedLogins, guessers, bindings, conflicts, schedulers }
    })

    return NextResponse.json({ routerName: router.name, routerId: router.id, ...data })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'تعذر قراءة بيانات الحماية' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const routerId = Number(body.routerId)
    const action = String(body.action ?? '')
    const router = await prisma.router.findUnique({ where: { id: routerId } })
    if (!router) return NextResponse.json({ error: 'الراوتر غير موجود' }, { status: 404 })

    const password = decryptSecret(router.passwordEnc)
    const msg = await withMikrotik({ host: router.host, port: router.port, username: router.username, password }, async (mk) => {
      if (action === 'clear_conflicts') {
        const leases = await mk.list('/ip/dhcp-server/lease/print')
        let removed = 0
        for (const l of leases) {
          if (l.status === 'conflict' && l['.id']) {
            await mk.run('/ip/dhcp-server/lease/remove', { numbers: l['.id'] })
            removed++
          }
        }
        return `تم تنظيف ${removed} تعارض DHCP`
      }
      if (action === 'block_ip') {
        const ip = String(body.address ?? '').trim()
        if (!ip) throw new Error('عنوان IP مطلوب')
        await mk.run('/ip/firewall/address-list/add', { list: 'card-guessers', address: ip, comment: 'Blocked via WifiCardsPro' })
        return `تم حظر ${ip} في قائمة card-guessers`
      }
      if (action === 'unblock_guesser') {
        const id = String(body.id ?? '')
        if (id) await mk.run('/ip/firewall/address-list/remove', { numbers: id })
        return 'تم فك الحظر'
      }
      if (action === 'block_mac') {
        const mac = String(body.mac ?? '').trim()
        if (!mac) throw new Error('عنوان MAC مطلوب')
        await mk.run('/ip/hotspot/ip-binding/add', { 'mac-address': mac, type: 'blocked', comment: 'Blocked via WifiCardsPro' })
        return `تم حظر الماك ${mac}`
      }
      if (action === 'remove_binding') {
        const id = String(body.id ?? '')
        if (id) await mk.run('/ip/hotspot/ip-binding/remove', { numbers: id })
        return 'تم حذف الربط'
      }
      if (action === 'clean_um_sessions') {
        const isV7 = (router.osVersion || '').startsWith('7')
        const path = isV7 ? '/user-manager/session' : '/tool/user-manager/session'
        const rows = await mk.list(`${path}/print`)
        let c = 0
        for (const r of rows) {
          if (r.active === 'false' && r['.id']) {
            await mk.run(`${path}/remove`, { numbers: r['.id'] })
            c++
          }
        }
        return `تم حذف ${c} جلسة مغلقة`
      }
      if (action === 'reboot') {
        await mk.run('/system/reboot')
        return 'تم إرسال أمر إعادة التشغيل'
      }
      throw new Error('إجراء غير معروف')
    })

    return NextResponse.json({ ok: true, message: msg })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'فشل تنفيذ الإجراء' }, { status: 500 })
  }
}
