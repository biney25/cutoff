import { randomUUID } from 'node:crypto'
import type { Request, Response, Router } from 'express'
import { z } from 'zod'
import { DAY } from '../../packages/domain/time'
import { type Role, type Summary, type Trip, VERSION, termsOf } from '../../packages/domain/types'
import { acknowledged, decide, rank } from '../../packages/domain/decide'
import { checked, initialize } from '../../packages/domain/work'
import { sample, steps } from '../../packages/domain/practice'
import { type Command, create, join, operation, revision } from '../../packages/contracts/input'
import { type Db, type Client, transaction } from './db'
import { type Auth, authorized, digest, equal, lockAuth, quota } from './identity'
import { bundleId, engine, may, tripRequest, type Members, personal, type TripRequest } from './policy'
import { avpDecision } from './avp'
import { conflict, denied, full, inviteGone, missing, Problem } from './errors'
import { append, apply, effective } from './changes'

type Stored = { data: Trip; invite_hash: string | null }
type Membership = { role: Role; generation: string; account: string }
type Aggregate = Stored & { members: Members; mine?: Membership }
type Receipt = {
  trip: string
  rev: number
  disposition: 'deleted' | 'left' | 'unchanged' | 'applied'
  fingerprint: string
  generation?: string
}
type Context = { auth: Auth; now: number; op: string; fingerprint: string; clock: () => number }
const id = (s: unknown) => {
  if (typeof s !== 'string' || !z.uuid().safeParse(s).success) throw missing()
  return s
}
async function read(
  c: Client,
  actor: string,
  trip: string,
  now: number,
  write = false,
  expected?: number,
): Promise<Aggregate | undefined> {
  // First gate is a real conditional PostgreSQL read. On a miss, classify it only
  // after a second read proves this caller still has access.
  const sql = 'SELECT data,invite_hash FROM trips WHERE id=$1 AND expires>$2'
  const q =
    expected === undefined ? sql + (write ? ' FOR UPDATE' : ' FOR SHARE') : sql + ' AND rev=$3 FOR UPDATE'
  let row = (await c.query<Stored>(q, expected === undefined ? [trip, now] : [trip, now, expected])).rows[0]
  const stale = !row && expected !== undefined
  if (stale) row = (await c.query<Stored>(sql + ' FOR SHARE', [trip, now])).rows[0]
  if (!row) return
  const { rows } = await c.query<Membership>('SELECT account,generation,role FROM members WHERE trip=$1', [
    trip,
  ])
  const members: Members = Object.fromEntries(rows.map((x) => [x.role, x.account]))
  const mine = rows.find((x) => x.account === actor)
  if (stale) {
    if (!mine || !may(actor, 'view', row.data, members, now)) throw missing()
    throw conflict('postgres_revision')
  }
  return { ...row, members, mine }
}
function visible(
  a: Aggregate | undefined,
  actor: string,
  now: number,
): asserts a is Aggregate & { mine: Membership } {
  if (!a?.mine || !may(actor, 'view', a.data, a.members, now)) throw missing()
}
const snapshot = (a: Aggregate, now: number, history = false) => ({
  trip: { ...a.data, events: history ? a.data.events : a.data.events.slice(0, 1) },
  role: a.mine!.role,
  version: VERSION,
  now,
  decisions: rank(a.data, effective(a.data, now)).map((d) => ({
    id: d.b.id,
    group: d.group,
    obligation: d.obligation,
    margin: d.margin,
  })),
})
const list = async (c: Client, actor: string, now: number) =>
  (
    await c.query<{ trip: string; role: Role; practice: number | null }>(
      `SELECT m.trip,m.role,(t.data->>'practice')::int AS practice FROM trips t JOIN members m ON m.trip=t.id WHERE m.account=$1 AND t.expires>$2 ORDER BY (t.data->>'updated')::bigint DESC LIMIT 5`,
      [actor, now],
    )
  ).rows

async function remember(
  c: Client,
  x: Context,
  t: Trip,
  member: Membership | undefined,
  disposition: Receipt['disposition'],
) {
  await c.query(
    `INSERT INTO receipts(account,op,fingerprint,trip,rev,generation,disposition,expires) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [x.auth.id, x.op, x.fingerprint, t.id, t.rev, member?.generation ?? null, disposition, x.now + DAY],
  )
  return { op: x.op, appliedRev: t.rev, disposition }
}
async function receipt(c: Client, auth: Auth, op: string, now: number, fingerprint?: string) {
  const r = (
    await c.query<Receipt>(
      'SELECT trip,rev,disposition,fingerprint,generation FROM receipts WHERE account=$1 AND op=$2 AND expires>$3',
      [auth.id, op, now],
    )
  ).rows[0]
  if (!r) return
  let a: Aggregate | undefined
  if (r.generation) {
    a = await read(c, auth.id, r.trip, now)
    visible(a, auth.id, now)
    if (a.mine.generation !== r.generation) throw missing()
  }
  if (fingerprint && r.fingerprint !== fingerprint) throw conflict('different_payload')
  return {
    op,
    disposition: r.disposition,
    appliedRev: r.rev,
    tripId: r.generation ? r.trip : undefined,
    now,
    ...(a && fingerprint ? snapshot(a, now) : {}),
    replayed: true,
  }
}

async function addMember(c: Client, actor: string, trip: string, role: Role) {
  const generation = randomUUID()
  await c.query('INSERT INTO members(account,trip,generation,role) VALUES ($1,$2,$3,$4)', [
    actor,
    trip,
    generation,
    role,
  ])
  return { role, account: actor, generation }
}
async function createTrip(c: Client, x: Context, raw: unknown) {
  const payload = create.parse(raw)
  const actor = x.auth.id
  const existing = await list(c, actor, x.now)
  const practice = 'practice' in payload
  const copy = existing.find((m) => m.role === 'owner' && m.practice !== null)
  if (practice && copy) {
    const a = await read(c, actor, copy.trip, x.now)
    visible(a, actor, x.now)
    return { ...(await remember(c, x, a.data, a.mine, 'unchanged')), ...snapshot(a, x.now) }
  }
  if (!personal(actor, 'create', false, existing.length < 5)) throw full()
  const seed = practice ? sample('17:15') : payload
  const arrival = seed.arrival!
  const t: Trip = {
    id: randomUUID(),
    rev: 0,
    place: seed.place,
    title: seed.title,
    cause: seed.cause,
    baseline: seed.baseline!,
    arrival,
    shared: false,
    practice: practice ? 0 : null,
    expires: x.now + 30 * DAY,
    updated: x.now,
    events: [],
    bookings: seed.bookings.map((b) =>
      initialize(
        checked(termsOf(b), randomUUID(), practice ? 'example' : 'owner', x.now),
        arrival,
        practice ? steps[0].ms : x.now,
      ),
    ),
  }
  append(t, 'owner', x.now, x.op, { event: practice ? 'Practice trip created' : 'Trip saved' })
  await c.query('INSERT INTO trips(id,rev,data,expires) VALUES ($1,$2,$3,$4)', [t.id, t.rev, t, t.expires])
  const mine = await addMember(c, actor, t.id, 'owner')
  return {
    ...(await remember(c, x, t, mine, 'applied')),
    ...snapshot({ mine, data: t, members: { owner: actor }, invite_hash: null }, x.now),
  }
}
async function persist(c: Client, t: Trip, inviteHash: string | null, now: number, until?: number) {
  if (Buffer.byteLength(JSON.stringify(t)) > 122880)
    throw new Problem(413, 'limit', 'This trip is too large. Shorten a booking or remove one.')
  const { rowCount } = await c.query(
    `UPDATE trips SET rev=$1,data=$2,invite_hash=$3 WHERE id=$4 AND rev=$5 AND expires>$6
    AND ($7::bigint IS NULL OR ($7::bigint>$6 AND (data->>'inviteUntil')::bigint=$7::bigint AND (data->>'shared')::boolean=false))`,
    [t.rev, t, inviteHash, t.id, t.rev - 1, now, until ?? null],
  )
  if (!rowCount) throw until ? inviteGone() : conflict('postgres_revision')
}
async function joinTrip(c: Client, x: Context, raw: unknown) {
  const data = join.safeParse(raw)
  if (!data.success) throw inviteGone()
  const actor = x.auth.id
  const a = await read(c, actor, data.data.trip, x.now, true)
  if (!a) throw inviteGone()
  const t = a.data
  const until = t.inviteUntil
  const valid =
    !!until &&
    until > x.clock() &&
    !t.shared &&
    !a.mine &&
    !!a.invite_hash &&
    equal(digest(data.data.secret), a.invite_hash)
  if (!may(actor, 'join', t, a.members, x.clock(), { slotValid: valid })) throw inviteGone()
  if ((await list(c, actor, x.now)).length >= 5) throw full()
  t.shared = true
  delete t.inviteUntil
  append(t, 'companion', x.now, x.op, { event: 'Companion joined' })
  a.mine = await addMember(c, actor, t.id, 'companion')
  a.members.companion = actor
  await persist(c, t, null, x.clock(), until)
  return { ...(await remember(c, x, t, a.mine, 'applied')), ...snapshot(a, x.clock()) }
}

async function command(c: Client, x: Context, req: Request, task: Command) {
  const actor = x.auth.id
  const expected = revision.parse(Number(req.get('if-match')))
  const a = await read(c, actor, id(req.params.trip), x.now, true, expected)
  visible(a, actor, x.clock())
  const t = a.data
  const bookingId = req.params.booking ? id(req.params.booking) : undefined
  const now = x.clock()
  const change = apply(t, a.members, a.mine.role, task, req.body, bookingId, now, x.op)
  if (change.delete) {
    await c.query('DELETE FROM receipts WHERE trip=$1', [t.id])
    const { rowCount } = await c.query('DELETE FROM trips WHERE id=$1 AND rev=$2 AND expires>$3', [
      t.id,
      expected,
      x.clock(),
    ])
    if (!rowCount) throw conflict('postgres_revision')
    return { ...(await remember(c, x, t, undefined, 'deleted')), now: x.clock() }
  }
  if (change.values) {
    if (change.depart) await c.query("DELETE FROM members WHERE trip=$1 AND role='companion'", [t.id])
    const leaving = change.depart && a.mine.role === 'companion'
    append(t, leaving ? 'companion' : a.mine.role, now, x.op, change.values)
    if (leaving) t.events[0].by = 'former'
    const hash = change.invite ? digest(change.invite) : t.inviteUntil ? a.invite_hash : null
    const atWrite = x.clock()
    if (req.body.observed && effective(t, now) !== effective(t, atWrite)) {
      const observed = req.body.observed
      const passed = observed.cutoff < atWrite || (!observed.inclusive && observed.cutoff === atWrite)
      if (passed !== (observed.phase === 'passed')) throw conflict('phase')
    }
    await persist(c, t, hash, atWrite)
    if (leaving) return { ...(await remember(c, x, t, undefined, 'left')), now: x.clock() }
  }
  const disposition = change.values ? 'applied' : 'unchanged'
  return {
    ...(await remember(c, x, t, a.mine, disposition)),
    ...snapshot(a, x.clock()),
    invite: change.invite,
  }
}

export function trips(api: Router, db: Db, clock: () => number) {
  api.get('/trips', async (req, res) => {
    const auth = await authorized(db, req, clock())
    const items = await transaction(db, async (c) => {
      const rows = await list(c, auth.id, clock())
      const summaries: Summary[] = []
      for (const row of rows) {
        const a = await read(c, auth.id, row.trip, clock())
        if (!a?.mine) continue
        visible(a, auth.id, clock())
        const t = a.data
        const d = rank(t, effective(t, clock()))[0]
        summaries.push({
          id: t.id,
          rev: t.rev,
          title: t.title,
          role: a.mine.role,
          practice: t.practice !== null,
          arrival: t.arrival,
          updated: t.updated,
          next: d?.headline,
          cutoff: d?.obligation ? d.b.rule?.at : undefined,
          inclusive: d?.obligation?.inclusive,
          holder: d?.b.work.holder,
          review: !!d?.b.work.previous && !acknowledged(d) && !!d.obligation,
          shared: t.shared,
        })
      }
      return summaries
    })
    res.json({ items, now: clock(), version: VERSION })
  })
  api.get(
    ['/trips/:trip', '/trips/:trip/history', '/trips/:trip/bookings/:booking/access'],
    async (req, res) => {
      const auth = await authorized(db, req, clock())
      let preview: TripRequest | undefined
      const response = await transaction(db, async (c) => {
        const a = await read(c, auth.id, id(req.params.trip), clock())
        const now = clock()
        visible(a, auth.id, now)
        if (req.params.booking) {
          if (a.data.practice === null) throw denied()
          const booking = a.data.bookings.find((b) => b.id === req.params.booking)
          if (!booking) throw missing()
          const d = decide(booking, a.data.arrival, effective(a.data, now))
          const allowed = may(auth.id, 'report', a.data, a.members, now, { decision: d })
          preview = tripRequest(auth.id, 'report', a.data, a.members, now, { decision: d })
          return {
            engine,
            bundleId,
            now,
            allowed,
            role: a.mine.role,
            rev: a.data.rev,
            actionVersion: booking.work.version,
            ref: randomUUID().slice(0, 8),
            reason: allowed
              ? 'You acknowledged this exact deadline.'
              : !d.obligation
                ? 'No open timed task.'
                : booking.work.holder !== a.mine.role
                  ? 'You aren’t the holder.'
                  : 'Review and acknowledge the current deadline first.',
          }
        }
        if (req.get('if-none-match') === String(a.data.rev) && !req.path.endsWith('/history'))
          return { now, rev: a.data.rev, version: VERSION, unchanged: true }
        return snapshot(a, now, req.path.endsWith('/history'))
      })
      // Optional second opinion from Amazon Verified Permissions, outside the transaction.
      const aws = preview && (await avpDecision(preview))
      res.json(aws ? { ...response, aws } : response)
    },
  )
  api.get('/operations/:op', async (req, res) => {
    const auth = await authorized(db, req, clock())
    const result = await transaction(db, (c) => receipt(c, auth, id(req.params.op), clock()))
    res.json(result ?? { disposition: 'unknown', now: clock() })
  })
  const write = (task: Command | 'create' | 'join') => async (req: Request, res: Response) => {
    const auth = await authorized(db, req, clock())
    const op = operation.parse(req.get('idempotency-key'))
    if (req.get('x-cutoff-version') !== VERSION)
      throw new Problem(409, 'version', 'Reload to get the current calculation rules.')
    await quota(db, 'writes', auth.id, 80, 60000, clock())
    if (task === 'join' || task === 'invite') await quota(db, 'invites', auth.id, 15, 600000, clock())
    const fingerprint = digest(JSON.stringify([task, req.params, req.get('if-match'), req.body]))
    const result = await transaction(db, async (c) => {
      await lockAuth(c, auth, clock())
      const now = clock()
      const replay = await receipt(c, auth, op, now, fingerprint)
      if (replay) return replay
      await c.query('DELETE FROM receipts WHERE account=$1 AND op=$2 AND expires<=$3', [auth.id, op, now])
      const x = { op, auth, now, clock, fingerprint }
      if (task === 'create') return createTrip(c, x, req.body)
      if (task === 'join') return joinTrip(c, x, req.body)
      return command(c, x, req, task)
    })
    res
      .status(task === 'create' && result.disposition === 'applied' && !('replayed' in result) ? 201 : 200)
      .json(result)
  }
  const t = '/trips/:trip',
    b = t + '/bookings/:booking'
  api.post('/trips', write('create'))
  api.post('/join', write('join'))
  api.patch(t, write('update'))
  api.delete(t, write('delete'))
  api.post(t + '/bookings', write('add'))
  api.patch(b, write('edit'))
  api.delete(b, write('remove'))
  api.post(t + '/arrival', write('arrival'))
  api.post(t + '/practice-step', write('step'))
  api.post(t + '/invite', write('invite'))
  api.delete(t + '/invite', write('revoke'))
  api.delete(t + '/companion', write('depart'))
  for (const action of ['assign', 'take', 'acknowledge', 'report', 'reopen'] as const)
    api.post(b + '/' + action, write(action))
  api.post(b + '/follow-up', write('follow'))
}
