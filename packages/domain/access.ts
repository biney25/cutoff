import type { AuthorizationCall, EntityJson } from '@cedar-policy/cedar-wasm/web'
import { sameObligation } from './decide'
import type { Actor, Decision, Obligation, Role, Trip } from './types'

type Person = { type: 'User'; id: string }
export type Members = Partial<Record<Role, string>>
export const user = (id: string): Person => ({ type: 'User', id })
export const entity = (id: string): EntityJson => ({ uid: user(id), attrs: {}, parents: [] })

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
export type AccessOptions = {
  decision?: Decision
  attempt?: Obligation
  slotValid?: boolean
  outcomeValid?: boolean
}
export type TripRequest = Omit<AuthorizationCall, 'schema' | 'policies' | 'validateRequest'>

// Build facts only. The server supplies identities and persisted data for real trips.
// The browser practice worker calls this with its own fictional, in-memory pair.
export function accessRequest(
  actor: string,
  task: Permission,
  trip: Pick<Trip, 'id' | 'practice' | 'expires'>,
  members: Members & { owner: string },
  now: number,
  options: AccessOptions = {},
): TripRequest {
  const { decision: d, attempt, slotValid = false, outcomeValid = true } = options
  const w = d?.b.work
  const ack = w?.accepted
  const rel = (key: string, role?: Actor | null) => {
    const id = (role === 'owner' || role === 'companion') && members[role]
    return id ? { [key]: { __entity: user(id) } } : {}
  }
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
