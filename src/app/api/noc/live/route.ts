import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { decryptSecret } from '@/lib/crypto'
import { withMikrotik } from '@/lib/mikrotik/client'
import { diagnoseNoc, inspectRouterNoc, type NocReading } from '@/lib/mikrotik/noc'

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const routerIdParam = Number(searchParams.get('routerId'))
  const save = searchParams.get('save') !== '0'

  const routers = await prisma.router.findMany({ where: { isActive: true }, orderBy: [{ role: 'asc' }, { id: 'asc' }] })
  if (routers.length === 0) {
    return NextResponse.json({ empty: true, main: null, balancer: null, diagnosis: [], history: [] })
  }

  const mainMeta =
    (routerIdParam ? routers.find((r) => r.id === routerIdParam) : null) ??
    routers.find((r) => r.role === 'hotspot') ??
    routers[0]

  const balancerMeta = mainMeta.pairedBalancerId
    ? routers.find((r) => r.id === mainMeta.pairedBalancerId) ?? null
    : routers.find((r) => r.role === 'balancer') ?? null

  let main: NocReading | null = null
  let balancer: NocReading | null = null
  let mainErr: string | null = null
  let balancerErr: string | null = null

  const readOne = async (r: typeof mainMeta): Promise<NocReading> =>
    withMikrotik({ host: r.host, port: r.port, username: r.username, password: decryptSecret(r.passwordEnc) }, (mk) =>
      inspectRouterNoc(mk, r)
    )

  const [mRes, bRes] = await Promise.allSettled([
    readOne(mainMeta),
    balancerMeta ? readOne(balancerMeta) : Promise.resolve(null),
  ])

  if (mRes.status === 'fulfilled') main = mRes.value
  else mainErr = mRes.reason instanceof Error ? mRes.reason.message : 'تعذر الاتصال بالراوتر الرئيسي'

  if (bRes.status === 'fulfilled') balancer = bRes.value
  else balancerErr = bRes.reason instanceof Error ? bRes.reason.message : 'تعذر الاتصال بالدامج'

  const diagnosis = main ? diagnoseNoc(main, balancer) : []

  if (save && main) {
    await prisma.nocSnapshot.create({
      data: {
        routerId: main.routerId,
        cpuLoad: main.cpuLoad,
        freeMemMb: main.freeMemMb,
        totalMemMb: main.totalMemMb,
        activeUsers: main.activeUsers,
        downloadMbps: main.downloadMbps,
        uploadMbps: main.uploadMbps,
        pingGwMs: main.pingGwMs,
        pingExtMs: main.pingExtMs,
        pingLossPct: main.pingLossPct,
        wanJson: JSON.stringify(balancer?.wans ?? main.wans),
        queueJson: JSON.stringify(main.queues),
      },
    })

    for (const d of diagnosis.filter((x) => x.severity === 'bad')) {
      await prisma.alertLog.create({
        data: { routerId: main.routerId, severity: 'critical', category: 'noc', message: `${d.title}: ${d.detail}` },
      })
    }
  }

  const since = new Date(Date.now() - 24 * 3600 * 1000)
  const history = await prisma.nocSnapshot.findMany({
    where: { routerId: mainMeta.id, createdAt: { gte: since } },
    orderBy: { createdAt: 'asc' },
    take: 120,
  })

  const alerts = await prisma.alertLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 12,
  })

  return NextResponse.json({
    empty: false,
    mainMeta: { id: mainMeta.id, name: mainMeta.name, host: mainMeta.host },
    balancerMeta: balancerMeta ? { id: balancerMeta.id, name: balancerMeta.name, host: balancerMeta.host } : null,
    main,
    balancer,
    mainErr,
    balancerErr,
    diagnosis,
    history,
    alerts,
  })
}
