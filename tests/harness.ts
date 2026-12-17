import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { database } from '../apps/api/db'
import { http } from '../apps/api/http'
import { VERSION } from '../packages/domain/types'
import type { Snapshot, TripEvent, Trip } from '../packages/domain/types'
import assert from 'node:assert/strict'

export async function harness(dbPort = 54864) {
  if (process.env.CUTOFF_DATABASE_URL) throw Error('Run isolated tests without CUTOFF_DATABASE_URL')
  const path = mkdtempSync(join(tmpdir(), 'cutoff-test-'))
  const db = await database(path, dbPort)
  let offset = 0
  const clock = () => Date.now() + offset
  const server = createServer()
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const addr = server.address()
  if (!addr || typeof addr === 'string') throw Error('Port unavailable')
  const origin = 'http://127.0.0.1:' + addr.port
  const { app, ready, close } = await http({ db: db.pool, origin, clock })
  assert.ok(ready)
  server.on('request', app)
  return {
    path,
    origin,
    db,
    clock,
    advance: (ms: number) => {
      offset += ms
    },
    stop: async () => {
      close()
      server.closeAllConnections()
      await new Promise<void>((done) => server.close(() => done()))
      await db.stop()
    },
  }
}

type Result = Snapshot & {
  op: string
  appliedRev: number
  replayed?: boolean
  key: string
  csrf: string
  username: string
  ref: string
  invite: string
  code: string
  disposition: string
  allowed: boolean
  actionVersion: number
  engine: string
  items: { id: string }[]
  events: TripEvent[]
  trip: Trip
}
export class Browser {
  private cookies = new Map<string, string>()
  private csrf = ''
  readonly username = 'guest-' + randomUUID().slice(0, 12)
  readonly password = randomUUID()
  constructor(readonly base: string) {}
  async request(
    path: string,
    method = 'GET',
    body?: unknown,
    rev?: number,
    op = randomUUID(),
    extra?: Record<string, string>,
  ) {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      origin: this.base,
      cookie: Array.from(this.cookies.entries())
        .map(([k, v]) => k + '=' + v)
        .join('; '),
      'x-cutoff-csrf': this.csrf,
      'x-cutoff-version': VERSION,
      'idempotency-key': op,
      ...extra,
    }
    if (rev !== undefined) headers['if-match'] = String(rev)
    const res = await fetch(this.base + '/v1' + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    for (const cookie of res.headers.getSetCookie()) {
      const [key, value] = cookie.split(';')[0].split('=')
      if (value) this.cookies.set(key, value)
      else this.cookies.delete(key)
    }
    assert.match(res.headers.get('cache-control') ?? '', /no-store/)
    const data = (await res.json()) as Result
    if (data.csrf) this.csrf = data.csrf
    return { status: res.status, data }
  }
  async get(path: string, status = 200) {
    const result = await this.request(path)
    assert.equal(result.status, status, path + ' ' + result.data.code)
    return result.data
  }
  async write(path: string, body: unknown, rev?: number, status = 200, method = 'POST', op = randomUUID()) {
    const result = await this.request(path, method, body, rev, op)
    assert.equal(result.status, status, method + ' ' + path + ' ' + result.data.code)
    return result.data
  }
  async register() {
    await this.get('/session')
    return this.write('/accounts', { username: this.username, password: this.password }, undefined, 201)
  }
  async practice() {
    return this.write('/trips', { practice: true }, undefined, 201)
  }
}
