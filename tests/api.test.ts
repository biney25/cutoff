import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Browser, harness } from './harness'
import { delhi, practiceTerms, steps } from '../packages/domain/practice'
import { DAY, MINUTE } from '../packages/domain/time'
import { rank, acknowledged } from '../packages/domain/decide'
import { termsOf, type Trip } from '../packages/domain/types'

let service: Awaited<ReturnType<typeof harness>>
before(async () => {
  service = await harness()
})
after(async () => {
  if (service) await service.stop()
})
const user = () => new Browser(service.origin)
const path = (t: Trip) => '/trips/' + t.id
const pickup = (t: Trip) => path(t) + '/bookings/' + t.bookings[0].id
const top = (t: Trip) => rank(t, steps[t.practice!].ms).find((d) => d.b.id === t.bookings[0].id)!
const observed = (t: Trip) => top(t).obligation!
const sent = (t: Trip) => ({ observed: observed(t), confirm: true, outcome: 'requested' })

test('PostgreSQL + Cedar | identity, two memberships, correction, refusal, one write, independent read', async () => {
  const owner = user(),
    friend = user(),
    outsider = user()
  for (const browser of [owner, friend, outsider]) await browser.register()
  let { trip: t } = await owner.practice()
  const base = path(t),
    b = pickup(t)
  assert.equal(t.arrival.time, '17:15')
  assert.equal((await owner.write('/trips', { practice: true })).trip.id, t.id)
  await outsider.get(base, 404)
  await outsider.get(base + '/history', 404)
  assert.equal((await owner.write(base + '/arrival', { arrival: t.arrival }, t.rev)).trip.rev, t.rev)
  t = (await owner.write(base + '/arrival', { arrival: delhi('19:00') }, t.rev)).trip
  assert.equal(top(t).margin, -80)
  const invite = await owner.write(base + '/invite', { consent: true }, t.rev)
  const payload = { trip: t.id, secret: invite.invite, consent: true }
  await owner.write('/join', payload, undefined, 410)
  await outsider.write('/join', { ...payload, secret: 'a'.repeat(43) }, undefined, 410)
  t = (await friend.write('/join', payload)).trip
  await outsider.write('/join', payload, undefined, 410)
  assert.equal((await friend.get(base)).role, 'companion')
  await friend.write(base + '/arrival', { arrival: delhi('20:45') }, t.rev, 403)
  await friend.write(b, { booking: practiceTerms(false, true)[0] }, t.rev, 403, 'PATCH')
  await friend.write(b + '/take', { observed: observed(t) }, t.rev, 403)
  t = (await owner.write(b + '/assign', { target: 'companion', observed: observed(t) }, t.rev)).trip
  t = (await owner.write(base + '/practice-step', { next: '16:50' }, t.rev)).trip
  await owner.write(b + '/acknowledge', { observed: observed(t) }, t.rev, 403)
  t = (await friend.write(b + '/acknowledge', { observed: observed(t) }, t.rev)).trip
  assert.ok(acknowledged(top(t)))
  assert.equal(top(t).b.work.accepted?.practiceAt, steps[1].ms)
  assert.equal((await friend.get(b + '/access')).allowed, true)
  t = (await owner.write(base + '/practice-step', { next: '16:51' }, t.rev)).trip
  const old = (await friend.get(base)).trip
  const source = practiceTerms(false, true)[0]
  t = (await owner.write(b, { booking: source }, t.rev, 200, 'PATCH')).trip
  assert.equal(t.bookings[0].rule?.at.time, '16:55')
  assert.equal(t.bookings[0].work.accepted, undefined)
  const stale = await friend.write(b + '/report', sent(old), old.rev, 409)
  assert.equal(stale.code, 'postgres_revision')
  await owner.write(b, { booking: termsOf(old.bookings[0]) }, old.rev, 409, 'PATCH')
  assert.equal((await friend.write(b + '/report', sent(old), t.rev, 409)).code, 'obligation')
  const preview = await friend.get(b + '/access')
  assert.equal(preview.allowed, false)
  assert.match(preview.engine, /Cedar/)
  const denied = await friend.write(b + '/report', sent(t), t.rev, 403)
  assert.equal(denied.code, 'acknowledgment')
  assert.equal((await owner.get(base)).trip.rev, t.rev)
  assert.equal((await owner.get(base + '/history')).trip.events[0].invalidated, delhi('17:00').ms)
  t = (await friend.write(b + '/acknowledge', { observed: observed(t) }, t.rev)).trip
  assert.equal((await friend.get(b + '/access')).allowed, true)
  const op = randomUUID()
  const reports = await Promise.all(
    [1, 2].map(() => friend.write(b + '/report', sent(t), t.rev, 200, 'POST', op)),
  )
  assert.equal(reports.filter((r) => r.replayed).length, 1)
  assert.equal((await friend.get('/operations/' + op)).appliedRev, t.rev + 1)
  assert.equal((await outsider.get('/operations/' + op)).disposition, 'unknown')
  await friend.write(b + '/report', { ...sent(t), outcome: 'declined' }, t.rev, 409, 'POST', op)
  const read = await owner.get(base + '/history')
  assert.equal(read.trip.rev, t.rev + 1)
  const reportsInHistory = read.trip.events.filter((e) => e.event === 'Traveler report')
  assert.equal(reportsInHistory.length, 1)
  assert.equal(reportsInHistory[0].ref, op.slice(0, 8))
  assert.equal(top(read.trip).headline, 'Waiting for reply')
  assert.ok(!JSON.stringify(read.trip.events).includes(source.source))
  assert.ok(!JSON.stringify(read).includes(friend.username))
  t = read.trip
  t = (await owner.write(b + '/follow-up', { version: t.bookings[0].work.version, closed: true }, t.rev)).trip
  assert.equal(top(t).headline, 'Follow-up finished')
  t = (await friend.write(b + '/reopen', { version: t.bookings[0].work.version, reason: 'follow' }, t.rev))
    .trip
  assert.equal(top(t).headline, 'Waiting for reply')
  t = (await owner.write(base + '/companion', { confirm: true }, t.rev, 200, 'DELETE')).trip
  assert.equal(t.bookings[0].work.report?.by, 'former')
  await friend.get(base, 404)
  await friend.get('/operations/' + op, 404)
  const fresh = await owner.write(base + '/invite', { consent: true }, t.rev)
  t = (await friend.write('/join', { ...payload, secret: fresh.invite })).trip
  await friend.write(b + '/reopen', { version: t.bookings[0].work.version, reason: 'mistake' }, t.rev, 403)
  await friend.get('/operations/' + op, 404)
  t = (await owner.write(b + '/reopen', { version: t.bookings[0].work.version, reason: 'mistake' }, t.rev))
    .trip
  assert.ok(!acknowledged(top(t)))
  t = (await owner.write(b, { confirm: true }, t.rev, 200, 'DELETE')).trip
  assert.ok(!JSON.stringify((await owner.get(base + '/history')).trip).includes(source.source))
  const deleted = await owner.write(base, { confirm: t.title }, t.rev, 200, 'DELETE')
  assert.equal((await owner.get('/operations/' + deleted.op)).disposition, 'deleted')
  await friend.get(base, 404)
  await owner.get(base, 404)
})
test('races, revoked links, capacity and practice clock boundaries', async () => {
  const owner = user(),
    a = user(),
    b = user()
  for (const browser of [owner, a, b]) await browser.register()
  let { trip: t } = await owner.practice()
  const base = path(t)
  const make = (secret: string) => ({ trip: t.id, secret, consent: true })
  const first = await owner.write(base + '/invite', { consent: true }, t.rev)
  const active = await owner.write(base + '/invite', { consent: true }, first.trip.rev)
  await a.write('/join', make(first.invite), undefined, 410)
  const results = await Promise.all([a, b].map((p) => p.request('/join', 'POST', make(active.invite))))
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 410])
  t = (await owner.get(base)).trip
  await owner.write(base + '/practice-step', { next: '16:55' }, t.rev, 409)
  const eta = { arrival: delhi('19:00') }
  const writes = await Promise.all(
    [eta, { arrival: delhi('20:45') }].map((data) => owner.request(base + '/arrival', 'POST', data, t.rev)),
  )
  assert.deepEqual(writes.map((r) => r.status).sort(), [200, 409])
  t = (await owner.get(base)).trip
  t = (await owner.write(pickup(t), { booking: practiceTerms(false, true)[0] }, t.rev, 200, 'PATCH')).trip
  t = (await owner.write(pickup(t) + '/take', { observed: observed(t) }, t.rev)).trip
  const old = sent(t)
  for (const next of ['16:50', '16:51', '16:55'])
    t = (await owner.write(base + '/practice-step', { next }, t.rev)).trip
  assert.equal(top(t).group, 'passed')
  await owner.write(pickup(t) + '/report', old, t.rev, 409)
  await owner.write(pickup(t) + '/report', sent(t), t.rev, 403)
  const input = {
    arrival: delhi('19:00'),
    baseline: delhi('17:15'),
    title: 'Test',
    cause: 'Fog',
    place: 'Delhi',
    bookings: practiceTerms(),
  }
  for (let i = 0; i < 4; i++) await owner.write('/trips', input, undefined, 201)
  await owner.write('/trips', input, undefined, 409)
  assert.equal((await owner.get('/trips')).items.length, 5)
})
test('credential proof, recovery, no raw session, account deletion and CSRF', async () => {
  const a = user(),
    b = user()
  const account = await a.register()
  await b.get('/session')
  const login = { username: a.username.toUpperCase(), password: a.password }
  await b.write('/sessions', login)
  assert.equal(
    (
      await a.request('/trips', 'POST', { practice: true }, undefined, randomUUID(), {
        origin: 'https://invalid.example',
      })
    ).status,
    403,
  )
  assert.equal(
    (
      await a.request('/trips', 'POST', { practice: true }, undefined, randomUUID(), {
        'x-cutoff-csrf': 'missing',
      })
    ).status,
    403,
  )
  const { trip: t } = await a.practice()
  await a.write('/me', { current: a.password, confirm: true }, undefined, 409, 'DELETE')
  const password = randomUUID()
  const recovery = { username: a.username, key: account.key, password }
  const results = await Promise.all([a, b].map((p) => p.request('/recovery', 'POST', recovery)))
  assert.deepEqual(results.map((x) => x.status).sort(), [200, 401])
  const loser = results[0].status === 401 ? a : b
  const winner = loser === a ? b : a
  await loser.get('/me', 401)
  await loser.write('/recovery', recovery, undefined, 401)
  await loser.write('/sessions', login, undefined, 401)
  await winner.get(path(t))
  const rotated = await winner.write('/me/recovery', { current: password })
  assert.ok(rotated.key && rotated.key !== account.key)
  const {
    rows: [record],
  } = await service.db.pool.query('SELECT passhash,recovery_hash FROM accounts WHERE username=$1', [
    a.username,
  ])
  assert.match(record.passhash, /^\$argon2id\$/)
  assert.notEqual(record.recovery_hash, rotated.key)
  await winner.write(path(t), { confirm: t.title }, t.rev, 200, 'DELETE')
  await winner.write('/me', { current: password, confirm: true }, undefined, 200, 'DELETE')
  await winner.get('/me', 401)
})
test('expires links and private reads independently of the simulated clock, polling never extends sign-in', async () => {
  const o = user(),
    p = user()
  await o.register()
  const { trip: t } = await o.practice()
  const invite = await o.write(path(t) + '/invite', { consent: true }, t.rev)
  service.advance(29 * MINUTE)
  await o.request(path(t), 'GET', undefined, undefined, randomUUID(), { 'x-cutoff-poll': '1' })
  service.advance(2 * MINUTE)
  await o.get(path(t), 401)
  await p.register()
  await p.write('/join', { trip: t.id, secret: invite.invite, consent: true }, undefined, 410)
  service.advance(30 * DAY)
  await o.write('/sessions', { username: o.username, password: o.password })
  await o.get(path(t), 404)
  assert.equal((await o.get('/trips')).items.length, 0)
})

test('joining and deleting the same trip cannot revive an invitation or leave a partial membership', async () => {
  const owner = user(),
    guest = user()
  await owner.register()
  await guest.register()
  const initial = await owner.practice()
  const base = path(initial.trip)
  const link = await owner.write(base + '/invite', { consent: true }, initial.trip.rev)
  const payload = { trip: link.trip.id, secret: link.invite, consent: true }
  const [joined, deleted] = await Promise.all([
    guest.request('/join', 'POST', payload),
    owner.request(base, 'DELETE', { confirm: link.trip.title }, link.trip.rev),
  ])
  if (joined.status === 200) {
    assert.equal(deleted.status, 409)
    const after = (await owner.get(base)).trip
    assert.equal(after.shared, true)
    assert.equal((await guest.get(base)).role, 'companion')
    await owner.write(base, { confirm: after.title }, after.rev, 200, 'DELETE')
  } else {
    assert.equal(deleted.status, 200)
    assert.equal(joined.status, 410)
  }
  await guest.write('/join', payload, undefined, 410)
  for (const person of [owner, guest]) {
    await person.get(base, 404)
    assert.deepEqual((await person.get('/trips')).items, [])
  }
})

test('unsupported, oversized and stale-version inputs fail without updating the trip', async () => {
  const actor = user()
  await actor.register()
  const { trip } = await actor.practice()
  const base = path(trip)
  const at = () => ({ arrival: delhi('19:00') })
  const post = (headers: Record<string, string>) =>
    actor.request(base + '/arrival', 'POST', at(), trip.rev, randomUUID(), headers)
  assert.equal((await post({ 'content-type': 'text/plain' })).status, 400)
  assert.equal((await post({ origin: 'https://example.invalid' })).status, 403)
  assert.equal((await post({ 'x-cutoff-version': 'old' })).status, 409)
  await actor.write(base + '/arrival', { unwanted: 'x'.repeat(9000) }, trip.rev, 413)
  await actor.write(base + '/arrival', { arrival: { time: '25:61' } }, trip.rev, 422)
  await actor.write(
    '/assist/draft',
    { task: 'setup', turn: randomUUID(), note: 'I land at 19:00', excerpts: [] },
    undefined,
    503,
  )
  assert.equal((await actor.get(base)).trip.rev, trip.rev)
})

test('invitation throttling leaves the existing trip intact', async () => {
  const owner = user()
  await owner.register()
  let { trip } = await owner.practice()
  const base = path(trip)
  // Keep this test inside a single request window even on a minute boundary.
  const span = 10 * MINUTE
  service.advance(span - (service.clock() % span) + 1000)
  for (let n = 0; n < 15; n++) trip = (await owner.write(base + '/invite', { consent: true }, trip.rev)).trip
  await owner.write(base + '/invite', { consent: true }, trip.rev, 429)
  assert.equal((await owner.get(base)).trip.rev, trip.rev)
  service.advance(span)
  await owner.write(base + '/invite', { consent: true }, trip.rev)
})
