import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { decryptSecret } from '@/lib/crypto'
import { withMikrotik, type RosRow } from '@/lib/mikrotik/client'
import { formatBytes } from '@/lib/mikrotik/format'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const routerId = Number(searchParams.get('routerId'))
    const q = String(searchParams.get('q') ?? '').trim()
    if (!q) return NextResponse.json({ error: 'أدخل رقم الكرت أو IP أو MAC' }, { status: 400 })

    const routers = await prisma.router.findMany({ where: { isActive: true }, orderBy: { id: 'asc' } })
    const router = (routerId ? routers.find((r) => r.id === routerId) : null) ?? routers.find((r) => r.role === 'hotspot') ?? routers[0]
    if (!router) return NextResponse.json({ error: 'لا يوجد راوتر مضاف' }, { status: 404 })

    const password = decryptSecret(router.passwordEnc)
    const isV7 = (router.osVersion || '').startsWith('7')

    const result = await withMikrotik({ host: router.host, port: router.port, username: router.username, password }, async (mk) => {
      const umBase = isV7 ? '/user-manager' : '/tool/user-manager'
      const umUserFilter = isV7 ? [`?name=${q}`] : [`?username=${q}`]
      let umUser = (await mk.list(`${umBase}/user/print`, umUserFilter).catch(() => [] as RosRow[]))[0] ?? null
      const hsUser = (await mk.list('/ip/hotspot/user/print', [`?name=${q}`]).catch(() => [] as RosRow[]))[0] ?? null
      const activeList = await mk.list('/ip/hotspot/active/print').catch(() => [] as RosRow[])
      const active = activeList.find(
        (a) => a.user === q || a.address === q || (a['mac-address'] ?? '').toLowerCase() === q.toLowerCase()
      ) ?? null

      // If searched by IP or MAC and found in active, resolve username
      const resolvedName = active?.user || umUser?.username || umUser?.name || hsUser?.name || q
      if (!umUser && resolvedName !== q) {
        const f = isV7 ? [`?name=${resolvedName}`] : [`?username=${resolvedName}`]
        umUser = (await mk.list(`${umBase}/user/print`, f).catch(() => [] as RosRow[]))[0] ?? null
      }

      const umProfiles = isV7
        ? await mk.list('/user-manager/user-profile/print', [`?user=${resolvedName}`]).catch(() => [] as RosRow[])
        : []

      const sessions = (await mk.list(`${umBase}/session/print`, [`?user=${resolvedName}`]).catch(() => [] as RosRow[]))
        .slice(-10)
        .reverse()
        .map((s) => ({
          from: s['from-time'] ?? s.started ?? '',
          till: s['till-time'] ?? s.ended ?? '',
          uptime: s.uptime ?? '',
          nasPort: s['nas-port-id'] ?? '',
          ip: s['user-ip'] ?? '',
          mac: s['calling-station-id'] ?? '',
          cause: s['terminate-cause'] ?? '',
          active: s.active === 'true',
          bytes: formatBytes(Number(s.download ?? 0) + Number(s.upload ?? 0)),
        }))

      return { umUser, hsUser, active, umProfiles, sessions, resolvedName }
    })

    const dbSale = await prisma.cardSale.findUnique({
      where: { routerId_username: { routerId: router.id, username: result.resolvedName } },
    })

    const diagnosis: Array<{ tone: 'ok' | 'warn' | 'bad'; text: string }> = []
    if (!result.umUser && !result.hsUser && !result.active) {
      diagnosis.push({ tone: 'bad', text: 'الكرت غير موجود في الراوتر (لا في اليوزر منجر ولا في الهوتسبوت)' })
    } else {
      if (result.umUser?.disabled === 'true' || result.hsUser?.disabled === 'true') {
        diagnosis.push({ tone: 'bad', text: 'الكرت معطّل حالياً' })
      }
      if (result.active) {
        diagnosis.push({ tone: 'ok', text: `متصل الآن على ${result.active.server} (${result.active.address})` })
      }
      if (result.umUser && !isV7 && !result.umUser['actual-profile']) {
        diagnosis.push({ tone: 'warn', text: 'انتهت صلاحية الباقة على هذا الكرت' })
      }
      if (isV7 && result.umProfiles.some((p) => p.state === 'used' || p.state === 'used-up')) {
        diagnosis.push({ tone: 'warn', text: 'الكرت منتهي أو مستهلك بالكامل' })
      }
      if (diagnosis.length === 0) {
        diagnosis.push({ tone: 'ok', text: 'الكرت سليم وجاهز للاستخدام' })
      }
    }

    const downBytes = Number(result.umUser?.['download-used'] ?? result.hsUser?.['bytes-out'] ?? 0)
    const upBytes = Number(result.umUser?.['upload-used'] ?? result.hsUser?.['bytes-in'] ?? 0)

    return NextResponse.json({
      routerId: router.id,
      routerName: router.name,
      isV7,
      username: result.resolvedName,
      system: result.umUser ? 'User Manager' : result.hsUser ? 'Hotspot' : 'غير موجود',
      profile: result.umUser?.['actual-profile'] ?? result.umProfiles[0]?.profile ?? result.hsUser?.profile ?? '—',
      disabled: result.umUser?.disabled === 'true' || result.hsUser?.disabled === 'true',
      uptimeUsed: result.umUser?.['uptime-used'] ?? result.hsUser?.uptime ?? '0s',
      downloadUsed: formatBytes(downBytes),
      uploadUsed: formatBytes(upBytes),
      lastSeen: result.umUser?.['last-seen'] ?? '—',
      sharedUsers: result.umUser?.['shared-users'] ?? result.hsUser?.['shared-users'] ?? '—',
      activatedAt: dbSale?.activatedAt ?? null,
      dateSource: dbSale?.dateSource ?? null,
      price: dbSale?.price ?? null,
      active: result.active
        ? {
            id: result.active['.id'] ?? '',
            ip: result.active.address ?? '',
            mac: result.active['mac-address'] ?? '',
            server: result.active.server ?? '',
            uptime: result.active.uptime ?? '',
          }
        : null,
      umProfiles: result.umProfiles,
      sessions: result.sessions,
      diagnosis,
      umId: result.umUser?.['.id'] ?? null,
      hsId: result.hsUser?.['.id'] ?? null,
    })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'فشل البحث عن الكرت' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const routerId = Number(body.routerId)
    const action = String(body.action ?? '')
    const username = String(body.username ?? '')
    const umId = body.umId ? String(body.umId) : null
    const hsId = body.hsId ? String(body.hsId) : null
    const activeId = body.activeId ? String(body.activeId) : null

    const router = await prisma.router.findUnique({ where: { id: routerId } })
    if (!router) return NextResponse.json({ error: 'الراوتر غير موجود' }, { status: 404 })
    const password = decryptSecret(router.passwordEnc)
    const isV7 = (router.osVersion || '').startsWith('7')
    const umBase = isV7 ? '/user-manager/user' : '/tool/user-manager/user'

    await withMikrotik({ host: router.host, port: router.port, username: router.username, password }, async (mk) => {
      if (action === 'kick' && activeId) {
        await mk.run('/ip/hotspot/active/remove', { numbers: activeId })
      } else if (action === 'disable') {
        if (umId) await mk.run(`${umBase}/set`, { numbers: umId, disabled: 'yes' })
        if (hsId) await mk.run('/ip/hotspot/user/set', { numbers: hsId, disabled: 'yes' })
        if (activeId) await mk.run('/ip/hotspot/active/remove', { numbers: activeId })
      } else if (action === 'enable') {
        if (umId) await mk.run(`${umBase}/set`, { numbers: umId, disabled: 'no' })
        if (hsId) await mk.run('/ip/hotspot/user/set', { numbers: hsId, disabled: 'no' })
      } else if (action === 'delete') {
        if (activeId) await mk.run('/ip/hotspot/active/remove', { numbers: activeId })
        if (umId) await mk.run(`${umBase}/remove`, { numbers: umId })
        if (hsId) await mk.run('/ip/hotspot/user/remove', { numbers: hsId })
      } else if (action === 'reset' && hsId) {
        await mk.run('/ip/hotspot/user/reset-counters', { numbers: hsId })
      } else {
        throw new Error(`تعذر تنفيذ ${action} على ${username}`)
      }
    })

    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'تعذر تنفيذ الإجراء' }, { status: 500 })
  }
}
