import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client as FtpClient } from 'basic-ftp'
import initSqlJs from 'sql.js'
import type { MikrotikClient } from './client'

export interface SqlDbActivation {
  username: string
  activatedAt: Date
  price: number
  profileName: string
}

/**
 * Downloads RouterOS v6 User Manager `user-manager/sqldb` via temporary FTP
 * (auto-enables FTP via API if disabled, downloads, and immediately disables FTP in finally)
 * and extracts exact card activation timestamps from `userprofile.activated`.
 */
export async function readV6SqlDbActivations(
  mk: MikrotikClient,
  creds: { host: string; username: string; password: string }
): Promise<{ rows: SqlDbActivation[]; note: string }> {
  const services = await mk.list('/ip/service/print')
  const ftpSvc = services.find((s) => (s.name || '').toLowerCase() === 'ftp')
  const wasDisabled = ftpSvc ? ftpSvc.disabled === 'true' : true
  const ftpPort = ftpSvc && Number(ftpSvc.port) > 0 ? Number(ftpSvc.port) : 21

  const tmpFile = path.join(os.tmpdir(), `wcp-sqldb-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`)
  try {
    if (wasDisabled) {
      await mk.run('/ip/service/set', { numbers: 'ftp', disabled: 'no' })
    }

    const ftp = new FtpClient(15000)
    try {
      await ftp.access({
        host: creds.host,
        port: ftpPort,
        user: creds.username,
        password: creds.password,
        secure: false,
      })
      let downloaded = false
      for (const remotePath of ['user-manager/sqldb', 'flash/user-manager/sqldb']) {
        try {
          await ftp.downloadTo(tmpFile, remotePath)
          downloaded = true
          break
        } catch {
          // try next path
        }
      }
      if (!downloaded) return { rows: [], note: 'لم يُعثر على ملف user-manager/sqldb عبر FTP' }
    } finally {
      ftp.close()
    }

    const buf = await fs.readFile(tmpFile)
    const SQL = await initSqlJs({
      locateFile: (file: string) => path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', file),
    })
    const db = new SQL.Database(buf)
    try {
      const res = db.exec(`
        SELECT u.userName, p.name, p.price / 100.0 AS priceVal, MIN(up.activated) AS actTs
        FROM userprofile up
        JOIN user u ON u.id = up.userId
        JOIN profile p ON p.id = up.profileId
        WHERE up.activated > 946684800
        GROUP BY u.userName
      `)
      const rows: SqlDbActivation[] = []
      if (res.length > 0) {
        for (const r of res[0].values) {
          const username = String(r[0] ?? '')
          const profileName = String(r[1] ?? '')
          const price = Number(r[2] ?? 0)
          const ts = Number(r[3] ?? 0)
          if (username && ts > 0) {
            rows.push({
              username,
              profileName,
              price,
              activatedAt: new Date(ts * 1000),
            })
          }
        }
      }
      return { rows, note: `تمت قراءة ${rows.length} تفعيل دقيق عبر FTP المؤقت` }
    } finally {
      db.close()
    }
  } finally {
    if (wasDisabled) {
      try {
        await mk.run('/ip/service/set', { numbers: 'ftp', disabled: 'yes' })
      } catch {
        // ignore restore errors
      }
    }
    try {
      await fs.unlink(tmpFile)
    } catch {}
  }
}
