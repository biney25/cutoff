import type { Moment, Phase } from './time'

export const VERSION = '1.0.0'
export const categories = ['transfer', 'stay', 'activity', 'other'] as const
export const pickupTypes = ['fixed', 'adjusts', 'unclear', 'na'] as const
export const conditions = ['applies', 'unsure', 'excluded'] as const
export const operators = ['before', 'by', 'more', 'least'] as const
export const actions = ['change', 'notify', 'check'] as const
export const reasons = [
  'missing',
  'unclear',
  'conflict',
  'unsupported',
  'condition',
  'unchecked',
  'none',
] as const
export const outcomes = ['requested', 'notified', 'checked', 'declined'] as const
export type Role = 'owner' | 'companion'
export type Actor = Role | 'former' | 'example'
export type Category = (typeof categories)[number]
export type Op = (typeof operators)[number]
export type Doing = (typeof actions)[number]
export type Reason = (typeof reasons)[number]
export type Outcome = (typeof outcomes)[number]

export type Rule = {
  doing: Doing
  trigger: 'late' | 'always'
  op: Op
  lead: number | null
  at: Moment
  quote: string
  unusual: boolean
}
export type Terms = {
  label: string
  type: Category
  source: string
  pickup: (typeof pickupTypes)[number]
  condition: (typeof conditions)[number]
  minutes: number | null
  route: string
  independent: boolean
  required: Moment | null
  requiredQuote: string
  rule: Rule | null
  reason: Reason
}
export type Review = { by: Actor; at: number }
export type TaskKind = Doing | 'conditional' | 'options'
export type Obligation = { version: number; kind: TaskKind; phase: Phase; cutoff: number; inclusive: boolean }
export type Acceptance = Obligation & { by: Actor; at: number; practiceAt?: number }
export type Report = Acceptance & { outcome: Outcome; closed: boolean; ref: string }
export type Work = {
  version: number
  episode: number
  holder: Role | null
  accepted?: Acceptance
  previous?: Acceptance
  report?: Report
  priorReport?: Report
}
export type Booking = Terms & {
  id: string
  requirementReview?: Review
  ruleReview?: Review
  work: Work
}
export type Itinerary = {
  title: string
  place: string
  cause: string
  arrival: Moment | null
  baseline: Moment | null
  bookings: Booking[]
}
export type Mode = 'sample' | 'check' | 'practice' | 'saved'
export type TripEvent = {
  id: string
  rev: number
  at: number
  practiceAt?: number
  by: Actor
  event: string
  booking?: string
  from?: string
  to?: string
  invalidated?: number
  ref: string
}
export type Trip = Itinerary & {
  id: string
  rev: number
  arrival: Moment
  baseline: Moment
  practice: number | null
  shared: boolean
  inviteUntil?: number
  expires: number
  updated: number
  events: TripEvent[]
}
export type Snapshot = { trip: Trip; role: Role; now: number; version: string }
export type Group = 'timed' | 'passed' | 'unknown' | 'fits' | 'reported'
export type Decision = {
  b: Booking
  group: Group
  headline: string
  why: string
  question: string
  ready?: Moment
  margin?: number
  obligation?: Obligation
  tie?: boolean
  adjusted?: boolean
}
export type Summary = {
  id: string
  rev: number
  title: string
  role: Role
  practice: boolean
  arrival: Moment
  updated: number
  next?: string
  cutoff?: Moment
  inclusive?: boolean
  holder?: Role | null
  review?: boolean
  shared: boolean
}
export const newWork = (): Work => ({ version: 1, episode: 0, holder: null })
export const newTerms = (): Terms => ({
  type: 'transfer',
  label: 'Airport pickup',
  pickup: 'unclear',
  condition: 'unsure',
  source: '',
  required: null,
  requiredQuote: '',
  minutes: null,
  route: '',
  independent: false,
  rule: null,
  reason: 'missing',
})
export const unknownTrip = (): Itinerary => ({
  title: '',
  place: '',
  cause: '',
  arrival: null,
  baseline: null,
  bookings: [],
})
export const termsOf = (b: Terms): Terms => ({
  type: b.type,
  label: b.label,
  source: b.source,
  pickup: b.pickup,
  condition: b.condition,
  required: b.required,
  requiredQuote: b.requiredQuote,
  minutes: b.minutes,
  route: b.route,
  independent: b.independent,
  rule: b.rule,
  reason: b.reason,
})
export const roleName = (who: Actor | null | undefined, me?: Role) =>
  who === null || !who
    ? 'Unassigned'
    : { owner: 'Owner', companion: 'Companion', former: 'Former companion', example: 'Example' }[who] +
      (who === me ? ' (you)' : '')
export const outcomeText: Record<Outcome, string> = {
  requested: 'I requested a change',
  notified: 'I sent notice',
  checked: 'I checked directly',
  declined: 'No further action chosen',
}
export function termsEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  const entries = Object.entries(a)
  return (
    entries.length === Object.keys(b).length &&
    entries.every(([k, v]) => Object.hasOwn(b, k) && termsEqual(v, (b as Record<string, unknown>)[k]))
  )
}
