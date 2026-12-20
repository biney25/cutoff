import { spawnSync } from 'node:child_process'
import { devNull } from 'node:os'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isAuthorized, validate, type EntityJson } from '@cedar-policy/cedar-wasm/nodejs'
import { avpBundle, avpDecision, avpInput, namespacedRequest, NAMESPACE } from '../apps/api/avp'
import type { TripRequest } from '../apps/api/policy'

const policies = readFileSync(new URL('../apps/api/access.cedar', import.meta.url), 'utf8')
const schema = readFileSync(new URL('../apps/api/access.cedarschema', import.meta.url), 'utf8')
const bundle = avpBundle()

test('Verified Permissions bundle keeps every rule, in one non-empty namespace, and validates strictly', () => {
  assert.deepEqual(Object.keys(bundle.schema), [NAMESPACE])
  assert.equal(bundle.policies.length, 14)
  for (const p of bundle.policies) assert.doesNotMatch(p, /(?<!Cutoff::)\b(?:Action|Trip|User)::"/)
  const result = validate({
    schema: bundle.schema as never,
    policies: { staticPolicies: bundle.policies.join('\n') },
  })
  assert.equal(result.type, 'success')
  assert.deepEqual(result.type === 'success' && result.validationErrors, [])
})

// Deterministic pseudo-random trip states, covering every action and optional attribute.
function* states(count: number): Generator<TripRequest> {
  let seed = 20261219
  const next = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
  const pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)]
  const users = ['u1', 'u2', 'u3']
  const phases = ['', 'open', 'passed']
  const tripActions = [
    'view',
    'edit',
    'step',
    'invite',
    'depart',
    'join',
    'assign',
    'take',
    'acknowledge',
    'report',
    'follow',
  ] as const
  const user = (id: string) => ({ type: 'User', id })
  const entity = (id: string): EntityJson => ({ uid: user(id), attrs: {}, parents: [] })
  for (let i = 0; i < count; i++) {
    const actor = pick(users)
    if (next() < 0.15) {
      const target = pick(users)
      yield {
        principal: user(actor),
        action: { type: 'Action', id: pick(['account', 'create', 'credentials']) },
        resource: user(target),
        entities: [...new Set([actor, target])].map(entity),
        context: { fresh: next() < 0.5, space: next() < 0.5 },
      }
      continue
    }
    const maybe = (key: string, p = 0.6) => (next() < p ? { [key]: { __entity: user(pick(users)) } } : {})
    const revision = Math.floor(next() * 3)
    yield {
      principal: user(actor),
      action: { type: 'Action', id: pick(tripActions) },
      resource: { type: 'Trip', id: 't1' },
      entities: [
        ...users.map(entity),
        {
          uid: { type: 'Trip', id: 't1' },
          parents: [],
          attrs: {
            owner: { __entity: user(pick(users)) },
            ...maybe('companion'),
            ...maybe('holder'),
            ...maybe('reporter'),
            ...maybe('ackHolder'),
            practice: next() < 0.5,
            active: next() < 0.8,
            actionOpen: next() < 0.7,
            revision,
            ackRevision: next() < 0.6 ? revision : Math.floor(next() * 4) - 1,
            ackPhase: pick(phases),
            phase: pick(phases),
            sameTerms: next() < 0.7,
          },
        },
      ],
      context: {
        slotValid: next() < 0.5,
        outcomeValid: next() < 0.8,
        attemptedRevision: next() < 0.7 ? revision : Math.floor(next() * 3),
        attemptedPhase: pick(phases),
      },
    }
  }
}
const decide = (call: TripRequest, policySet: string, schemaDef: unknown) => {
  const r = isAuthorized({
    ...call,
    schema: schemaDef as never,
    policies: { staticPolicies: policySet },
    validateRequest: true,
  })
  assert.equal(r.type, 'success')
  assert.deepEqual(r.type === 'success' && r.response.diagnostics.errors, [])
  return r.type === 'success' && r.response.decision
}

test('namespaced rules decide exactly like the local rules across 4000 trip states', () => {
  const tally = { allow: 0, deny: 0 }
  for (const call of states(4000)) {
    const local = decide(call, policies, schema)
    const aws = decide(namespacedRequest(call), bundle.policies.join('\n'), bundle.schema)
    assert.equal(aws, local, JSON.stringify(call))
    tally[local as 'allow' | 'deny']++
  }
  // Both outcomes occur often enough for the comparison to mean something.
  assert.ok(tally.allow > 200 && tally.deny > 200, JSON.stringify(tally))
})

test('the AWS request carries the same facts in Verified Permissions form', () => {
  const call = [...states(20)].find((c) => (c.resource as { type: string }).type === 'Trip')!
  const input = avpInput('PSEXAMPLE', call)
  assert.equal(input.policyStoreId, 'PSEXAMPLE')
  assert.equal(input.principal!.entityType, 'Cutoff::User')
  assert.equal(input.action!.actionType, 'Cutoff::Action')
  assert.equal(input.resource!.entityType, 'Cutoff::Trip')
  assert.equal(input.entities!.entityList!.length, call.entities.length)
  const local = (call.entities as EntityJson[]).find((e) => (e.uid as { type: string }).type === 'Trip')!
  const sent = input.entities!.entityList!.find((e) => e.identifier!.entityType === 'Cutoff::Trip')!
  const owner = (local.attrs as { owner: { __entity: { id: string } } }).owner.__entity.id
  assert.deepEqual(sent.attributes!.owner, {
    entityIdentifier: { entityType: 'Cutoff::User', entityId: owner },
  })
  assert.deepEqual(sent.attributes!.revision, { long: (local.attrs as { revision: number }).revision })
  assert.deepEqual(Object.keys(input.context!.contextMap!).sort(), Object.keys(call.context as object).sort())
})

test('the preview stays optional and never throws when AWS is unreachable', async () => {
  const [call] = states(1)
  const saved = { ...process.env }
  try {
    delete process.env.CUTOFF_AVP_STORE
    assert.equal(await avpDecision(call), null)
    Object.assign(process.env, {
      CUTOFF_AVP_STORE: 'PSEXAMPLEabcdefg111111',
      AWS_REGION: 'ap-south-1',
      AWS_ACCESS_KEY_ID: 'AKIDEXAMPLE',
      AWS_SECRET_ACCESS_KEY: 'example-secret',
      AWS_ENDPOINT_URL: 'http://127.0.0.1:9',
    })
    assert.deepEqual(await avpDecision(call, 2000), {
      decision: 'unavailable',
      engine: 'Amazon Verified Permissions',
    })
  } finally {
    process.env = saved
  }
})

test('policy setup previews by default and never replaces an existing store', () => {
  const run = (...flags: string[]) =>
    spawnSync(process.execPath, ['--import', 'tsx', 'scripts/avp-setup.ts', ...flags], {
      encoding: 'utf8',
      timeout: 15000,
      env: {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        TEMP: process.env.TEMP,
        TMP: process.env.TMP,
        AWS_REGION: 'ap-south-1',
        AWS_EC2_METADATA_DISABLED: 'true',
        AWS_ENDPOINT_URL: 'http://127.0.0.1:9',
        AWS_CONFIG_FILE: devNull,
        AWS_SHARED_CREDENTIALS_FILE: devNull,
        CUTOFF_AVP_STORE: 'PSEXAMPLE',
      },
    })
  for (const flags of [[], ['--dry-run']]) {
    const preview = run(...flags)
    assert.equal(preview.status, 0, preview.stderr)
    assert.match(preview.stdout, /14 policies in namespace Cutoff\. No AWS call was made\./)
  }
  for (const flags of [['--dryrun'], ['--dry-run', '--apply']]) {
    const invalid = run(...flags)
    assert.equal(invalid.status, 1)
    assert.match(invalid.stderr, /No AWS call was made/)
  }
  const existing = run('--apply')
  assert.equal(existing.status, 1)
  assert.match(existing.stderr, /No policies were changed/)
})
