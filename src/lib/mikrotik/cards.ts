import crypto from 'node:crypto'
import type { MikrotikClient } from './client'

export type CardPatternMode = 'digits' | 'lower' | 'upper' | 'mixed'

export function randomToken(length: number, mode: CardPatternMode): string {
  const chars =
    mode === 'digits'
      ? '0123456789'
      : mode === 'lower'
        ? 'abcdefghjkmnpqrstuvwxyz23456789'
        : mode === 'upper'
          ? 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
          : 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  let out = ''
  const bytes = crypto.randomBytes(length)
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length]
  }
  return out
}

export function generateBatchCards(opts: {
  count: number
  prefix: string
  userLen: number
  userMode: CardPatternMode
  passLen: number
  passMode: CardPatternMode
  emptyPass: boolean
  sameAsUser: boolean
  freeEveryN: number
}): Array<{ username: string; password: string; isFree: boolean }> {
  const used = new Set<string>()
  const list: Array<{ username: string; password: string; isFree: boolean }> = []
  let guard = 0
  while (list.length < opts.count && guard < opts.count * 20) {
    guard++
    const username = `${opts.prefix}${randomToken(Math.max(3, opts.userLen), opts.userMode)}`
    if (used.has(username)) continue
    used.add(username)
    const password = opts.emptyPass
      ? ''
      : opts.sameAsUser
        ? username
        : randomToken(Math.max(3, opts.passLen), opts.passMode)
    const idx = list.length + 1
    const isFree = opts.freeEveryN > 0 && idx % opts.freeEveryN === 0
    list.push({ username, password, isFree })
  }
  return list
}

export function buildRscScript(opts: {
  isV7: boolean
  kind: 'um' | 'hs'
  packageName: string
  sharedUsers: number
  cards: Array<{ username: string; password: string }>
}): string {
  const lines: string[] = [
    `# WifiCardsPro NOC Export (${opts.cards.length} cards)`,
    `# System: ${opts.kind === 'hs' ? 'Hotspot' : opts.isV7 ? 'User Manager v7' : 'User Manager v6'}`,
  ]
  if (opts.kind === 'hs') {
    for (const c of opts.cards) {
      lines.push(
        `/ip hotspot user add name="${c.username}" password="${c.password}" profile="${opts.packageName}"`
      )
    }
  } else if (opts.isV7) {
    for (const c of opts.cards) {
      lines.push(
        `/user-manager/user/add name="${c.username}" password="${c.password}" shared-users=${opts.sharedUsers}`
      )
      lines.push(
        `/user-manager/user-profile/add user="${c.username}" profile="${opts.packageName}"`
      )
    }
  } else {
    for (const c of opts.cards) {
      lines.push(
        `/tool user-manager user add customer=admin username="${c.username}" password="${c.password}" shared-users=${opts.sharedUsers}`
      )
      lines.push(
        `/tool user-manager user create-and-activate-profile "${c.username}" customer=admin profile="${opts.packageName}"`
      )
    }
  }
  return lines.join('\n')
}

export async function uploadCardsToRouter(
  mk: MikrotikClient,
  opts: { isV7: boolean; kind: 'um' | 'hs'; packageName: string; sharedUsers: number; cards: Array<{ username: string; password: string }> }
): Promise<{ uploaded: number; skipped: number }> {
  let uploaded = 0
  let skipped = 0
  for (const c of opts.cards) {
    try {
      if (opts.kind === 'hs') {
        await mk.run('/ip/hotspot/user/add', {
          name: c.username,
          password: c.password,
          profile: opts.packageName,
        })
      } else if (opts.isV7) {
        await mk.run('/user-manager/user/add', {
          name: c.username,
          password: c.password,
          'shared-users': String(opts.sharedUsers),
        })
        await mk.run('/user-manager/user-profile/add', {
          user: c.username,
          profile: opts.packageName,
        })
      } else {
        await mk.run('/tool/user-manager/user/add', {
          customer: 'admin',
          username: c.username,
          password: c.password,
          'shared-users': String(opts.sharedUsers),
        })
        await mk.run('/tool/user-manager/user/create-and-activate-profile', {
          numbers: c.username,
          customer: 'admin',
          profile: opts.packageName,
        })
      }
      uploaded++
    } catch {
      skipped++
    }
  }
  return { uploaded, skipped }
}
