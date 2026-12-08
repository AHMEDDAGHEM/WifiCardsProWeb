import { MikrotikClient, type RosRow } from './client'
import { parseDurationSec, parsePingMs, parseRouterDate } from './format'
import { readV6SqlDbActivations } from './sqldb'

export interface WanMetric {
  name: string
  type: string
  running: boolean
  rxMbps: number
  txMbps: number
  rxGb: number
  txGb: number
  linkDowns: number
  sharePct: number
}

export interface QueueMetric {
  name: string
  parent: string
  rateMbps: number
  maxLimitMbps: number
  pcqQueues: number
  dropped: number
  queuedPackets: number
}

export interface NocReading {
  routerId: number
  routerName: string
  role: string
  host: string
  osVersion: string
  boardName: string
  uptime: string
  cpuLoad: number
  freeMemMb: number
  totalMemMb: number
  activeUsers: number
  dhcpTotal: number
  dhcpInvalid: number
  containerRunning: boolean | null
  containerName: string | null
  guessersCount: number
  gateway: string
  pingGwMs: number
  pingExtMs: number
  pingLossPct: number
  downloadMbps: number
  uploadMbps: number
  wans: WanMetric[]
  queues: QueueMetric[]
}

export interface DiagnosisItem {
  severity: 'ok' | 'warn' | 'bad'
  title: string
  detail: string
}

async function pingStats(mk: MikrotikClient, address: string, count = 4): Promise<{ avgMs: number; lossPct: number }> {
  try {
    const rows = await mk.run('/ping', { address, count: String(count) })
    const times: number[] = []
    let lost = 0
    for (const r of rows) {
      const ms = parsePingMs(r.time)
      if (ms !== null && r.status !== 'timeout') times.push(ms)
      else lost++
    }
    const avgMs = times.length ? times.reduce((a, b) => a + b, 0) / times.length : 0
    const lossPct = rows.length ? (lost * 100) / rows.length : 100
    return { avgMs: Number(avgMs.toFixed(1)), lossPct: Number(lossPct.toFixed(0)) }
  } catch {
    return { avgMs: 0, lossPct: 100 }
  }
}

export async function inspectRouterNoc(
  mk: MikrotikClient,
  meta: { id: number; name: string; role: string; host: string; wanInterfaces?: string }
): Promise<NocReading> {
  const [rsrcRows, ifaces, routes, qtRows, dhcpRows] = await Promise.all([
    mk.list('/system/resource/print'),
    mk.list('/interface/print'),
    mk.list('/ip/route/print'),
    mk.list('/queue/tree/print').catch(() => [] as RosRow[]),
    mk.list('/ip/dhcp-server/print').catch(() => [] as RosRow[]),
  ])

  const rsrc = rsrcRows[0] ?? {}
  const osVersion = rsrc.version ?? ''
  const isV7 = osVersion.startsWith('7')

  const activeRows = await mk.list('/ip/hotspot/active/print').catch(() => [] as RosRow[])
  const containers = isV7 ? await mk.list('/container/print').catch(() => [] as RosRow[]) : []
  const addrList = await mk.list('/ip/firewall/address-list/print', ['?list=card-guessers']).catch(() => [] as RosRow[])

  const manualWans = (meta.wanInterfaces ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  const targetIfaces = ifaces.filter((i) => {
    const n = i.name ?? ''
    if (manualWans.length > 0 && manualWans.includes(n)) return true
    return (i.type === 'ether' || i.type === 'bridge' || i.type === 'pppoe-out') && (i.running === 'true' || n.startsWith('WAN'))
  })

  const wans: WanMetric[] = []
  for (const i of targetIfaces) {
    const name = i.name ?? ''
    let rxMbps = 0
    let txMbps = 0
    try {
      const mt = await mk.run('/interface/monitor-traffic', { interface: name, once: '' })
      if (mt[0]) {
        rxMbps = Number((Number(mt[0]['rx-bits-per-second'] ?? 0) / 1e6).toFixed(2))
        txMbps = Number((Number(mt[0]['tx-bits-per-second'] ?? 0) / 1e6).toFixed(2))
      }
    } catch {}
    wans.push({
      name,
      type: i.type ?? 'ether',
      running: i.running === 'true',
      rxMbps,
      txMbps,
      rxGb: Number((Number(i['rx-byte'] ?? 0) / 1024 ** 3).toFixed(2)),
      txGb: Number((Number(i['tx-byte'] ?? 0) / 1024 ** 3).toFixed(2)),
      linkDowns: Number(i['link-downs'] ?? 0),
      sharePct: 0,
    })
  }

  // Compute share % across WAN interfaces (exclude LAN/bridge)
  const wanOnly = wans.filter((w) =>
    manualWans.length > 0 ? manualWans.includes(w.name) : w.name.toLowerCase().includes('wan') || w.name === 'ether1'
  )
  const wanRxSum = wanOnly.reduce((a, b) => a + b.rxMbps, 0)
  for (const w of wans) {
    if (wanOnly.includes(w) && wanRxSum > 0) {
      w.sharePct = Number(((w.rxMbps * 100) / wanRxSum).toFixed(1))
    }
  }

  const activeRoute = routes.find((r) => r['dst-address'] === '0.0.0.0/0' && r.active === 'true')
  const gateway = activeRoute?.gateway ?? ''
  const [gwPing, extPing] = await Promise.all([
    gateway ? pingStats(mk, gateway, 3) : Promise.resolve({ avgMs: 0, lossPct: 0 }),
    pingStats(mk, '1.1.1.1', 4),
  ])

  const queues: QueueMetric[] = qtRows
    .filter((q) => q.disabled !== 'true')
    .map((q) => ({
      name: q.name ?? '',
      parent: q.parent ?? '',
      rateMbps: Number((Number(q.rate ?? 0) / 1e6).toFixed(2)),
      maxLimitMbps: Number((Number(q['max-limit'] ?? 0) / 1e6).toFixed(0)),
      pcqQueues: Number(q['pcq-queues'] ?? 0),
      dropped: Number(q.dropped ?? 0),
      queuedPackets: Number(q['queued-packets'] ?? 0),
    }))

  const dlQueue = queues.find((q) => q.name.includes('Download-Cap') || q.name.includes('Fair-Share-All-Down'))
  const ulQueue = queues.find((q) => q.name.includes('Upload-Cap') || q.name.includes('Fair-Share-All-Up'))
  const outBridge = wans.find((w) => w.name === 'OUT')
  const downloadMbps = dlQueue?.rateMbps || outBridge?.txMbps || wanRxSum
  const uploadMbps = ulQueue?.rateMbps || outBridge?.rxMbps || wanOnly.reduce((a, b) => a + b.txMbps, 0)

  const c0 = containers[0]
  return {
    routerId: meta.id,
    routerName: meta.name,
    role: meta.role,
    host: meta.host,
    osVersion,
    boardName: rsrc['board-name'] ?? '',
    uptime: rsrc.uptime ?? '',
    cpuLoad: Number(rsrc['cpu-load'] ?? 0),
    freeMemMb: Math.round(Number(rsrc['free-memory'] ?? 0) / (1024 * 1024)),
    totalMemMb: Math.round(Number(rsrc['total-memory'] ?? 0) / (1024 * 1024)),
    activeUsers: activeRows.length,
    dhcpTotal: dhcpRows.length,
    dhcpInvalid: dhcpRows.filter((d) => d.invalid === 'true').length,
    containerRunning: c0 ? c0.running === 'true' : null,
    containerName: c0 ? (c0.comment || c0.name || 'Container') : null,
    guessersCount: addrList.length,
    gateway,
    pingGwMs: gwPing.avgMs,
    pingExtMs: extPing.avgMs,
    pingLossPct: extPing.lossPct,
    downloadMbps: Number(downloadMbps.toFixed(2)),
    uploadMbps: Number(uploadMbps.toFixed(2)),
    wans,
    queues,
  }
}

export function diagnoseNoc(main: NocReading, balancer?: NocReading | null): DiagnosisItem[] {
  const items: DiagnosisItem[] = []

  if (main.cpuLoad >= 80) {
    items.push({ severity: 'bad', title: `ضغط معالج مرتفع في ${main.routerName}`, detail: `المعالج وصل إلى ${main.cpuLoad}%` })
  }
  if (balancer && balancer.cpuLoad >= 70) {
    items.push({
      severity: 'bad',
      title: `اختناق معالج الدامج (${balancer.routerName})`,
      detail: `معالج الدامج ${balancer.cpuLoad}% — قد يسبب بطئاً في توزيع الخطوط`,
    })
  }
  if (main.pingLossPct > 2 || main.pingExtMs >= 160) {
    items.push({
      severity: main.pingLossPct > 5 ? 'bad' : 'warn',
      title: 'ارتفاع بنج الإنترنت الخارجي (1.1.1.1)',
      detail: `البنج ${main.pingExtMs}ms وفقد الحزم ${main.pingLossPct}% — تأكد من خطوط ستارلينك في الذروة`,
    })
  }
  if (main.dhcpInvalid > 0) {
    items.push({
      severity: 'bad',
      title: 'سيرفرات DHCP معطلة (Invalid)',
      detail: `يوجد ${main.dhcpInvalid} سيرفر DHCP في حالة Invalid من أصل ${main.dhcpTotal}`,
    })
  }
  if (main.containerRunning === false) {
    items.push({
      severity: 'warn',
      title: `حاوية ${main.containerName} متوقفة`,
      detail: 'خدمة عرض الرصيد الفوري متوقفة حالياً وتحتاج تشغيل',
    })
  }
  if (balancer) {
    const wanLines = balancer.wans.filter((w) => w.name.toLowerCase().includes('wan'))
    const downLines = wanLines.filter((w) => !w.running)
    if (downLines.length > 0) {
      items.push({
        severity: 'bad',
        title: `انقطاع خط في الدامج (${downLines.map((w) => w.name).join('، ')})`,
        detail: 'الخط مفصول أو لا يستجيب حالياً',
      })
    }
    const totalGb = wanLines.reduce((a, b) => a + b.rxGb, 0)
    const lowLines = wanLines.filter((w) => {
      if (!w.running || wanLines.length < 2) return false
      if (totalGb >= 10) {
        const gbPct = (w.rxGb * 100) / totalGb
        return gbPct < 18
      }
      return w.sharePct > 0 && w.sharePct < 8
    })
    if (lowLines.length > 0) {
      items.push({
        severity: 'warn',
        title: `تفاوت حقيقي في الدامج (${lowLines.map((w) => `${w.name}: ${w.rxGb}GB`).join('، ')})`,
        detail: 'أحد خطوط ستارلينك يستهلك أقل بكثير من البقية على المستوى التراكمي',
      })
    }
  }
  const fairDown = main.queues.find((q) => q.name.includes('Fair-Share-All-Down'))
  if (fairDown && fairDown.maxLimitMbps >= 250 && main.downloadMbps > 20 && main.downloadMbps < fairDown.maxLimitMbps * 0.35 && main.pingExtMs > 150) {
    items.push({
      severity: 'warn',
      title: 'سقف التحميل أعلى من سرعة الذروة الحالية',
      detail: `سقف ${fairDown.name} = ${fairDown.maxLimitMbps}M بينما السحب الفعلي ${main.downloadMbps}M مع بنج ${main.pingExtMs}ms`,
    })
  }
  if (items.length === 0) {
    items.push({
      severity: 'ok',
      title: 'الشبكة مستقرة بالكامل',
      detail: `البنج ${main.pingExtMs}ms، المعالج ${main.cpuLoad}%، و${main.activeUsers} متصل نشط بدون أخطاء`,
    })
  }
  return items
}

export interface VlanStat {
  name: string
  vlanId: number
  parent: string
  running: boolean
  activeUsers: number
  rxGb: number
  txGb: number
  conflicts: number
  status: 'نشط' | 'خامل' | 'معطل'
}

export async function inspectVlansLive(mk: MikrotikClient): Promise<{ vlans: VlanStat[]; conflictsCount: number }> {
  const [vlanRows, activeRows, leases] = await Promise.all([
    mk.list('/interface/vlan/print').catch(() => [] as RosRow[]),
    mk.list('/ip/hotspot/active/print').catch(() => [] as RosRow[]),
    mk.list('/ip/dhcp-server/lease/print').catch(() => [] as RosRow[]),
  ])

  // Map IP prefix (10.0.X. -> AP10X or 172.16.X. -> AP3XX) or match server name via leases
  const serverActive = new Map<string, number>()
  const ipToServer = new Map<string, string>()
  const serverConflicts = new Map<string, number>()

  for (const l of leases) {
    const srv = l.server ?? ''
    if (l.address && srv) ipToServer.set(l.address, srv)
    if (l.status === 'conflict' && srv) {
      serverConflicts.set(srv, (serverConflicts.get(srv) ?? 0) + 1)
    }
  }
  for (const a of activeRows) {
    const srv = a.server || ipToServer.get(a.address ?? '') || ''
    if (srv) serverActive.set(srv, (serverActive.get(srv) ?? 0) + 1)
  }

  const vlans: VlanStat[] = vlanRows.map((v) => {
    const name = v.name ?? ''
    const running = v.running === 'true' && v.disabled !== 'true'
    const act = (serverActive.get(`hs-${name}`) ?? 0) + (serverActive.get(name) ?? 0)
    const conf = (serverConflicts.get(`dhcp-${name}`) ?? 0) + (serverConflicts.get(name) ?? 0)
    return {
      name,
      vlanId: Number(v['vlan-id'] ?? 0),
      parent: v.interface ?? '',
      running,
      activeUsers: act,
      rxGb: Number((Number(v['rx-byte'] ?? 0) / 1024 ** 3).toFixed(2)),
      txGb: Number((Number(v['tx-byte'] ?? 0) / 1024 ** 3).toFixed(2)),
      conflicts: conf,
      status: !running ? 'معطل' : act > 0 ? 'نشط' : 'خامل',
    }
  })

  vlans.sort((a, b) => b.activeUsers - a.activeUsers || b.txGb - a.txGb)
  const conflictsCount = leases.filter((l) => l.status === 'conflict').length
  return { vlans, conflictsCount }
}

export interface ConsumerStat {
  id: string
  user: string
  address: string
  mac: string
  server: string
  uptime: string
  downMbps: number
  upMbps: number
  totalGb: number
}

export async function inspectTopConsumers(mk: MikrotikClient): Promise<ConsumerStat[]> {
  const s1 = await mk.list('/ip/hotspot/active/print')
  if (s1.length === 0) return []
  const map1 = new Map<string, { inB: number; outB: number; t: number }>()
  const t1 = Date.now()
  for (const r of s1) {
    map1.set(r['.id'] ?? r.user ?? '', {
      inB: Number(r['bytes-in'] ?? 0),
      outB: Number(r['bytes-out'] ?? 0),
      t: t1,
    })
  }
  await new Promise((r) => setTimeout(r, 1200))
  const s2 = await mk.list('/ip/hotspot/active/print')
  const t2 = Date.now()

  const out: ConsumerStat[] = s2.map((r) => {
    const id = r['.id'] ?? r.user ?? ''
    const in2 = Number(r['bytes-in'] ?? 0)
    const out2 = Number(r['bytes-out'] ?? 0)
    const prev = map1.get(id)
    let upMbps = 0
    let downMbps = 0
    if (prev) {
      const dtSec = Math.max(0.5, (t2 - prev.t) / 1000)
      upMbps = Math.max(0, ((in2 - prev.inB) * 8) / (dtSec * 1e6))
      downMbps = Math.max(0, ((out2 - prev.outB) * 8) / (dtSec * 1e6))
    }
    return {
      id: r['.id'] ?? '',
      user: r.user ?? '',
      address: r.address ?? '',
      mac: r['mac-address'] ?? '',
      server: r.server ?? '',
      uptime: r.uptime ?? '',
      downMbps: Number(downMbps.toFixed(2)),
      upMbps: Number(upMbps.toFixed(2)),
      totalGb: Number(((in2 + out2) / 1024 ** 3).toFixed(2)),
    }
  })

  out.sort((a, b) => b.downMbps - a.downMbps || b.totalGb - a.totalGb)
  return out
}

export interface SyncedSale {
  username: string
  packageName: string
  price: number
  activatedAt: Date
  dateSource: string
  nasPort: string
  uptimeSec: number
  bytesTotal: number
}

export async function fetchRouterSalesAndPackages(
  mk: MikrotikClient,
  creds: { host: string; username: string; password: string }
): Promise<{
  osVersion: string
  boardName: string
  packages: Array<{ name: string; price: number; validity: string; kind: string }>
  sales: SyncedSale[]
  note: string
}> {
  const rsrc = (await mk.list('/system/resource/print'))[0] ?? {}
  const osVersion = rsrc.version ?? ''
  const boardName = rsrc['board-name'] ?? ''
  const isV7 = osVersion.startsWith('7')

  const packages: Array<{ name: string; price: number; validity: string; kind: string }> = []
  const priceMap = new Map<string, number>()
  const validityMap = new Map<string, number>()
  const salesMap = new Map<string, SyncedSale>()
  let note = ''

  if (isV7) {
    const profs = await mk.list('/user-manager/profile/print').catch(() => [] as RosRow[])
    for (const p of profs) {
      const name = p.name ?? ''
      const price = Number(p.price ?? 0)
      const val = p.validity ?? ''
      packages.push({ name, price, validity: val, kind: 'um' })
      priceMap.set(name, price)
      validityMap.set(name, parseDurationSec(val))
    }
    const [ups, sessions] = await Promise.all([
      mk.list('/user-manager/user-profile/print').catch(() => [] as RosRow[]),
      mk.list('/user-manager/session/print').catch(() => [] as RosRow[]),
    ])
    const nasByUser = new Map<string, string>()
    const statsByUser = new Map<string, { up: number; bytes: number }>()
    for (const s of sessions) {
      const u = s.user ?? ''
      if (!u) continue
      if (!nasByUser.has(u) && s['nas-port-id']) nasByUser.set(u, s['nas-port-id'])
      const cur = statsByUser.get(u) ?? { up: 0, bytes: 0 }
      cur.up += parseDurationSec(s.uptime)
      cur.bytes += Number(s.download ?? 0) + Number(s.upload ?? 0)
      statsByUser.set(u, cur)
    }

    for (const up of ups) {
      const u = up.user ?? ''
      const prof = up.profile ?? ''
      if (!u || up.state === 'waiting') continue
      const end = parseRouterDate(up['end-time'])
      const valSec = validityMap.get(prof) ?? 0
      const start = parseRouterDate(up['start-time']) ?? (end && valSec > 0 ? new Date(end.getTime() - valSec * 1000) : null)
      if (!start) continue
      const st = statsByUser.get(u)
      salesMap.set(u, {
        username: u,
        packageName: prof,
        price: priceMap.get(prof) ?? 0,
        activatedAt: start,
        dateSource: up['start-time'] ? 'profile-start' : 'end-validity',
        nasPort: nasByUser.get(u) ?? '',
        uptimeSec: st?.up ?? 0,
        bytesTotal: st?.bytes ?? 0,
      })
    }
    note = `RouterOS v7: تمت مزامنة ${salesMap.size} كرت من user-profile`
  } else {
    const profs = await mk.list('/tool/user-manager/profile/print').catch(() => [] as RosRow[])
    for (const p of profs) {
      const name = p.name ?? ''
      const price = Number(p.price ?? 0)
      packages.push({ name, price, validity: p.validity ?? '', kind: 'um' })
      priceMap.set(name, price)
    }
    const sqlRes = await readV6SqlDbActivations(mk, creds).catch((e) => ({
      rows: [] as Array<{ username: string; activatedAt: Date; price: number; profileName: string }>,
      note: e instanceof Error ? e.message : 'خطأ FTP',
    }))
    note = sqlRes.note

    const sessions = await mk.list('/tool/user-manager/session/print').catch(() => [] as RosRow[])
    const nasByUser = new Map<string, string>()
    for (const s of sessions) {
      const u = s.user ?? ''
      if (u && !nasByUser.has(u) && s['nas-port-id']) nasByUser.set(u, s['nas-port-id'])
    }

    for (const r of sqlRes.rows) {
      salesMap.set(r.username, {
        username: r.username,
        packageName: r.profileName,
        price: r.price || (priceMap.get(r.profileName) ?? 0),
        activatedAt: r.activatedAt,
        dateSource: 'sqldb-ftp',
        nasPort: nasByUser.get(r.username) ?? '',
        uptimeSec: 0,
        bytesTotal: 0,
      })
    }
  }

  return {
    osVersion,
    boardName,
    packages,
    sales: Array.from(salesMap.values()),
    note,
  }
}
