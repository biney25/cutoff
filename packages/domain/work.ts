import { decide, acknowledged } from './decide'
import type { Actor, Booking, Decision, Outcome, Role, Terms, Work } from './types'
import { newWork, termsEqual } from './types'
import type { Moment } from './time'

// Only reviewed terms cross this boundary. The actor and times come from the trusted caller.
export function checked(terms: Terms, id: string, by: Actor, at: number, prev?: Booking): Booking {
  const req = [terms.source, terms.required, terms.requiredQuote, terms.pickup, terms.condition, terms.type]
  const sameReq =
    prev &&
    termsEqual(req, [prev.source, prev.required, prev.requiredQuote, prev.pickup, prev.condition, prev.type])
  const sameRule =
    prev && termsEqual([terms.source, terms.rule, terms.type], [prev.source, prev.rule, prev.type])
  return {
    ...terms,
    id,
    work: prev?.work ?? newWork(),
    requirementReview:
      terms.required || ['fixed', 'adjusts'].includes(terms.pickup)
        ? sameReq
          ? prev.requirementReview
          : { by, at }
        : undefined,
    ruleReview: terms.rule ? (sameRule ? prev.ruleReview : { by, at }) : undefined,
  }
}
export function initialize(b: Booking, arrival: Moment | null, now: number): Booking {
  return { ...b, work: { ...newWork(), episode: decide(b, arrival, now).obligation ? 1 : 0 } }
}
function signature(b: Booking, d: Decision) {
  return [
    b.type,
    b.source,
    b.required,
    b.requiredQuote,
    b.rule,
    b.pickup,
    b.condition,
    b.independent,
    d.obligation?.kind,
    d.obligation?.phase,
  ]
}
function withoutReports(b: Booking) {
  return { ...b, work: { ...b.work, report: undefined, priorReport: undefined } }
}
export function transition(
  before: Booking,
  after: Booking,
  origin: Moment | null,
  candidate: Moment | null,
  now: number,
): Booking {
  const old = decide(withoutReports(before), origin, now)
  const next = decide(withoutReports(after), candidate, now)
  const w = before.work
  if (termsEqual(signature(before, old), signature(after, next))) return { ...after, work: w }
  const task = !!next.obligation
  const continues = task && !!old.obligation
  const work: Work = {
    version: w.version + 1,
    episode: w.episode + Number(task && !continues),
    holder: continues ? w.holder : null,
    previous: w.accepted ?? w.previous,
    priorReport: w.priorReport,
  }
  if (w.report) {
    const contacted = ['requested', 'notified'].includes(w.report.outcome)
    if (task && contacted) work.priorReport = w.report
    else if (!task) work.report = w.report
  }
  return { ...after, work }
}

export function assign(w: Work, target: Role | null): Work {
  if (w.holder === target) return w
  return {
    ...w,
    holder: target,
    version: w.version + 1,
    previous: w.accepted ?? w.previous,
    accepted: undefined,
  }
}
export function accept(d: Decision, by: Role, at: number, practiceAt?: number, claim = false): Work {
  const w = d.b.work
  if (!d.obligation || (claim ? w.holder !== null || by !== 'owner' : w.holder !== by))
    throw Error('No current assignment')
  if (acknowledged(d)) return w
  const next = claim ? assign(w, by) : w
  return {
    ...next,
    accepted: { ...d.obligation, version: next.version, by, at, practiceAt },
    previous: next.accepted ?? next.previous,
  }
}
export const allowedOutcomes = (d: Decision): Outcome[] => {
  if (!d.obligation) return []
  const active = d.obligation.phase === 'open'
  const kind = d.obligation.kind
  const doing = kind === 'conditional' ? d.b.rule?.doing : kind
  return [
    ...(active && doing === 'change'
      ? ['requested' as const]
      : active && doing === 'notify'
        ? ['notified' as const]
        : []),
    'checked',
    'declined',
  ]
}
export function report(
  d: Decision,
  by: Role,
  at: number,
  outcome: Outcome,
  ref: string,
  practiceAt?: number,
): Work {
  if (!d.obligation || !acknowledged(d) || d.b.work.holder !== by || !allowedOutcomes(d).includes(outcome))
    throw Error('Not acknowledged')
  return {
    ...d.b.work,
    version: d.b.work.version + 1,
    report: { ...d.obligation, by, at, practiceAt, outcome, ref, closed: false },
  }
}
export function follow(w: Work, closed: boolean): Work {
  if (!w.report || w.report.closed === closed) return w
  return { ...w, version: w.version + 1, report: { ...w.report, closed } }
}
export function reopen(w: Work): Work {
  if (!w.report && !w.priorReport) return w
  return {
    ...w,
    version: w.version + 1,
    previous: w.accepted ?? w.previous,
    accepted: undefined,
    report: undefined,
    priorReport: w.report ? w.priorReport : undefined,
  }
}
export function removeCompanion(b: Booking): Booking {
  const former = <T extends { by: Actor }>(entry?: T) =>
    entry?.by === 'companion' ? { ...entry, by: 'former' as const } : entry
  const w = b.work.holder === 'companion' ? assign(b.work, null) : b.work
  return {
    ...b,
    work: {
      ...w,
      accepted: former(w.accepted),
      previous: former(w.previous),
      report: former(w.report),
      priorReport: former(w.priorReport),
    },
  }
}
