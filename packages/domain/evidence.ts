import { DELHI, type Wall } from './time'
import type { Category, Doing, Op, Terms } from './types'

export const clean = (text: string) => text.replace(/\r\n?/g, '\n').trim()
export const size = (text: string) => Array.from(text).length
export const excerptLimit = (text: string) =>
  size(text) <= 500 && new TextEncoder().encode(text).length <= 2048
export function looksPrivate(text: string) {
  const value = text
    .normalize('NFKC')
    .replace(/\b\d{4}-\d\d-\d\d\b/g, ' ')
    .replace(/\b\d\d?[/-]\d\d?[/-]\d{4}\b/g, ' ')
  return /[\w.+-]+@[\w.-]+|(?:\+?\d[\s().-]*){9}|\b(?:pnr|booking\s*(?:id|code|ref(?:erence)?|number|#)|confirmation\s*(?:id|code|ref(?:erence)?|number|#)|passport|card\s*(?:no|number)|ticket\s*(?:no|number)|otp|cvv|password)\s*[:#=-]?\s*[\w-]{3,}|\b(?=[a-z\d]{12,}\b)(?=[a-z\d]*\d)[a-z\d]{12,}\b|\bLLM_\w+|https?:\/\/|www\./i.test(
    value,
  )
}
export const forbidden = (text: string) =>
  /[\p{Cc}\p{Cf}]/u.test(text.replaceAll('\n', '').replace(/[\u200c\u200d]/g, ''))
export const privacyHint = 'Remove names, booking codes, contact details, links and payment information.'
export const safeText = (text: string) => !forbidden(text) && !looksPrivate(text)

export function clocks(text: string) {
  const out: { time: string; raw: string; index: number }[] = []
  for (const match of text.matchAll(
    /\b(?:(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*([ap])\.?m\.?|([01]?\d|2[0-3]):([0-5]\d))(?![\d:])/gi,
  )) {
    const hour = match[3]
      ? (Number(match[1]) % 12) + (match[3].toLowerCase() === 'p' ? 12 : 0)
      : Number(match[4])
    out.push({
      time: hour.toString().padStart(2, '0') + ':' + (match[2] || match[5] || '00'),
      raw: match[0],
      index: match.index,
    })
  }
  return out
}
const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
export function writtenDate(text: string) {
  const iso = text.match(/\b\d{4}-\d\d-\d\d\b/)
  if (iso) return iso[0]
  const match = text.match(
    /\b([0-3]?\d)\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*,?\s+(\d{4})\b/i,
  )
  if (!match) return ''
  return [
    match[3],
    String(months.indexOf(match[2].toLowerCase()) + 1).padStart(2, '0'),
    match[1].padStart(2, '0'),
  ].join('-')
}
export function writtenZone(text: string) {
  const zone = text.match(/\b[A-Za-z_]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?\b/)
  if (zone) return zone[0]
  if (/\b(Delhi|Mumbai|India|Kolkata|Goa|Chennai|Bengaluru|Bangalore|Hyderabad|Jaipur)\b/i.test(text))
    return DELHI
  if (/\bUTC\b/.test(text) && !/UTC\s*[-+]/i.test(text)) return 'UTC'
  return ''
}
export function estimate(text: string): Partial<Wall> & { place?: string; ambiguous?: boolean } {
  const place = text.match(
    /\b(Delhi|Mumbai|Kolkata|Goa|Chennai|Bengaluru|Bangalore|Hyderabad|Jaipur|London|Paris|Dubai|Tokyo|New York)\b/i,
  )?.[0]
  // "19:30 instead of 17:15" names the superseded time after the marker, so drop
  // that phrase first. A bare "instead" or "actually" still introduces the new time.
  const withoutSuperseded = text.replace(/\b(?:instead of|rather than)\b[^.!?\n,;]*/gi, ' ')
  const update =
    withoutSuperseded.split(/\b(?:correction|actually|instead|revised to|now landing)\b/i).at(-1) ?? text
  const arrivals = update
    .split(/(?<=[.!?])\s+|\n|,\s*(?:but|and)\b/i)
    .filter((s) => !/\b(pick[ -]?up|cab|driver|taxi|shuttle|hotel|tour)\b/i.test(s))
    .join(' ')
  const options = clocks(arrivals)
  const spoken = /\b(?:seven|saat|7)\b|सात/i.test(arrivals)
  const time =
    options.length === 1
      ? options[0].time
      : options.length
        ? ''
        : spoken && /\b(evening|shaam|sham)\b|शाम/i.test(arrivals)
          ? '19:00'
          : spoken && /\b(morning|subah)\b|सुबह/i.test(arrivals)
            ? '07:00'
            : ''
  return { time, date: writtenDate(text), zone: writtenZone(text), place, ambiguous: spoken && !time }
}

const uncertain =
  /\b(around|about|approximately|approx|unless|except|tentative|not|never|no longer|possibly|might|don’t|don't|nahi|mat)\b|नहीं|मत\s/u
const startOnly =
  /\b(?:check[ -]?in (?:opens|starts|begins|from)|earliest|opening|opens (?:at|from)|starts? at)\b/i
const adjust =
  /\b(?:adjusts?|adjusted|moves?|reschedules?|rescheduled|follows?|changes? automatically|automatically updated)\b[^.!?\n]{0,65}\b(?:flight|landing|arrival)\b|\b(?:flight|landing)\b[^.!?\n]{0,65}\b(?:adjusted|adjusts?|automatically (?:moved|rescheduled|updated))\b/i
const tracking = /\b(track(?:s|ed|ing)?|monitor(?:s|ed|ing)?|flight number|flight details)\b/i
export const hasAdjustment = (text: string) => adjust.test(text) && !uncertain.test(text.toLowerCase())
const fixed =
  /\b(?:fixed|be ready|meet (?:us|the driver)|pickup (?:at|by)|pick-up (?:at|by)|pick you up at)\b/i
export const canBeFixed = (text: string) =>
  fixed.test(text) &&
  !hasAdjustment(text) &&
  !/\b(?:not|never|no)\s+(?:a\s+)?fixed\b/i.test(text) &&
  (!tracking.test(text) || /\bfixed\b/i.test(text))
const rel = /(more than|at least)\s+(\d{1,4})\s*(?:minutes?|mins?)\s+before\b/i
export function relativeTerm(text: string) {
  const match = text.match(rel)
  if (!match || uncertain.test(text.toLowerCase())) return null
  const lead = Number(match[2])
  return lead > 0 && lead <= 1440
    ? { op: match[1].toLowerCase() === 'at least' ? ('least' as const) : ('more' as const), lead }
    : null
}
export function actionWord(text: string): Doing | null {
  if (/\b(notify|inform|let us know|advise|tell us)\b/i.test(text)) return 'notify'
  if (/\b(change|changes|reschedule|rescheduling|move|amend|rebook|modify)\b/i.test(text)) return 'change'
  if (/\b(check|call|confirm|contact|ask|phone)\b/i.test(text)) return 'check'
  return null
}
export const clauses = (text: string) =>
  clean(text)
    .split(
      /(?:[\n;]+|(?<=[.!?])\s+|,\s*(?=(?:please )?(?:request|notify|report|change|contact|check|call|tell|inform))|\s+(?:or|and|but)\s+(?=(?:please )?(?:request|notify|report|change|contact|check|call|tell|inform)))/i,
    )
    .map((x) => x.trim())
    .filter(Boolean)
export function completeQuote(source: string, quote: string) {
  return quote.length > 0 && (source === quote || clauses(source).includes(quote))
}
export function matchesScope(source: string, quote: string, date: string, zone: string) {
  const day = writtenDate(quote) || writtenDate(source)
  const timezone = writtenZone(quote) || writtenZone(source)
  const canonical = (name: string) => {
    try {
      return new Intl.DateTimeFormat('en', { timeZone: name }).resolvedOptions().timeZone
    } catch {
      return ''
    }
  }
  if (day && day !== date) return false
  if (timezone && canonical(timezone) !== canonical(zone)) return false
  return true
}
export function absoluteTerm(text: string) {
  if (
    uncertain.test(text.toLowerCase()) ||
    rel.test(text) ||
    /\b(?:hours?|minutes?|days?)\s+before\b|\b(?:after|later than)\s+\d|\bby\s+(?:about|around)\b/i.test(text)
  )
    return null
  const time = clocks(text).filter((x) => /\b(?:by|before)\s*$/i.test(text.slice(0, x.index)))
  if (time.length !== 1) return null
  const op: Op = /\bbefore\s*$/i.test(text.slice(0, time[0].index)) ? 'before' : 'by'
  return { op, time: time[0].time }
}
// The printed pickup time and the deadline for changing that pickup are
// different facts. Compare distinct actionable clauses only, in source order.
export function distinctRules(text: string) {
  const unique = new Map<string, string>()
  for (const line of clauses(text)) {
    const action = actionWord(line)
    const absolute = absoluteTerm(line),
      relative = relativeTerm(line)
    if (!action || (!absolute && !relative)) continue
    const id = JSON.stringify([action, absolute, relative, writtenDate(line), writtenZone(line)])
    if (!unique.has(id)) unique.set(id, line)
  }
  return [...unique.values()]
}
export function hasConflict(text: string) {
  return (
    distinctRules(text).length > 1 ||
    ((text.match(/\b(?:before|by)\s+(?=\d)/gi)?.length ?? 0) > 1 && /\bbefore\b.+\bbefore\b/is.test(text))
  )
}
export function validRequirement(quote: string, time: string, type: Category) {
  if (startOnly.test(quote) || uncertain.test(quote.toLowerCase())) return false
  const hits = clocks(quote).filter((x) => x.time === time)
  return hits.some((x) => {
    const pre = quote.slice(0, x.index).toLowerCase()
    if (
      /\b(?:request|notify|change|call|inform|reschedule|contact)\b[^,.;\n]{0,55}\b(?:before|by)\s*$/i.test(
        pre,
      )
    )
      return false
    if (type === 'transfer')
      return (
        /\b(?:fixed|ready|meet|pick[ -]?up|cab|taxi|driver|transfer|collect)\b/.test(pre) &&
        !/\b(?:land|landing|flight arrives|contact|change|notify)\s*(?:at|by|before)?\s*$/i.test(pre)
      )
    return /\b(?:by|latest|until|last arrival|no later than|closes at)\s*$/.test(pre)
  })
}

export type Hint = {
  type: Category
  label: string
  pickup: Terms['pickup']
  requiredTime: string
  requiredQuote: string
  actionQuote: string
  doing: Doing
  actionTime: string
  op: Op
  lead: number | null
  reason: Terms['reason']
}
export const defaultLabels = {
  transfer: 'Airport pickup',
  stay: 'Hotel check-in',
  activity: 'Activity',
  other: 'Booking',
}
export function suggest(source: string): Hint {
  const text = clean(source)
  const type: Category = /\b(hotel|stay|check[ -]?in|room|property|hostel)\b/i.test(text)
    ? 'stay'
    : /\b(cab|driver|transfer|taxi|pickup|pick-up|ride|shuttle)\b/i.test(text)
      ? 'transfer'
      : /\b(tour|walk|activity|museum|show)\b/i.test(text)
        ? 'activity'
        : 'other'
  const pickup =
    type !== 'transfer' ? 'na' : hasAdjustment(text) ? 'adjusts' : canBeFixed(text) ? 'fixed' : 'unclear'
  const lines = clauses(text)
  const req =
    type === 'transfer' && pickup !== 'fixed'
      ? undefined
      : lines.find((c) => clocks(c).some((x) => validRequirement(c, x.time, type)))
  const reqTime = req && clocks(req).find((x) => validRequirement(req, x.time, type))?.time
  const conflict = hasConflict(text)
  const action = !conflict
    ? lines.find((c) => actionWord(c) && (absoluteTerm(c) || relativeTerm(c)))
    : undefined
  const absolute = action && absoluteTerm(action)
  const relative = action && relativeTerm(action)
  return {
    type,
    label:
      type === 'transfer' && /\b(?:railway|station|platform|train)\b/i.test(text)
        ? 'Station pickup'
        : defaultLabels[type],
    pickup,
    requiredTime: reqTime || '',
    requiredQuote: req || '',
    actionQuote: action || '',
    doing: actionWord(action || '') ?? (type === 'stay' ? 'notify' : 'change'),
    actionTime: absolute ? absolute.time : '',
    op: relative ? relative.op : absolute ? absolute.op : 'before',
    lead: relative ? relative.lead : null,
    reason: conflict
      ? 'conflict'
      : action
        ? 'unchecked'
        : pickup === 'adjusts'
          ? 'condition'
          : !source || type === 'activity'
            ? 'missing'
            : /\bbefore|notice|unless|except\b/i.test(text)
              ? 'unsupported'
              : 'unclear',
  }
}
export function splitInput(raw: string) {
  const chunks = clean(raw)
    .split(
      /\n+|(?<=[.!?])\s+(?=(?:(?:my|the|fixed|private|airport|railway|station|a) )*(?:taxi|pick[ -]?up|cab|transfer|hotel|tour|hostel|shuttle|activity|flight|train|walk)\b)|(?:,|;)\s*(?:but\s+)?(?=(?:(?:my|the|fixed|private|airport|railway|station) )*(?:taxi|pick[ -]?up|cab|transfer|hotel|tour|hostel|shuttle|activity)\b)/i,
    )
    .map(clean)
    .filter(Boolean)
  let update = ''
  const excerpts: string[] = []
  const leftover: string[] = []
  for (const c of chunks) {
    // Trains report delays as "late by 4 hours" and "reaching at 22:00", so allow
    // those forms without letting hotel lines such as "guests arriving later" through.
    const arrival =
      (/\b(?:land(?:s|ing)?|flight|train|delayed|running late|late by|arrive|eta|reach|pahuchunga|pahunchunga)\b|पहुँच|लैंड|फ्लाइट|ट्रेन/i.test(
        c,
      ) ||
        /\b(?:arriv(?:es|ing)|reach(?:es|ing))\b[^.!?\n]{0,25}\d/i.test(c)) &&
      !/\b(?:fixed|notify|pick[ -]?up|driver|hotel|cab|transfer|change|by|before|latest|tour|check-in|guests?|property|front desk|call|contact)\b/i.test(
        c.replace(/\blate by\b/gi, 'late'),
      )
    if (arrival && excerptLimit([update, c].join('\n'))) update = [update, c].filter(Boolean).join('\n')
    else if (
      ((!/taxi|pick[ -]?up|driver|transfer|cab|hotel|room|shuttle|stay|tour|hostel|activity|walk|check[ -]?in/i.test(
        c,
      ) &&
        (actionWord(c) || /^(arrive|meet|be ready)\b/i.test(c))) ||
        (/^(please\s+)?(?:request|change|notify|inform|call|contact|reschedule|check with|ask)\b/i.test(c) &&
          (suggest(c).type === 'other' || suggest(c).type === suggest(excerpts.at(-1) ?? '').type))) &&
      excerpts.length &&
      excerptLimit(excerpts.at(-1)! + '\n' + c)
    )
      excerpts[excerpts.length - 1] += '\n' + c
    else if (excerpts.length < 3 && excerptLimit(c)) excerpts.push(c)
    else leftover.push(c)
  }
  if (
    !update &&
    chunks.length === 1 &&
    excerpts.length === 1 &&
    suggest(excerpts[0]).type === 'other' &&
    !actionWord(excerpts[0])
  ) {
    update = excerpts.pop()!
  }
  return { update, excerpts, leftover }
}
