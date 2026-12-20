import { accessRequest, type Permission, type TripRequest } from './access'
import { decide } from './decide'
import { delhi, practiceTerms, steps } from './practice'
import { DELHI, local, remaining } from './time'
import type { Booking, Role } from './types'
import { accept, assign, checked, initialize, report, transition } from './work'

export const exampleCutoffs = ['16:55', '17:00', '17:10'] as const
export type DemoCutoff = (typeof exampleCutoffs)[number]
export type PracticeMove = 'start' | 'accept' | 'record' | DemoCutoff

const people = { owner: 'practice-owner', companion: 'practice-companion' }
const trip = { id: 'practice-delhi', practice: 0, expires: delhi('23:59').ms }
const arrival = delhi('19:00')

function terms(time: DemoCutoff) {
  const base = practiceTerms()[0]
  const rule = base.rule!
  const quote = 'Request a pickup change before ' + time + '.'
  return {
    ...base,
    source: base.source.replace(rule.quote, quote),
    rule: { ...rule, quote, at: delhi(time) },
  }
}

// This fixture has no network, database, session or user inputs. The policy evaluator
// runs in the browser worker for practice, and in Node for parity checks.
export function practiceHandoff(authorize: (request: TripRequest) => boolean) {
  let at = steps[0]
  let pickup: Booking
  const decision = () => decide(pickup, arrival, at.ms)
  const may = (role: Role, task: Permission) =>
    authorize(accessRequest(people[role], task, trip, people, at.ms, { decision: decision() }))
  function start() {
    at = steps[0]
    pickup = initialize(checked(terms('17:00'), 'pickup', 'owner', at.ms), arrival, at.ms)
    if (!may('owner', 'assign')) throw Error('Practice assignment unavailable')
    pickup = { ...pickup, work: assign(pickup.work, 'companion') }
    if (!may('companion', 'acknowledge')) throw Error('Practice acceptance unavailable')
    pickup = { ...pickup, work: accept(decision(), 'companion', at.ms, at.ms) }
  }
  function view() {
    const { work, rule } = pickup
    const accepted = work.accepted ?? work.previous
    return {
      time: at.time,
      cutoff: rule!.at.time,
      quote: rule!.quote,
      left: remaining(rule!.at.ms, at.ms),
      accepted: accepted ? local(accepted.cutoff, DELHI).time : null,
      revision: work.version,
      acceptedRevision: accepted?.version ?? null,
      canRead: may('companion', 'view'),
      canAccept: may('companion', 'acknowledge') && !work.accepted,
      canReport: may('companion', 'report'),
      ownerCanReport: may('owner', 'report'),
      recorded: !!work.report,
    }
  }
  return (move: PracticeMove) => {
    if (!pickup || move === 'start') start()
    if (move !== 'start' && !pickup.work.report) {
      if (move === 'accept') {
        if (may('companion', 'acknowledge') && !pickup.work.accepted)
          pickup = { ...pickup, work: accept(decision(), 'companion', at.ms, at.ms) }
      } else if (move === 'record') {
        if (may('companion', 'report'))
          pickup = { ...pickup, work: report(decision(), 'companion', at.ms, 'requested', 'practice', at.ms) }
      } else if (exampleCutoffs.includes(move) && move !== pickup.rule!.at.time && may('owner', 'edit')) {
        at = steps[2]
        const corrected = checked(terms(move), pickup.id, 'owner', at.ms, pickup)
        pickup = transition(pickup, corrected, arrival, arrival, at.ms)
      }
    }
    return view()
  }
}

export type PracticeResult = ReturnType<ReturnType<typeof practiceHandoff>>
export type PracticeReply = { state: PracticeResult; engine: string } | { error: true }
