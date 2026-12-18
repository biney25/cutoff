import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import {
  getCedarVersion,
  isAuthorized,
  validate,
  type AuthorizationCall,
  type EntityJson,
} from '@cedar-policy/cedar-wasm/nodejs'
import { sameObligation } from '../../packages/domain/decide'
import type { Actor, Decision, Obligation, Role, Trip } from '../../packages/domain/types'
import { unavailable } from './errors'

const policies = { staticPolicies: readFileSync(new URL('./access.cedar', import.meta.url), 'utf8') }
const schema = readFileSync(new URL('./access.cedarschema', import.meta.url), 'utf8')
export const engine = 'Cedar ' + getCedarVersion()
export const bundleId = createHash('sha256')
  .update(schema + policies.staticPolicies)
  .digest('hex')
  .slice(0, 12)
export function validateBundle(source = policies.staticPolicies) {
  if (!source.trim()) throw unavailable()
  const result = validate({ schema, policies: { staticPolicies: source } })
  if (result.type === 'failure' || result.validationErrors.length) throw unavailable()
}
type Person = { type: 'User'; id: string }
export type Members = Partial<Record<Role, string>>
const user = (id: string): Person => ({ type: 'User', id })
const entity = (id: string): EntityJson => ({ uid: user(id), attrs: {}, parents: [] })
function evaluate(params: Omit<AuthorizationCall, 'schema' | 'policies' | 'validateRequest'>) {
  const result = isAuthorized({ ...params, schema, policies, validateRequest: true })
  if (result.type !== 'success' || result.response.diagnostics.errors.length) throw unavailable()
  return result.response.decision === 'allow'
}
export function personal(
  actor: string,
  task: 'account' | 'create' | 'credentials',
  fresh = false,
  space = false,
  target = actor,
) {
  return evaluate({
    principal: user(actor),
    action: { type: 'Action', id: task },
    resource: user(target),
    entities: [entity(actor)],
    context: { fresh, space },
  })
}
export type Permission =
  | 'view'
  | 'edit'
  | 'invite'
  | 'step'
  | 'join'
  | 'depart'
  | 'take'
  | 'acknowledge'
  | 'assign'
  | 'report'
  | 'follow'
type Options = { decision?: Decision; attempt?: Obligation; slotValid?: boolean; outcomeValid?: boolean }
export function may(
  actor: string,
  task: Permission,
  trip: Trip,
  members: Members,
  now: number,
  options: Options = {},
) {
  return evaluate(tripRequest(actor, task, trip, members, now, options))
}
export type TripRequest = Omit<AuthorizationCall, 'schema' | 'policies' | 'validateRequest'>
// The exact request that local Cedar evaluates. The optional Verified Permissions
// preview sends the same request, so both engines judge identical facts.
export function tripRequest(
  actor: string,
  task: Permission,
  trip: Trip,
  members: Members,
  now: number,
  options: Options = {},
): TripRequest {
  const { decision: d, attempt, slotValid = false, outcomeValid = true } = options
  const w = d?.b.work
  const ack = w?.accepted
  const rel = (key: string, role?: Actor | null) => {
    const id = (role === 'owner' || role === 'companion') && members[role]
    return id ? { [key]: { __entity: user(id) } } : {}
  }
  if (!members.owner) throw unavailable()
  const resource = { type: 'Trip', id: trip.id }
  return {
    principal: user(actor),
    action: { type: 'Action', id: task },
    resource,
    entities: [
      ...[...new Set([actor, ...Object.values(members)])].map(entity),
      {
        uid: resource,
        parents: [],
        attrs: {
          ...rel('owner', 'owner'),
          ...rel('companion', 'companion'),
          ...rel('holder', w?.holder),
          ...rel('reporter', (w?.report ?? w?.priorReport)?.by),
          ...rel('ackHolder', ack?.by),
          practice: trip.practice !== null,
          active: trip.expires > now,
          actionOpen: !!d?.obligation,
          revision: w?.version ?? 0,
          ackRevision: ack?.version ?? -1,
          ackPhase: ack?.phase ?? '',
          phase: d?.obligation?.phase ?? '',
          sameTerms: sameObligation(ack, d?.obligation),
        },
      },
    ],
    context: {
      slotValid,
      outcomeValid,
      attemptedRevision: attempt?.version ?? w?.version ?? 0,
      attemptedPhase: attempt?.phase ?? d?.obligation?.phase ?? '',
    },
  }
}
