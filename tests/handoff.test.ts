import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isAuthorized } from '@cedar-policy/cedar-wasm/nodejs'
import { practiceHandoff } from '../packages/domain/practice-handoff'

const schema = readFileSync(new URL('../apps/api/access.cedarschema', import.meta.url), 'utf8')
const policies = {
  staticPolicies: readFileSync(new URL('../apps/api/access.cedar', import.meta.url), 'utf8'),
}

function run() {
  return practiceHandoff((facts) => {
    const r = isAuthorized({ ...facts, policies, schema, validateRequest: true })
    if (r.type !== 'success') throw Error('Invalid practice request')
    assert.deepEqual(r.response.diagnostics.errors, [])
    return r.response.decision === 'allow'
  })
}

test('Cedar lets the companion read but blocks reporting on a changed deadline until accepted', () => {
  const move = run()
  const accepted = move('start')
  assert.equal(accepted.left, '12 minutes left')
  assert.equal(accepted.canReport, true)
  assert.equal(accepted.ownerCanReport, false)
  assert.deepEqual(move('17:00'), accepted)
  const now = move('16:55')
  assert.equal(now.canRead, true)
  assert.equal(now.left, '4 minutes left')
  assert.equal(now.canReport, false)
  assert.equal(now.canAccept, true)
  assert.equal(now.accepted, '17:00')
  assert.equal(now.acceptedRevision, accepted.revision)
  assert.ok(now.revision > accepted.revision)
  assert.deepEqual(move('record'), now)
  const renewed = move('accept')
  assert.equal(renewed.accepted, '16:55')
  assert.equal(renewed.acceptedRevision, renewed.revision)
  assert.equal(renewed.canReport, true)
  assert.equal(renewed.ownerCanReport, false)
  const done = move('record')
  assert.equal(done.recorded, true)
  assert.equal(done.canReport, false)
  assert.deepEqual(move('record'), done)
  assert.deepEqual(move('start'), accepted)
})

test('extending or restoring a cutoff still requires a fresh decision', () => {
  const move = run()
  const later = move('17:10')
  assert.equal(later.left, '19 minutes left')
  assert.equal(later.canReport, false)
  const back = move('17:00')
  assert.equal(back.accepted, back.cutoff)
  assert.notEqual(back.acceptedRevision, back.revision)
  assert.equal(back.canReport, false)
  assert.equal(move('accept').canReport, true)
  assert.equal(move('16:55').canReport, false)
})

test('an unavailable policy engine cannot create a practice assignment', () => {
  assert.throws(() => practiceHandoff(() => false)('start'), /assignment unavailable/)
})
