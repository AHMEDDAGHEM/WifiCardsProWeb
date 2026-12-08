const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
}

/** Parses RouterOS v6 ("dec/05/2026 13:04:30") and v7 ("2026-12-07 23:02:42") dates. */
export function parseRouterDate(raw?: string): Date | null {
  if (!raw || raw === 'never') return null
  const s = raw.trim()
  // v7 ISO-like: 2026-12-07 23:02:42
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const d = new Date(s.replace(' ', 'T'))
    return Number.isNaN(d.getTime()) ? null : d
  }
  // v6: dec/05/2026 13:04:30 or dec/05/2026
  const m = /^([a-zA-Z]{3})\/(\d{1,2})\/(\d{4})(?:\s+(\d{2}):(\d{2}):(\d{2}))?/.exec(s)
  if (m) {
    const mon = MONTHS[m[1].toLowerCase()]
    if (mon === undefined) return null
    return new Date(Number(m[3]), mon, Number(m[2]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0))
  }
  const fallback = new Date(s)
  return Number.isNaN(fallback.getTime()) ? null : fallback
}

/** Parses RouterOS duration like "1w2d3h4m5s" into seconds. */
export function parseDurationSec(raw?: string): number {
  if (!raw) return 0
  let total = 0
  const re = /(\d+)(w|d|h|m|s)/g
  let match: RegExpExecArray | null
  while ((match = re.exec(raw)) !== null) {
    const v = Number(match[1])
    switch (match[2]) {
      case 'w': total += v * 604800; break
      case 'd': total += v * 86400; break
      case 'h': total += v * 3600; break
      case 'm': total += v * 60; break
      case 's': total += v; break
    }
  }
  return total
}

/** Parses RouterOS ping time like "290us", "12ms34us", "68ms" into milliseconds. */
export function parsePingMs(raw?: string): number | null {
  if (!raw || raw === 'timeout') return null
  const msMatch = /(\d+(?:\.\d+)?)ms/.exec(raw)
  const usMatch = /(\d+(?:\.\d+)?)us/.exec(raw)
  if (msMatch || usMatch) {
    return Number(msMatch?.[1] ?? 0) + Number(usMatch?.[1] ?? 0) / 1000
  }
  const num = Number(raw)
  return Number.isFinite(num) ? num : null
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  let v = bytes
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(i >= 2 ? 2 : 0)} ${units[i]}`
}
