import { test } from 'node:test'
import assert from 'node:assert/strict'
import { choices, resolve, local, remaining, phaseAt, MINUTE } from '../packages/domain/time'
import { rank, decide, acknowledged, canCompose, deadline, draftMessage } from '../packages/domain/decide'
import { sample, steps, delhi, practiceTerms } from '../packages/domain/practice'
import { terms } from '../packages/contracts/input'
import {
  accept,
  assign,
  checked,
  transition,
  report,
  follow,
  reopen,
  removeCompanion,
} from '../packages/domain/work'
import { termsOf, type Trip } from '../packages/domain/types'
import { may, personal, validateBundle } from '../apps/api/policy'
import { looksPrivate, suggest, splitInput } from '../packages/domain/evidence'

const now = steps[0].ms
const arrival = delhi('19:00')
const original = sample().bookings[0]
const assigned = { ...original, work: assign(original.work, 'companion') }
const promised = { ...assigned, work: accept(decide(assigned, arrival, now), 'companion', now, steps[1].ms) }
const corrected = transition(
  promised,
  checked(practiceTerms(false, true)[0], original.id, 'owner', now, promised),
  arrival,
  arrival,
  steps[2].ms,
)
const decision = (b = promised) => decide(b, arrival, steps[2].ms)

test('three independent oracles for the fog delay', () => {
  assert.equal((arrival.ms - delhi('17:15').ms) / MINUTE, 105)
  assert.equal((arrival.ms - now) / MINUTE, 132)
  for (const [time, pickup, hotel, timed] of [
    ['17:15', 25, 185, 0],
    ['19:00', -80, 80, 1],
    ['20:45', -185, -25, 2],
  ] as const) {
    const list = rank(sample(time), now)
    assert.equal(list.find((d) => d.b.id === 'pickup')!.margin, pickup)
    assert.equal(list.find((d) => d.b.id === 'hotel')!.margin, hotel)
    assert.equal(list.filter((d) => d.group === 'timed').length, timed)
    assert.equal(list.find((d) => d.b.id === 'tour')!.group, 'unknown')
  }
  const [d] = rank(sample(), now)
  assert.equal(d.ready?.time, '19:20')
  assert.equal(deadline(d.b), 'before 17:00')
  assert.equal(remaining(d.obligation!.cutoff, now), '12 minutes left')
  assert.match(draftMessage(d), /19:20.*18:00/)
  assert.match(draftMessage(decide(d.b, arrival, delhi('17:00').ms)), /options/)
})
test('moving pickup, tracking, independent route and separate contact rules', () => {
  const moving = sample('19:00', true).bookings[0]
  assert.equal(decision(moving).adjusted, true)
  assert.equal(decision(moving).margin, undefined)
  assert.equal(decision({ ...moving, condition: 'unsure' }).obligation, undefined)
  assert.equal(decision({ ...moving, rule: { ...original.rule!, trigger: 'always' } }).group, 'timed')
  const alt = rank(sample('19:00', false, false), now)
  assert.equal(alt[1].obligation?.kind, 'conditional')
  assert.equal(alt[1].b.rule?.at.time, '18:30')
  assert.equal(decide(original, null, now).obligation?.kind, 'conditional')
  assert.equal(decision({ ...original, minutes: null }).margin, undefined)
  assert.equal(decide({ ...original, minutes: 0 }, delhi('18:00'), now).margin, 0)
  assert.equal(decide(original, delhi('17:40'), now).group, 'fits')
})
test('strict and inclusive boundaries use milliseconds, never rounded minutes', () => {
  assert.equal(phaseAt(now, now, false), 'passed')
  assert.equal(phaseAt(now, now, true), 'open')
  assert.equal(phaseAt(now, now + 1, true), 'passed')
  assert.equal(remaining(now, now - 1), 'Less than 1 min')
  assert.equal(remaining(now, now, true), 'Deadline now · check directly')
  assert.equal(remaining(now, now - 119999), '1 minute left')
  assert.equal(remaining(steps[3].ms, steps[2].ms), '4 minutes left')
  assert.equal(decide(corrected, arrival, steps[3].ms).obligation?.kind, 'options')
  for (const op of ['more', 'least'] as const) {
    const quote = `Request a change ${op === 'more' ? 'more than' : 'at least'} 60 minutes before pickup.`
    const rel = {
      ...original,
      source: original.requiredQuote + ' ' + quote,
      rule: { ...original.rule!, op, lead: 60, quote },
    }
    assert.ok(terms.safeParse(termsOf(rel)).success)
    assert.equal(decide(rel, arrival, delhi('17:00').ms).group, op === 'more' ? 'passed' : 'timed')
    assert.ok(!terms.safeParse(termsOf({ ...rel, required: delhi('17:59') })).success)
  }
})
test('ties are stable, passed windows stand apart, unknown stays visible', () => {
  const trip = sample('20:45')
  const last = trip.bookings[1]
  last.rule!.at = delhi('17:00')
  const list = rank(trip, now)
  assert.deepEqual(
    list.map((d) => d.b.id),
    ['pickup', 'hotel', 'tour'],
  )
  assert.ok(list[0].tie && list[1].tie)
  last.rule!.at = delhi('17:01')
  assert.deepEqual(
    rank(trip, delhi('17:00').ms).map((d) => d.group),
    ['timed', 'passed', 'unknown'],
  )
  assert.equal(rank(trip, delhi('19:50').ms)[0].b.id, 'hotel')
})
test('DST gap and fold, invalid date, explicit zone and midnight', () => {
  const us = { date: '2026-11-01', time: '01:30', zone: 'America/New_York' }
  const [first, last] = choices(us)
  assert.equal(last.ms - first.ms, 60 * MINUTE)
  assert.throws(() => resolve(us))
  assert.equal(resolve({ ...us, offset: '-05:00' }).ms, last.ms)
  assert.deepEqual(choices({ ...us, date: '2026-03-08', time: '02:30' }), [])
  assert.deepEqual(choices({ ...us, date: '2026-02-29' }), [])
  assert.deepEqual(choices({ ...us, zone: 'IST' }), [])
  assert.equal(local(delhi('23:45').ms + 20 * MINUTE, 'Asia/Kolkata').date, '2026-12-20')
  assert.equal(local(delhi('23:45').ms + 20 * MINUTE, 'Asia/Tokyo').time, '03:35')
})
test('reject identifiers, unsafe assumptions, manufactured or borrowed evidence', () => {
  for (const input of [
    'x@example.com',
    'PNR: ZX4171',
    '+1 202 555 0136',
    'confirm booking code 9RAB12',
    '1234567891234567',
  ])
    assert.ok(looksPrivate(input))
  assert.equal(looksPrivate('2026-12-19 landing at 19:00'), false)
  for (const b of [...practiceTerms(), ...practiceTerms(true)]) assert.ok(terms.safeParse(b).success)
  assert.equal(terms.safeParse({ ...termsOf(original), source: 'We track your flight.' }).success, false)
  assert.equal(
    terms.safeParse({ ...termsOf(original), rule: { ...original.rule!, at: delhi('18:00') } }).success,
    false,
  )
  assert.equal(
    terms.safeParse({ ...termsOf(original), required: { ...original.required!, ms: now } }).success,
    false,
  )
  assert.equal(suggest('Hotel check-in opens at 14:00.').requiredTime, '')
  assert.equal(suggest('Cab at 18:00. We track your flight.').pickup, 'unclear')
  assert.equal(suggest('Request pickup change before 17:00. Request change before 16:55.').reason, 'conflict')
  assert.equal(suggest('Do not call before 17:00.').actionTime, '')
  assert.equal(
    splitInput('Land at 19:00.\nCab at 18:00\nHotel room\nTour 09:00\nExtra ticket').leftover.length,
    1,
  )
})
test('acceptance survives a label or ETA change, never a changed clause, episode or trigger', () => {
  assert.equal(acknowledged(decision()), true)
  assert.equal(canCompose(decision(), true, 'owner'), false)
  assert.equal(canCompose(decision(), true, 'companion'), true)
  assert.equal(canCompose(decision(original), false, 'owner'), true)
  assert.equal(acknowledged(decision(corrected)), false)
  assert.equal(corrected.work.previous?.cutoff, delhi('17:00').ms)
  assert.equal(corrected.work.holder, 'companion')
  const label = transition(promised, { ...promised, label: 'Ride' }, arrival, delhi('20:00'), now)
  assert.equal(label.work, promised.work)
  const language = transition(
    promised,
    { ...promised, source: promised.source + ' Please confirm.' },
    arrival,
    arrival,
    now,
  )
  assert.equal(acknowledged(decision(language)), false)
  const fits = transition(promised, promised, arrival, delhi('17:15'), now)
  const returns = transition(fits, fits, delhi('17:15'), arrival, now)
  assert.equal(returns.work.holder, null)
  assert.equal(returns.work.episode, promised.work.episode + 1)
  const conditional = transition(promised, { ...promised, minutes: null }, arrival, arrival, now)
  assert.equal(conditional.work.holder, 'companion')
  assert.equal(acknowledged(decision(conditional)), false)
  assert.equal(acknowledged(decide(promised, arrival, delhi('17:00').ms)), false)
})
test('report, tracking, error correction and changed terms do not silently duplicate a request', () => {
  const sent = { ...promised, work: report(decision(), 'companion', now, 'requested', 'safe') }
  assert.equal(decision(sent).headline, 'Waiting for reply')
  assert.ok(follow(sent.work, true).report?.closed)
  assert.equal(reopen(sent.work).accepted, undefined)
  const edited = transition(sent, corrected, arrival, arrival, now)
  assert.equal(decision(edited).obligation?.kind, 'check')
  assert.match(draftMessage(decision(edited)), /following up/i)
  assert.equal(removeCompanion(sent).work.report?.by, 'former')
  assert.equal(removeCompanion(promised).work.holder, null)
  assert.throws(() => report(decision(corrected), 'companion', now, 'requested', 'ref'))
})
test('Cedar denies invalid inputs and old commitments and grants a fresh report', () => {
  validateBundle()
  assert.throws(() => validateBundle(''))
  assert.throws(() => validateBundle('permit(syntaxerror)'))
  const members = { owner: 'one', companion: 'two' }
  const trip = { ...sample(), id: 'practice', practice: 0, expires: now + 99999, shared: true } as Trip
  assert.equal(may('stranger', 'view', trip, members, now), false)
  assert.equal(may('one', 'view', trip, members, trip.expires), false)
  assert.equal(may('two', 'view', trip, members, now), true)
  assert.equal(may('two', 'edit', trip, members, now), false)
  assert.equal(may('one', 'step', { ...trip, practice: null }, members, now), false)
  assert.equal(may('one', 'step', trip, members, now), true)
  assert.equal(may('two', 'report', trip, members, now, { decision: decision() }), true)
  assert.equal(may('one', 'report', trip, members, now, { decision: decision() }), false)
  assert.equal(may('two', 'report', trip, members, now, { decision: decision(corrected) }), false)
  const renewed = { ...corrected, work: accept(decision(corrected), 'companion', now) }
  assert.equal(may('two', 'report', trip, members, now, { decision: decision(renewed) }), true)
  assert.equal(
    may('two', 'report', trip, members, now, { decision: decision(renewed), outcomeValid: false }),
    false,
  )
  assert.equal(personal('one', 'account', false, false, 'two'), false)
})
