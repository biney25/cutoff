import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import {
  getCedarVersion,
  isAuthorized,
  validate,
  type AuthorizationCall,
} from '@cedar-policy/cedar-wasm/nodejs'
import {
  accessRequest,
  entity,
  user,
  type AccessOptions as Options,
  type Members,
  type Permission,
  type TripRequest,
} from '../../packages/domain/access'
import type { Trip } from '../../packages/domain/types'
import { unavailable } from './errors'

export type { Members, Permission, TripRequest } from '../../packages/domain/access'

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
  if (!members.owner) throw unavailable()
  return accessRequest(actor, task, trip, { ...members, owner: members.owner }, now, options)
}
