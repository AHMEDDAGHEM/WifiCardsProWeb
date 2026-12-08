import net from 'node:net'
import crypto from 'node:crypto'

export type RosRow = Record<string, string>

function encodeLength(len: number): Buffer {
  if (len < 0x80) return Buffer.from([len])
  if (len < 0x4000) {
    const v = len | 0x8000
    return Buffer.from([(v >> 8) & 0xff, v & 0xff])
  }
  if (len < 0x200000) {
    const v = len | 0xc00000
    return Buffer.from([(v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff])
  }
  if (len < 0x10000000) {
    const v = len | 0xe0000000
    return Buffer.from([(v >>> 24) & 0xff, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff])
  }
  return Buffer.from([0xf0, (len >>> 24) & 0xff, (len >> 16) & 0xff, (len >> 8) & 0xff, len & 0xff])
}

function encodeSentence(words: string[]): Buffer {
  const parts: Buffer[] = []
  for (const w of words) {
    const b = Buffer.from(w, 'utf8')
    parts.push(encodeLength(b.length), b)
  }
  parts.push(Buffer.from([0]))
  return Buffer.concat(parts)
}

export class MikrotikClient {
  private socket: net.Socket | null = null
  private buf: Buffer = Buffer.alloc(0)
  private sentences: string[][] = []
  private currentWords: string[] = []
  private waiters: Array<{ resolve: () => void; reject: (err: Error) => void }> = []
  private closedErr: Error | null = null
  private talkChain: Promise<unknown> = Promise.resolve()

  constructor(
    public readonly host: string,
    public readonly port = 8728,
    public readonly timeoutMs = 10000
  ) {}

  async connect(username: string, password: string): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const sock = net.createConnection({ host: this.host, port: this.port })
      this.socket = sock
      const timer = setTimeout(() => {
        sock.destroy()
        reject(new Error(`انتهت مهلة الاتصال بالراوتر ${this.host}:${this.port}`))
      }, this.timeoutMs)

      sock.once('connect', () => {
        clearTimeout(timer)
        resolve()
      })
      sock.once('error', (err) => {
        clearTimeout(timer)
        reject(new Error(`تعذر الاتصال بـ ${this.host}:${this.port} — ${err.message}`))
      })
      sock.on('data', (chunk) => this.onData(chunk))
      sock.on('close', () => {
        this.closedErr = new Error('انقطع الاتصال بالراوتر')
        while (this.waiters.length) this.waiters.shift()!.reject(this.closedErr)
      })
    })

    const res = await this.rawTalk(['/login', `=name=${username}`, `=password=${password}`])
    const done = res.find((s) => s[0] === '!done')
    const trap = res.find((s) => s[0] === '!trap')
    if (trap) {
      const msg = trap.find((w) => w.startsWith('=message='))?.slice(9) ?? 'فشل تسجيل الدخول'
      throw new Error(msg)
    }
    const ret = done?.find((w) => w.startsWith('=ret='))?.slice(5)
    if (ret) {
      const chal = Buffer.from(ret, 'hex')
      const md5 = crypto.createHash('md5').update(Buffer.concat([Buffer.from([0]), Buffer.from(password, 'utf8'), chal])).digest('hex')
      const res2 = await this.rawTalk(['/login', `=name=${username}`, `=response=00${md5}`])
      const trap2 = res2.find((s) => s[0] === '!trap')
      if (trap2) {
        const msg = trap2.find((w) => w.startsWith('=message='))?.slice(9) ?? 'فشل تسجيل الدخول'
        throw new Error(msg)
      }
    }
  }

  private onData(chunk: Buffer) {
    this.buf = Buffer.concat([this.buf, chunk])
    while (this.buf.length > 0) {
      const lenInfo = this.tryReadLen()
      if (!lenInfo) break
      const { len, offset } = lenInfo
      if (len === 0) {
        this.buf = this.buf.subarray(offset)
        this.sentences.push(this.currentWords)
        this.currentWords = []
        while (this.waiters.length && this.sentences.length > 0) {
          this.waiters.shift()!.resolve()
        }
        continue
      }
      if (this.buf.length < offset + len) break
      const word = this.buf.subarray(offset, offset + len).toString('utf8')
      this.buf = this.buf.subarray(offset + len)
      this.currentWords.push(word)
    }
  }

  private tryReadLen(): { len: number; offset: number } | null {
    const b0 = this.buf[0]
    if ((b0 & 0x80) === 0) return { len: b0, offset: 1 }
    if ((b0 & 0xc0) === 0x80) {
      if (this.buf.length < 2) return null
      return { len: ((b0 & 0x3f) << 8) + this.buf[1], offset: 2 }
    }
    if ((b0 & 0xe0) === 0xc0) {
      if (this.buf.length < 3) return null
      return { len: ((b0 & 0x1f) << 16) + (this.buf[1] << 8) + this.buf[2], offset: 3 }
    }
    if ((b0 & 0xf0) === 0xe0) {
      if (this.buf.length < 4) return null
      return { len: (((b0 & 0x0f) << 24) >>> 0) + (this.buf[1] << 16) + (this.buf[2] << 8) + this.buf[3], offset: 4 }
    }
    if (b0 === 0xf0) {
      if (this.buf.length < 5) return null
      return { len: ((this.buf[1] << 24) >>> 0) + (this.buf[2] << 16) + (this.buf[3] << 8) + this.buf[4], offset: 5 }
    }
    throw new Error(`Invalid RouterOS word length byte: ${b0}`)
  }

  private nextSentence(): Promise<string[]> {
    if (this.sentences.length > 0) return Promise.resolve(this.sentences.shift()!)
    if (this.closedErr) return Promise.reject(this.closedErr)
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('انتهت مهلة قراءة الرد من الراوتر')), this.timeoutMs)
      this.waiters.push({
        resolve: () => {
          clearTimeout(timer)
          resolve(this.sentences.shift()!)
        },
        reject: (err) => {
          clearTimeout(timer)
          reject(err)
        },
      })
    })
  }

  rawTalk(words: string[]): Promise<string[][]> {
    const run = this.talkChain.then(async () => {
      if (!this.socket || this.socket.destroyed) throw new Error('الاتصال بالراوتر مغلق')
      this.socket.write(encodeSentence(words))
      const out: string[][] = []
      while (true) {
        const s = await this.nextSentence()
        if (s.length === 0) continue
        out.push(s)
        if (s[0] === '!done' || s[0] === '!fatal') break
      }
      return out
    })
    this.talkChain = run.catch(() => undefined)
    return run
  }

  async list(path: string, extraWords: string[] = []): Promise<RosRow[]> {
    const replies = await this.rawTalk([path, ...extraWords])
    const rows: RosRow[] = []
    for (const s of replies) {
      if (s[0] === '!re') {
        const d: RosRow = {}
        for (let i = 1; i < s.length; i++) {
          const w = s[i]
          if (w.startsWith('=')) {
            const idx = w.indexOf('=', 1)
            if (idx > 0) d[w.slice(1, idx)] = w.slice(idx + 1)
          }
        }
        rows.push(d)
      }
    }
    return rows
  }

  async run(path: string, params: Record<string, string> = {}): Promise<RosRow[]> {
    const words = [path, ...Object.entries(params).map(([k, v]) => `=${k}=${v}`)]
    const replies = await this.rawTalk(words)
    const trap = replies.find((s) => s[0] === '!trap')
    if (trap) {
      const msg = trap.find((w) => w.startsWith('=message='))?.slice(9) ?? 'خطأ من الراوتر'
      throw new Error(msg)
    }
    return replies
      .filter((s) => s[0] === '!re')
      .map((s) => {
        const d: RosRow = {}
        for (const w of s.slice(1)) {
          if (w.startsWith('=')) {
            const idx = w.indexOf('=', 1)
            if (idx > 0) d[w.slice(1, idx)] = w.slice(idx + 1)
          }
        }
        return d
      })
  }

  close() {
    try {
      this.socket?.destroy()
    } catch {}
  }
}

export async function withMikrotik<T>(
  cfg: { host: string; port?: number; username: string; password: string },
  fn: (client: MikrotikClient) => Promise<T>
): Promise<T> {
  const client = new MikrotikClient(cfg.host, cfg.port ?? 8728)
  await client.connect(cfg.username, cfg.password)
  try {
    return await fn(client)
  } finally {
    client.close()
  }
}
