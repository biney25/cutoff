import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
import * as argon from 'argon2'
import { parseCookie, stringifySetCookie } from 'cookie'
import type { Request, Response, Router } from 'express'
import * as input from '../../packages/contracts/input'
import { type Client, type Db, secret, transaction } from './db'
import { denied, expired, Problem, slow } from './errors'
import { personal } from './policy'

export const digest = (value: string) => createHash('sha256').update(value).digest('hex')
export function equal(a: string, b: string) {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}
const SESSION = '__Host-cutoff'
const GUARD = '__Host-cutoff-guard'
const idle = 30 * 60_000,
  lifetime = 12 * 3600_000
const setCookie = (res: Response, name: string, value: string | undefined) =>
  res.append(
    'Set-Cookie',
    stringifySetCookie({
      name,
      value,
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: value ? lifetime / 1000 : 0,
    }),
  )
const cookie = (req: Request, name: string) => parseCookie(req.headers.cookie ?? '')[name]
const sessionHash = (req: Request) => digest(cookie(req, SESSION) ?? '')
function proof(guard: string) {
  return digest('cutoff.csrf.' + guard)
}
export function source(req: Request) {
  return digest(req.socket.remoteAddress ?? 'local').slice(0, 18)
}
export function guardId(req: Request) {
  return digest(cookie(req, GUARD) ?? '').slice(0, 18)
}
export function verifyGuard(req: Request) {
  const guard = cookie(req, GUARD)
  if (!guard || !equal(proof(guard), req.get('x-cutoff-csrf') ?? ''))
    throw new Problem(403, 'csrf', 'Refresh the page to renew this form.')
}
export async function quota(
  client: Db | Client,
  group: string,
  key: string,
  limit: number,
  span: number,
  now: number,
) {
  const interval = Math.floor(now / span)
  const until = (interval + 1) * span
  const bucket = group + '-' + interval + '-' + digest(key)
  const count = await client.query(
    'INSERT INTO quotas(bucket,uses,expires) VALUES($1,1,$2) ON CONFLICT(bucket) DO UPDATE SET uses=quotas.uses+1 WHERE quotas.uses<$3 RETURNING uses',
    [bucket, until, limit],
  )
  if (!count.rowCount) throw slow(Math.ceil((until - now) / 1000))
}

export type Auth = { id: string; username: string; session: string }
type Account = { id: string; username: string; passhash: string; recovery_hash: string }
export async function current(db: Db, req: Request, now: number, touch = true): Promise<Auth | null> {
  if (!cookie(req, SESSION)) return null
  const session = sessionHash(req)
  const {
    rows: [row],
  } = await db.query<{ id: string; username: string }>(
    `SELECT a.id,a.username FROM accounts a JOIN sessions s ON s.account=a.id WHERE s.digest=$1 AND s.seen>$2 AND s.issued>$3`,
    [session, now - idle, now - lifetime],
  )
  if (!row || !personal(row.id, 'account')) return null
  if (touch) await db.query('UPDATE sessions SET seen=GREATEST(seen,$1) WHERE digest=$2', [now, session])
  return { ...row, session }
}
export async function authorized(db: Db, req: Request, now: number) {
  const auth = await current(db, req, now, req.get('x-cutoff-poll') !== '1')
  if (!auth) throw expired()
  return auth
}
export async function lockAuth(client: Client, auth: Auth, now: number) {
  const { rowCount } = await client.query(
    `SELECT 1 FROM accounts a JOIN sessions s ON s.account=a.id
    WHERE a.id=$1 AND s.digest=$2 AND s.seen>$3 AND s.issued>$4 FOR UPDATE OF a,s`,
    [auth.id, auth.session, now - idle, now - lifetime],
  )
  if (!rowCount) throw expired()
}

let hashing = 0
async function limited<T>(operation: () => Promise<T>) {
  if (hashing >= 2) throw slow(2)
  hashing++
  try {
    return await operation()
  } finally {
    hashing--
  }
}
const hash = (password: string) =>
  limited(() =>
    argon.hash(password, { type: argon.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }),
  )
const verify = (password: string, encoded: string) => limited(() => argon.verify(encoded, password))
const invalid = () => new Problem(401, 'credentials', 'Those details didn’t work. Check them and try again.')
async function session(c: Client, id: string, old: string, now: number) {
  const value = secret()
  await c.query('DELETE FROM sessions WHERE digest=$1', [old])
  await c.query('INSERT INTO sessions(digest,account,issued,seen) VALUES($1,$2,$3,$3)', [
    digest(value),
    id,
    now,
  ])
  return value
}

export async function identity(api: Router, db: Db, clock: () => number) {
  const dummy = await hash(secret())
  api.get('/session', async (req, res) => {
    const guard = cookie(req, GUARD) || secret()
    setCookie(res, GUARD, guard)
    const user = await current(db, req, clock(), false)
    res.json({ csrf: proof(guard), username: user?.username ?? null, now: clock() })
  })
  api.get('/me', async (req, res) => {
    const auth = await authorized(db, req, clock())
    const { rows } = await db.query(
      'SELECT count(*)::int AS count FROM members m JOIN trips t ON t.id=m.trip WHERE account=$1 AND t.expires>$2',
      [auth.id, clock()],
    )
    res.json({ username: auth.username, count: rows[0].count, now: clock() })
  })
  api.delete('/sessions/current', async (req, res) => {
    await db.query('DELETE FROM sessions WHERE digest=$1', [sessionHash(req)])
    setCookie(res, SESSION, undefined)
    res.json({ ok: true })
  })
  api.post(['/sessions', '/accounts', '/recovery'], async (req, res) => {
    const create = req.path === '/accounts',
      recover = req.path === '/recovery'
    const credentials = (create ? input.register : recover ? input.recover : input.signIn).parse(req.body)
    const { username, password } = credentials
    const now = clock()
    await quota(db, 'login', username, 8, 600000, now)
    await quota(db, 'auth-net', source(req), 50, 600000, now)
    const newKey = create || recover ? secret() : undefined
    const stored = create
      ? undefined
      : (await db.query<Account>('SELECT * FROM accounts WHERE username=$1', [username])).rows[0]
    if (!create && !recover) {
      if (!(await verify(password, stored?.passhash ?? dummy)) || !stored) throw invalid()
    }
    if (
      recover &&
      (!stored || !equal(stored.recovery_hash, digest(input.recover.parse(req.body).key.trim())))
    )
      throw invalid()
    const passhash = newKey ? await hash(password) : undefined
    const value = await transaction(db, async (c) => {
      const id = stored?.id ?? randomUUID()
      if (create) {
        const inserted = await c.query(
          'INSERT INTO accounts(id,username,passhash,recovery_hash) VALUES($1,$2,$3,$4) ON CONFLICT(username) DO NOTHING',
          [id, username, passhash, digest(newKey!)],
        )
        if (!inserted.rowCount)
          throw new Problem(409, 'username', 'That username is unavailable. Try a different one.')
      } else {
        const row = (await c.query<Account>('SELECT * FROM accounts WHERE id=$1 FOR UPDATE', [id])).rows[0]
        if (!row || row.passhash !== stored?.passhash || row.recovery_hash !== stored.recovery_hash)
          throw invalid()
        if (recover) {
          if (!personal(id, 'credentials', true)) throw denied()
          await c.query('UPDATE accounts SET passhash=$2,recovery_hash=$3 WHERE id=$1', [
            id,
            passhash,
            digest(newKey!),
          ])
          await c.query('DELETE FROM sessions WHERE account=$1', [id])
        }
      }
      return session(c, id, sessionHash(req), clock())
    })
    setCookie(res, SESSION, value)
    res.status(create ? 201 : 200).json({ username, key: newKey, now: clock() })
  })

  async function manage(req: Request, res: Response) {
    const auth = await authorized(db, req, clock())
    const change = req.path === '/me/password'
    const deleting = req.method === 'DELETE'
    const changeInput = change ? input.changePassword.parse(req.body) : undefined
    const { current: password } =
      changeInput ?? (deleting ? input.deleteAccount : input.passwordCheck).parse(req.body)
    await quota(db, 'account', auth.id, 8, 600000, clock())
    const account = (await db.query<Account>('SELECT * FROM accounts WHERE id=$1', [auth.id])).rows[0]
    const started = clock()
    if (!account || !(await verify(password, account.passhash))) throw invalid()
    const passhash = changeInput ? await hash(changeInput.password) : undefined
    const newKey = !change && !deleting ? secret() : undefined
    const value = await transaction(db, async (c) => {
      await lockAuth(c, auth, clock())
      if (!personal(auth.id, 'credentials', clock() - started < 300000)) throw denied()
      if (deleting) {
        await c.query(
          'DELETE FROM trips WHERE expires<=$1 AND id IN (SELECT trip FROM members WHERE account=$2)',
          [clock(), auth.id],
        )
        if ((await c.query('SELECT 1 FROM members WHERE account=$1', [auth.id])).rowCount)
          throw new Problem(409, 'memberships', 'Leave or delete all trips before deleting your account.')
        await c.query('DELETE FROM accounts WHERE id=$1', [auth.id])
        return undefined
      }
      await c.query(
        'UPDATE accounts SET passhash=COALESCE($2,passhash), recovery_hash=COALESCE($3,recovery_hash) WHERE id=$1',
        [auth.id, passhash, newKey ? digest(newKey) : null],
      )
      await c.query('DELETE FROM sessions WHERE account=$1', [auth.id])
      return session(c, auth.id, auth.session, clock())
    })
    setCookie(res, SESSION, value)
    res.json({ ok: true, key: newKey, now: clock() })
  }
  api.post(['/me/password', '/me/recovery'], manage)
  api.delete('/me', manage)
}
