import { test } from 'node:test'
import assert from 'node:assert/strict'
import { terms, create } from '../packages/contracts/input'
import {
  clean,
  distinctRules,
  estimate,
  looksPrivate,
  splitInput,
  suggest,
} from '../packages/domain/evidence'
import { practiceTerms, delhi } from '../packages/domain/practice'
import { routeFor } from '../apps/assist/muse'
import { validateAudio } from '../apps/assist/provider'
import { type DraftInput, draftInput } from '../packages/contracts/assist'
import { wav } from '../apps/web/voice'

const fixed = practiceTerms()[0],
  rule = fixed.rule!
const note = 'I land in Delhi at 19:00 on 19 Dec 2026.'
const transfer = 'Fixed pickup by 18:00. Request a pickup change before 17:00.'
const stay = 'Hotel check-in opens at 15:00. Arrive by 21:30. Notify us before 18:30 if arriving later.'
const tour = 'Tour starts at 09:00 on 20 Dec 2026.'
test('an unstructured paragraph preserves the actual clauses and separates multiple bookings', () => {
  assert.deepEqual(splitInput([note, transfer, stay, tour].join(' ')), {
    update: note,
    excerpts: [transfer, stay, tour],
    leftover: [],
  })
  assert.deepEqual(splitInput([note, transfer, stay, tour, 'Tuesday concert.'].join('\n')).leftover, [
    'Tuesday concert.',
  ])
  assert.equal(suggest(stay).requiredTime, '21:30')
  assert.equal(suggest(tour).requiredTime, '')
  assert.equal(estimate('I will land at seven').time, '')
  assert.equal(estimate('I will land at seven').ambiguous, true)
  assert.equal(estimate('I thought 18:00. Actually 20:45.').time, '20:45')
  // The superseded time follows "instead of", so it must never become the estimate.
  assert.equal(estimate('Landing at 7:30 pm instead of 5:15').time, '19:30')
  assert.equal(estimate('Now landing 19:00 instead of 17:15.').time, '19:00')
  assert.equal(estimate('Instead of 17:15, we now land at 19:00').time, '19:00')
  assert.equal(estimate('Landing 19:00 rather than 17:15').time, '19:00')
  assert.equal(estimate('Delayed. Instead, landing at 19:30').time, '19:30')
  // Fog delays trains by hours. Their updates use different verbs from flights.
  const pickupLines = 'Fixed pickup by 18:00. Request a pickup change before 17:00.'
  for (const [line, time] of [
    ['My train reaches New Delhi at 21:30 on 19 Dec 2026.', '21:30'],
    ['Rajdhani running 4 hours late, now arriving 23:15', '23:15'],
    ['Train late by 5 hours. Reaching Delhi at 22:00.', '22:00'],
  ]) {
    const split = splitInput(line + '\n' + pickupLines)
    assert.equal(split.update, line)
    assert.deepEqual(split.excerpts, [pickupLines])
    assert.equal(estimate(split.update).time, time)
  }
  // Hotel lines about late guests are terms, not the traveler's arrival.
  assert.equal(splitInput('Guests arriving after 22:00 must call the property.').update, '')
  assert.equal(splitInput(note + '\nIf you are running late, notify us before 20:00.').update, note)
  assert.equal(suggest('Fixed pickup by 18:00 at the railway station.').label, 'Station pickup')
  assert.equal(suggest(transfer).label, 'Airport pickup')
  assert.equal(estimate('दिल्ली में शाम सात बजे').time, '19:00')
  assert.equal(estimate('ETA 19:00 IST').zone, '')
  assert.equal(
    clean('  spaces  preserved   here.\r\n  Next line.  '),
    'spaces  preserved   here.\n  Next line.',
  )
})
test('no partial negated evidence, cross-date claims or unsupported notice may be checked', () => {
  const text = 'Do not request a change before 17:00.'
  const bad = { ...fixed, source: fixed.requiredQuote + ' ' + text }
  assert.ok(!terms.safeParse({ ...bad, rule: { ...rule, quote: 'request a change before 17:00.' } }).success)
  assert.ok(!terms.safeParse({ ...bad, rule: { ...rule, quote: text } }).success)
  assert.ok(!terms.safeParse({ ...fixed, rule: { ...rule, at: delhi('17:00', '2026-12-18') } }).success)
  const stay = practiceTerms()[1]
  assert.ok(!terms.safeParse({ ...stay, rule: { ...stay.rule, trigger: 'always' } }).success)
  for (const source of [
    'Change one day before pickup.',
    'Request at least one hour before pickup.',
    'Never call before 17:00.',
    'Change around 17:00.',
    'We monitor your flight before 18:00.',
    'Cab छह बजे है।',
    'Do not call unless we ask.',
    'Contact driver after 17:00.',
  ]) {
    const hint = suggest(source)
    assert.equal(hint.actionTime, '', source)
    assert.equal(hint.lead, null)
  }
  assert.equal(suggest('The ride automatically tracks your flight.').pickup, 'unclear')
  assert.equal(suggest('Pickup is not fixed.').pickup, 'unclear')
})
test('creation rejects model authority, source overflows and private identifiers', () => {
  const payload = {
    title: 'A winter trip',
    place: 'Delhi',
    cause: 'Fog',
    arrival: delhi('19:00'),
    baseline: delhi('17:15'),
    bookings: [fixed],
  }
  assert.ok(create.safeParse(payload).success)
  for (const extra of [
    { model: 'Muse' },
    { actor: 'owner' },
    { role: 'companion' },
    { send: true },
    { when: 1 },
    { events: [] },
    { bookings: [{ ...fixed, work: { holder: 'companion' } }] },
  ]) {
    assert.ok(!create.safeParse({ ...payload, ...extra }).success)
  }
  assert.ok(!terms.safeParse({ ...fixed, source: 'a'.repeat(501) }).success)
  assert.ok(!terms.safeParse({ ...fixed, label: 'unsafe\u0001' }).success)
  for (const text of [
    'phone +91 00000 00000',
    'someone@example.com',
    'PNR CODE78',
    'card number 0000000000000000',
  ])
    assert.ok(looksPrivate(text))
})
test('model routing is task-specific and the contract has no write target', () => {
  const base: DraftInput = { turn: crypto.randomUUID(), task: 'setup', note, excerpts: [] }
  assert.equal(routeFor(base), 'quick')
  assert.equal(routeFor({ ...base, excerpts: [transfer, stay] }), 'mixed')
  assert.equal(routeFor({ ...base, task: 'contrast', excerpts: [transfer, stay] }), 'contrast')
  for (const extra of [
    { trip: 'private' },
    { role: 'owner' },
    { tools: [] },
    { task: 'send' },
    { excerpts: [transfer, stay, tour, tour] },
    { note: 'redacted@example.org' },
  ])
    assert.equal(draftInput.safeParse({ ...base, ...extra }).success, false)
})
test('audio input permits only canonical non-silent 16k PCM and at most 20 seconds', async () => {
  const bytes = async (n: number, v: number) =>
    Buffer.from(await wav(new Int16Array(n).fill(v)).arrayBuffer())
  const ok = await bytes(320000, 200)
  validateAudio(ok)
  assert.equal(ok.length, 640044)
  const silence = await bytes(8000, 0)
  const tooLong = await bytes(320001, 100)
  const odd = Buffer.from(ok)
  odd.writeUInt32LE(24000, 24)
  for (const item of [silence, tooLong, odd, Buffer.from('hello'), ok.subarray(0, 5000)])
    assert.throws(() => validateAudio(item))
})

test('contrast compares the two change clauses, skipping pickup time and duplicates', () => {
  const earlier = 'Request a pickup change before 17:00.'
  const corrected = 'Request a pickup change before 16:55.'
  assert.deepEqual(distinctRules([transfer, earlier, corrected].join(' ')), [earlier, corrected])
  assert.deepEqual(distinctRules('Fixed pickup by 18:00.'), [])
})

test('station pickup terms stay separate from a train arrival on the same line', () => {
  const update = 'My train reaches Delhi at 19:00 on 22 Dec 2026'
  for (const join of ['. ', ', ', '; ', '\n']) {
    for (const pickup of ['Fixed station pickup', 'Railway station pickup', 'My station pickup']) {
      const terms = pickup + ' by 18:00. Request a pickup change before 17:00.'
      const result = splitInput(update + join + terms)
      assert.equal(estimate(result.update).time, '19:00', join + terms)
      assert.deepEqual(result.excerpts, [terms])
      const hint = suggest(terms)
      assert.equal(hint.label, 'Station pickup')
      assert.equal(hint.requiredTime, '18:00')
      assert.equal(hint.actionTime, '17:00')
    }
  }
})
