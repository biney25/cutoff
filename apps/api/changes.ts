import { randomUUID } from 'node:crypto'
import { commands, type Command, type Input } from '../../packages/contracts/input'
import {
  accept,
  allowedOutcomes,
  assign,
  checked,
  follow,
  initialize,
  removeCompanion,
  reopen,
  report,
  transition,
} from '../../packages/domain/work'
import { deadline, decide, sameObligation } from '../../packages/domain/decide'
import {
  outcomeText,
  roleName,
  termsEqual,
  termsOf,
  type Booking,
  type Role,
  type Trip,
  type TripEvent,
} from '../../packages/domain/types'
import { steps } from '../../packages/domain/practice'
import { shortDate, type Moment } from '../../packages/domain/time'
import { may, type Members, type Permission } from './policy'
import { conflict, denied, missing, Problem } from './errors'
import { secret } from './db'

type EventValues = Pick<TripEvent, 'event' | 'booking' | 'from' | 'to' | 'invalidated'>
export function append(t: Trip, role: Role, at: number, op: string, values: EventValues) {
  const event = {
    ...values,
    id: randomUUID(),
    rev: ++t.rev,
    at,
    practiceAt: t.practice === null ? undefined : steps[t.practice].ms,
    by: role,
    ref: op.slice(0, 8),
  }
  if (Buffer.byteLength(JSON.stringify(event)) > 512)
    throw new Problem(422, 'size', 'Please shorten the change.')
  t.updated = at
  t.events = [event, ...t.events.slice(0, 79)]
}
export const effective = (trip: Trip, now: number) => (trip.practice === null ? now : steps[trip.practice].ms)
const stamp = (t: Moment) => `${shortDate(t.date, true)} · ${t.time} UTC${t.offset}`
const timeOf = (b: Booking) =>
  b.rule
    ? `${deadline(b)} · ${shortDate(b.rule.at.date, true)} UTC${b.rule.at.offset}`
    : b.required
      ? 'Arrive by ' + stamp(b.required)
      : 'Not timed'
const reviewed = (b: Booking, now: number) => decide(b, null, now).b.work.accepted?.cutoff
export const permission: Record<Command, Permission> = {
  update: 'edit',
  delete: 'edit',
  add: 'edit',
  edit: 'edit',
  remove: 'edit',
  arrival: 'edit',
  step: 'step',
  invite: 'invite',
  revoke: 'invite',
  depart: 'depart',
  assign: 'assign',
  take: 'take',
  acknowledge: 'acknowledge',
  report: 'report',
  follow: 'follow',
  reopen: 'follow',
}
export type Change = { values?: EventValues; invite?: string; delete?: boolean; depart?: boolean }
export function apply(
  t: Trip,
  members: Members,
  role: Role,
  task: Command,
  raw: unknown,
  bookingId: string | undefined,
  now: number,
  op: string,
): Change {
  const actor = members[role]!
  const action = permission[task]
  const input = commands[task].parse(raw)
  const simulated = t.practice !== null ? steps[t.practice].ms : undefined
  const when = simulated ?? now
  const index = t.bookings.findIndex((b) => b.id === bookingId)
  const b = t.bookings[index]
  if (bookingId && !b) throw missing()
  const d = b && decide(b, t.arrival, when)
  const attempt = 'observed' in input ? (input as Input<'acknowledge'>).observed : undefined
  if (attempt && !sameObligation(attempt, d.obligation)) throw conflict('obligation')
  if ((task === 'follow' || task === 'reopen') && (input as Input<'follow'>).version !== b.work.version)
    throw conflict('obligation')
  const outcomeValid = task !== 'report' || allowedOutcomes(d).includes((input as Input<'report'>).outcome)
  if (!may(actor, action, t, members, now, { decision: d, attempt, outcomeValid })) {
    if (task === 'report' && b.work.holder === role)
      throw new Problem(
        403,
        'acknowledgment',
        outcomeValid
          ? 'Review and acknowledge this deadline first.'
          : 'Choose a valid outcome for this deadline.',
      )
    throw denied()
  }
  switch (task) {
    case 'update': {
      const data = input as Input<'update'>
      if (data.title === t.title && data.place === t.place && data.cause === t.cause) return {}
      Object.assign(t, data)
      return { values: { event: 'Trip details updated' } }
    }
    case 'delete':
      if ((input as Input<'delete'>).confirm !== t.title)
        throw new Problem(422, 'title', 'Enter the current trip title to confirm.')
      return { delete: true }
    case 'arrival': {
      const to = (input as Input<'arrival'>).arrival
      const from = t.arrival
      if (termsEqual(from, to)) return {}
      t.bookings = t.bookings.map((x) => transition(x, x, from, to, when))
      t.arrival = to
      return { values: { event: 'Arrival changed', from: stamp(from), to: stamp(to) } }
    }
    case 'step': {
      const next = (t.practice ?? -1) + 1
      if (!steps[next] || steps[next].time !== (input as Input<'step'>).next) throw conflict('step')
      t.practice = next
      return { values: { event: 'Practice time advanced', from: steps[next - 1].time, to: steps[next].time } }
    }
    case 'add': {
      if (t.bookings.length >= 8)
        throw new Problem(409, 'capacity', 'There’s room for eight bookings per trip.')
      const item = initialize(
        checked((input as Input<'add'>).booking, randomUUID(), role, now),
        t.arrival,
        when,
      )
      t.bookings.push(item)
      return { values: { event: 'Booking added', booking: item.id, to: timeOf(item) } }
    }
    case 'edit': {
      const next = (input as Input<'edit'>).booking
      if (termsEqual(termsOf(b), next)) return {}
      const result = transition(b, checked(next, b.id, role, now, b), t.arrival, t.arrival, when)
      t.bookings[index] = result
      return {
        values: {
          event: deadline(b) !== deadline(result) ? 'Deadline changed' : 'Booking reviewed',
          booking: b.id,
          from: timeOf(b),
          to: timeOf(result),
          invalidated: !result.work.accepted ? reviewed(b, when) : undefined,
        },
      }
    }
    case 'remove':
      t.bookings.splice(index, 1)
      return { values: { event: 'Booking removed', booking: b.id } }
    case 'invite': {
      if (t.shared) throw conflict('slot')
      const replaced = (t.inviteUntil ?? 0) > now
      t.inviteUntil = now + 30 * 60000
      return { values: { event: replaced ? 'Invite replaced' : 'Invite created' }, invite: secret() }
    }
    case 'revoke':
      if (!t.inviteUntil) return {}
      delete t.inviteUntil
      return { values: { event: 'Invite revoked' } }
    case 'depart':
      t.shared = false
      delete t.inviteUntil
      t.bookings = t.bookings.map(removeCompanion)
      t.events = t.events.map((e) => (e.by === 'companion' ? { ...e, by: 'former' } : e))
      return { values: { event: role === 'owner' ? 'Companion removed' : 'Companion left' }, depart: true }
    case 'assign': {
      const target = (input as Input<'assign'>).target
      if (target && !members[target]) throw conflict('slot')
      const prev = b.work
      b.work = assign(prev, target)
      return prev === b.work
        ? {}
        : {
            values: {
              event: 'Responsibility changed',
              booking: b.id,
              from: roleName(prev.holder),
              to: roleName(target),
              invalidated: prev.accepted?.cutoff,
            },
          }
    }
    case 'take':
    case 'acknowledge': {
      const prev = b.work
      b.work = accept(d, role, now, simulated, task === 'take')
      return prev === b.work
        ? {}
        : {
            values: {
              event: d.group === 'passed' ? 'Accepted options check' : 'Deadline acknowledged',
              booking: b.id,
              to: timeOf(b),
            },
          }
    }
    case 'report': {
      const outcome = (input as Input<'report'>).outcome
      b.work = report(d, role, now, outcome, op.slice(0, 8), simulated)
      return {
        values: { event: 'Traveler report', booking: b.id, from: timeOf(b), to: outcomeText[outcome] },
      }
    }
    case 'follow':
    case 'reopen': {
      const prev = b.work
      const mistake = task === 'reopen' && (input as Input<'reopen'>).reason === 'mistake'
      const closed = task === 'follow' && (input as Input<'follow'>).closed
      if (!prev.report && !(mistake && prev.priorReport)) throw conflict('report')
      b.work = mistake ? reopen(prev) : follow(prev, closed)
      return prev === b.work
        ? {}
        : {
            values: {
              event: mistake
                ? 'Corrected a mistaken report'
                : closed
                  ? 'Follow-up finished'
                  : 'Needs follow-up',
              booking: b.id,
            },
          }
    }
  }
}
