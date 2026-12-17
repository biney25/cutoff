import { Temporal } from '@js-temporal/polyfill'

export type Wall = { date: string; time: string; zone: string; offset?: string }
export type Moment = Required<Wall> & { ms: number }
export const MINUTE = 60_000
export const DAY = 1440 * MINUTE
export const DELHI = 'Asia/Kolkata'

export function validZone(zone: string) {
  if (!/^(?:UTC|[A-Za-z_]+(?:\/[A-Za-z_\d+-]+)+)$/.test(zone)) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return true
  } catch {
    return false
  }
}

export function local(ms: number, zone: string): Moment {
  const z = Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(zone)
  return {
    date: z.toPlainDate().toString(),
    time: z.toPlainTime().toString({ smallestUnit: 'minute' }),
    zone,
    offset: z.offset,
    ms,
  }
}

// A gap round-trips to neither wall time. A fold round-trips twice with distinct offsets.
export function choices({ date, time, zone }: Wall): Moment[] {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !validZone(zone))
    return []
  try {
    const plain = Temporal.PlainDateTime.from(`${date}T${time}`, { overflow: 'reject' })
    const possible = (['earlier', 'later'] as const).map((disambiguation) =>
      plain.toZonedDateTime(zone, { disambiguation }),
    )
    return possible
      .filter(
        (z, i) =>
          z.toPlainDateTime().equals(plain) && (!i || z.epochMilliseconds !== possible[0].epochMilliseconds),
      )
      .map((z) => local(z.epochMilliseconds, zone))
  } catch {
    return []
  }
}

export function resolve(wall: Wall) {
  const candidates = choices(wall)
  const match = wall.offset
    ? candidates.find((t) => t.offset === wall.offset)
    : candidates.length === 1
      ? candidates[0]
      : null
  if (!match)
    throw new Error(
      candidates.length > 1
        ? 'Choose which UTC offset applies to this repeated time.'
        : 'Check the date, 24-hour time and city time zone. This local time may not exist.',
    )
  return match
}

export function isResolved(value: Moment) {
  return choices(value).some((x) => x.ms === value.ms && x.offset === value.offset)
}
export const shortDate = (date: string, year = false) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: year ? 'numeric' : undefined,
    timeZone: 'UTC',
  }).format(new Date(date + 'T00:00Z'))
export const dateTime = (t: Moment) =>
  `${shortDate(t.date, true)} · ${t.time} · ${t.zone.replaceAll('_', ' ')} (UTC${t.offset})`
export const describe = (ms: number, reference: Moment, zone = reference.zone) => {
  const t = local(ms, zone)
  return [
    t.time,
    t.date !== reference.date && shortDate(t.date, t.date.slice(0, 4) !== reference.date.slice(0, 4)),
    (zone !== reference.zone || t.offset !== reference.offset) && 'UTC' + t.offset,
  ]
    .filter(Boolean)
    .join(' · ')
}

export type Phase = 'open' | 'passed'
export const phaseAt = (ms: number, now: number, inclusive: boolean): Phase =>
  now < ms || (inclusive && now === ms) ? 'open' : 'passed'
export function remaining(ms: number, now: number, inclusive = false): string {
  if (phaseAt(ms, now, inclusive) === 'passed') return 'Window passed'
  const diff = ms - now
  if (diff === 0) return 'Deadline now · check directly'
  if (diff < MINUTE) return 'Less than 1 min'
  const minutes = Math.floor(diff / MINUTE)
  if (minutes >= 1440)
    return `${Math.floor(minutes / 1440)}d ${Math.floor((minutes % 1440) / 60)}h ${minutes % 60}m left`
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} left`
}
export function nowAt(zone: string) {
  return local(Date.now(), zone)
}
