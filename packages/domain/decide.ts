import { describe, local, MINUTE, phaseAt, shortDate } from './time'
import type { Moment } from './time'
import type { Booking, Decision, Group, Itinerary, Obligation, Op, Role, TaskKind, Terms } from './types'

export const relative = (op: Op) => op === 'more' || op === 'least'
export const inclusive = (op: Op) => op === 'by' || op === 'least'
export const operator = (op: Op) => (inclusive(op) ? 'by' : 'before')
export const intent = (doing: TaskKind, b: Terms) =>
  ({
    notify: 'Notify the property',
    change: b.type === 'transfer' ? 'Request a pickup change' : 'Request a change',
    check: 'Check with the provider',
    conditional: 'Check whether you need to act',
    options: 'Check remaining options',
  })[doing]
export const relativeLabel = (op: Op) => (op === 'least' ? 'At least' : 'More than')
export const deadline = (b: Terms) => (b.rule ? `${operator(b.rule.op)} ${b.rule.at.time}` : '')
export const nextAction = (d: Decision) => d.headline + (d.group === 'timed' ? ' ' + deadline(d.b) : '')
export const reportTitle = (b: Booking) =>
  b.work.report?.closed
    ? 'Follow-up finished'
    : ['requested', 'notified'].includes(b.work.report?.outcome ?? '')
      ? 'Waiting for reply'
      : 'Action reported'
export function sameObligation(a?: Obligation, b?: Obligation) {
  return !!(
    a &&
    b &&
    a.version === b.version &&
    a.kind === b.kind &&
    a.phase === b.phase &&
    a.cutoff === b.cutoff &&
    a.inclusive === b.inclusive
  )
}
export const acknowledged = (d: Decision) =>
  !!d.b.work.holder &&
  d.b.work.accepted?.by === d.b.work.holder &&
  sameObligation(d.b.work.accepted, d.obligation)
export const canCompose = (d: Decision, shared: boolean, role: Role) => {
  if (d.b.work.report) return false
  if (!shared) return role === 'owner'
  if (!d.obligation) return role === 'owner'
  return d.b.work.holder === role && acknowledged(d)
}

function uncertainty(b: Booking) {
  if (b.reason === 'conflict') return 'Two clauses disagree. Which terms apply to this booking?'
  if (b.reason === 'unsupported') return 'What is the exact deadline and time zone for requesting a change?'
  if (!b.source) return 'What are the terms for a change or a late arrival?'
  if (b.type === 'transfer' && b.pickup === 'adjusts' && b.condition === 'unsure')
    return 'Does the provider have your flight details, and does the adjustment apply?'
  if (b.type === 'transfer' && b.pickup !== 'fixed')
    return 'Does this pickup adjust to the flight, or do I need to request a change?'
  if (b.type === 'stay' && !b.required)
    return 'What is the latest I can arrive, and when must I tell you if I’ll be late?'
  if (b.type === 'activity') return 'How late can I change this booking, and which time zone applies?'
  return 'When do I need to request a change, and which time zone applies?'
}

export function decide(b: Booking, arrival: Moment | null, now: number): Decision {
  const { required, rule, work } = b
  const adjusted = b.type === 'transfer' && b.pickup === 'adjusts' && b.condition === 'applies'
  const uncertainPickup = b.type === 'transfer' && b.pickup !== 'fixed' && !adjusted
  const result: Decision = {
    b,
    group: 'unknown',
    headline: 'Check the terms',
    question: uncertainty(b),
    why: 'No checked deadline for this booking.',
    adjusted,
  }
  if (adjusted) {
    result.headline = 'Check adjusted pickup'
    result.why = 'This ride follows your flight. The printed pickup time no longer tells you when to meet.'
    result.question = 'Could you confirm the adjusted pickup time and meeting point for my delayed flight?'
  } else if (uncertainPickup) {
    result.headline = 'Check how pickup works'
    result.why =
      b.pickup === 'adjusts'
        ? 'The condition for a flight adjustment isn’t confirmed.'
        : 'Flight tracking alone doesn’t confirm an adjusted pickup.'
  } else if (!required) {
    result.why =
      b.type === 'activity'
        ? 'A start time alone gives no change deadline.'
        : b.type === 'stay'
          ? 'Check-in opening time alone gives no latest arrival.'
          : 'The latest arrival hasn’t been checked.'
  } else if (!arrival) result.why = 'Add a confirmed arrival estimate to check timing.'
  else if (b.minutes === null) result.why = 'Time from arrival to this booking is still unknown.'
  else if (!b.independent)
    result.why = 'This estimate depends on another booking. Check a separate way to get there.'
  else {
    result.ready = local(arrival.ms + b.minutes * MINUTE, required.zone)
    result.margin = (required.ms - result.ready.ms) / MINUTE
    const noun = b.type === 'transfer' ? 'Ready' : 'Arrival'
    result.why = `${noun} about ${describe(result.ready.ms, arrival, required.zone)} · ${b.type === 'transfer' ? 'pickup' : 'due'} ${describe(required.ms, arrival, required.zone)}`
  }
  if (work.report)
    return {
      ...result,
      group: 'reported',
      headline: reportTitle(b),
      why: 'Traveler report only. Provider status unknown.',
    }
  const fits = result.margin !== undefined && result.margin >= 0
  const active = rule && (rule.trigger === 'always' || (!fits && !adjusted))
  if (active && rule) {
    const isInclusive = inclusive(rule.op)
    const phase = phaseAt(rule.at.ms, now, isInclusive)
    const conditional = rule.trigger === 'late' && result.margin === undefined
    const kind: TaskKind =
      phase === 'passed' ? 'options' : work.priorReport ? 'check' : conditional ? 'conditional' : rule.doing
    result.obligation = { version: work.version, phase, kind, cutoff: rule.at.ms, inclusive: isInclusive }
    result.group = phase === 'passed' ? 'passed' : 'timed'
    result.headline = work.priorReport ? 'Check the reply first' : intent(kind, b)
    if (work.priorReport) result.why = 'A request was already reported. Check the reply before asking again.'
    if (rule.trigger === 'always' && !work.priorReport)
      result.why = 'The contact rule applies even if you arrive on time. ' + result.why
  } else if (fits) {
    result.group = 'fits'
    result.headline = 'Fits if the estimate holds'
  } else if (!adjusted && !uncertainPickup) {
    if (b.reason === 'conflict') result.why = 'The terms conflict. Check which clause governs the deadline.'
    else if (b.reason === 'unsupported')
      result.why = 'No exact action window can be derived from these words.'
    else if (result.margin !== undefined) result.why += ' · change deadline unknown'
  }
  return result
}

const priority: Record<Group, number> = { timed: 0, passed: 1, unknown: 2, fits: 3, reported: 4 }
function order(d: Decision) {
  switch (d.group) {
    case 'timed':
      return d.obligation!.cutoff
    case 'passed':
      return -d.obligation!.cutoff
    case 'reported':
      return -d.b.work.report!.at
    case 'fits':
      return d.b.required!.ms
    default:
      return 0
  }
}
export function rank(trip: Itinerary, now: number) {
  const list = trip.bookings
    .map((b) => decide(b, trip.arrival, now))
    .sort((a, b) => priority[a.group] - priority[b.group] || order(a) - order(b))
  for (const d of list)
    if (d.group === 'timed' && list.some((x) => x !== d && x.group === 'timed' && order(x) === order(d)))
      d.tie = true
  return list
}
export const difference = (d: Decision) =>
  d.margin == null
    ? ''
    : d.margin === 0
      ? 'Exactly on time'
      : `${Math.abs(d.margin)} min ${d.margin < 0 ? 'late' : 'spare'}`
export function draftMessage(d: Decision, short = false) {
  const { b, ready, obligation } = d
  const what = { transfer: 'pickup', stay: 'stay', activity: 'activity', other: 'booking' }[b.type]
  const prefix = short ? '' : 'My arrival is delayed. '
  const when = ready
    ? `around ${ready.time} on ${shortDate(ready.date)} (${ready.zone === 'Asia/Kolkata' ? 'India time' : ready.zone.replaceAll('_', ' ')})`
    : 'later than planned'
  if (b.work.priorReport || b.work.report)
    return 'I’m following up on my earlier message. Could you confirm the current arrangements and any next steps?'
  if (d.group === 'passed')
    return `${prefix}The contact window may have passed. What options are still available for my ${what}?`
  if (!obligation || obligation.kind === 'conditional')
    return d.question.startsWith('Does the provider')
      ? 'Do you have my flight details, and will the pickup adjust automatically?'
      : d.question
  if (obligation.kind === 'notify')
    return `${prefix}I expect to arrive ${when}. Could you confirm whether a late arrival is possible?`
  if (obligation.kind === 'change')
    return `${prefix}I expect to be ready ${when}. Could you move my ${b.required?.time ? b.required.time + ' ' : ''}${what} and confirm any change in ${b.type === 'transfer' ? 'fare' : 'cost'}?`
  return `${prefix}Could you confirm what I need to do about my ${what}?`
}
