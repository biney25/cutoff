import { z } from 'zod'
import { actions, categories, conditions, operators, outcomes, pickupTypes, reasons } from '../domain/types'
import { isResolved, MINUTE } from '../domain/time'
import {
  absoluteTerm,
  actionWord,
  canBeFixed,
  clean,
  completeQuote,
  matchesScope,
  excerptLimit,
  hasAdjustment,
  hasConflict,
  privacyHint,
  relativeTerm,
  safeText,
  size,
  validRequirement,
} from '../domain/evidence'
import { relative } from '../domain/decide'

export const text = (max = 60, min = 1) =>
  z
    .string()
    .transform(clean)
    .refine((s) => size(s) >= min && size(s) <= max && !s.includes('\n'), `Use ${min} to ${max} characters.`)
    .refine(safeText, privacyHint)
export const excerpt = z
  .string()
  .transform(clean)
  .refine(excerptLimit, 'Keep this excerpt to 500 characters or less.')
  .refine(safeText, privacyHint)
export const moment = z
  .strictObject({
    date: z.string().length(10),
    time: z.string().length(5),
    zone: z.string().max(64),
    offset: z.string().max(9),
    ms: z.number().int(),
  })
  .refine(isResolved, 'Check the date, 24-hour time, time zone and UTC offset.')
export const terms = z
  .strictObject({
    label: text(),
    type: z.enum(categories),
    source: excerpt,
    pickup: z.enum(pickupTypes),
    condition: z.enum(conditions),
    required: moment.nullable(),
    requiredQuote: excerpt,
    minutes: z.number().int().min(0).max(1440).nullable(),
    independent: z.boolean(),
    route: text(120, 0),
    reason: z.enum(reasons),
    rule: z
      .strictObject({
        doing: z.enum(actions),
        trigger: z.enum(['late', 'always']),
        op: z.enum(operators),
        lead: z.number().int().min(1).max(1440).nullable(),
        at: moment,
        quote: excerpt,
        unusual: z.boolean(),
      })
      .nullable(),
  })
  .superRefine((b, ctx) => {
    const fail = (field: string, message: string) => ctx.addIssue({ code: 'custom', path: [field], message })
    if (b.minutes !== null && !b.route) fail('route', 'Describe the transfer or route this estimate assumes.')
    if (b.minutes === null && (b.independent || b.route))
      fail('route', 'Clear the route if you don’t have a time estimate.')
    if ((b.type === 'transfer') === (b.pickup === 'na')) fail('pickup', 'Choose how this pickup works.')
    if (b.pickup !== 'adjusts' && b.condition !== 'unsure')
      fail('condition', 'Only an adjusting pickup has this condition.')
    if (b.pickup === 'adjusts' && !hasAdjustment(b.source))
      fail('pickup', 'Add the exact flight adjustment clause. Tracking alone is inconclusive.')
    if (b.pickup === 'fixed' && !canBeFixed(b.source))
      fail('pickup', 'Include the words confirming a fixed pickup.')
    if (b.required) {
      if (b.type === 'transfer' && b.pickup !== 'fixed')
        fail('pickup', 'Use a fixed time only if the provider guarantees a fixed pickup.')
      if (
        !b.requiredQuote ||
        !completeQuote(b.source, b.requiredQuote) ||
        !matchesScope(b.source, b.requiredQuote, b.required.date, b.required.zone) ||
        !validRequirement(b.requiredQuote, b.required.time, b.type)
      )
        fail(
          'required',
          'The excerpt must include this exact arrival requirement. A start time alone is insufficient.',
        )
    } else if (b.requiredQuote) fail('required', 'Review the required arrival time first.')
    if (b.rule) {
      const r = b.rule
      if (b.reason !== 'none' || hasConflict(b.source))
        fail('source', 'Resolve the competing clauses before checking a deadline.')
      if (!completeQuote(b.source, r.quote) || actionWord(r.quote) !== r.doing)
        fail('rule', 'Check the action against its exact words in this excerpt.')
      if (!relative(r.op) && !matchesScope(b.source, r.quote, r.at.date, r.at.zone))
        fail('rule', 'The action date or time zone disagrees with the source. Check the controlling words.')
      if (
        r.trigger === 'always' &&
        /\bif (?:you are |you’re |arriving |running )?late(?:r)?\b/i.test(r.quote)
      )
        fail('rule', 'This notice applies only when late. Check when the rule applies.')
      if (
        r.trigger === 'late' &&
        /\b(?:even if on time|regardless of (?:your )?(?:delay|arrival))\b/i.test(r.quote)
      )
        fail('rule', 'This rule also applies on time. Check when the rule applies.')
      if (relative(r.op)) {
        const rel = relativeTerm(r.quote)
        if (
          b.pickup !== 'fixed' ||
          !b.required ||
          !r.lead ||
          rel?.op !== r.op ||
          rel?.lead !== r.lead ||
          b.required.zone !== r.at.zone ||
          b.required.ms - r.lead * MINUTE !== r.at.ms
        )
          fail('rule', 'Check the exact notice in minutes against a fixed pickup.')
      } else {
        const found = absoluteTerm(r.quote)
        if (r.lead !== null || found?.op !== r.op || found?.time !== r.at.time)
          fail('rule', 'Use the exact time and “before” or “by” from the contact rule.')
      }
      if (b.required && r.at.ms > b.required.ms && !r.unusual)
        fail('rule', 'Confirm the action deadline is really later than the required arrival.')
    } else if (b.reason === 'none') fail('reason', 'Mark what’s missing or unclear.')
  })
export const labels = z.strictObject({ title: text(), place: text(), cause: text(60, 0) })
export const create = z.union([
  z.strictObject({ practice: z.literal(true) }),
  labels.extend({ arrival: moment, baseline: moment, bookings: z.array(terms).max(3) }),
])
export const observed = z.strictObject({
  version: z.number().int().positive(),
  kind: z.enum(['change', 'check', 'notify', 'conditional', 'options']),
  phase: z.enum(['open', 'passed']),
  cutoff: z.number().int(),
  inclusive: z.boolean(),
})
export const commands = {
  update: labels,
  delete: z.strictObject({ confirm: text() }),
  add: z.strictObject({ booking: terms }),
  edit: z.strictObject({ booking: terms }),
  remove: z.strictObject({ confirm: z.literal(true) }),
  arrival: z.strictObject({ arrival: moment }),
  step: z.strictObject({ next: z.enum(['16:50', '16:51', '16:55']) }),
  invite: z.strictObject({ consent: z.literal(true) }),
  revoke: z.strictObject({}),
  depart: z.strictObject({ confirm: z.literal(true) }),
  assign: z.strictObject({ observed, target: z.enum(['owner', 'companion']).nullable() }),
  take: z.strictObject({ observed }),
  acknowledge: z.strictObject({ observed }),
  report: z.strictObject({ observed, outcome: z.enum(outcomes), confirm: z.literal(true) }),
  follow: z.strictObject({ version: z.number().int().positive(), closed: z.boolean() }),
  reopen: z.strictObject({ version: z.number().int().positive(), reason: z.enum(['mistake', 'follow']) }),
} as const
export type Command = keyof typeof commands
export type Input<K extends Command> = z.output<(typeof commands)[K]>
export const username = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9._-]{3,32}$/, 'Use 3–32 letters, numbers, dots, hyphens or underscores.')
  .transform((v) => v.toLowerCase())
const common =
  /^(?:password(?:123(?:456789)?)?|1234567890+|123456789012345(?:67890?)?|qwerty(?:uiop)?(?:1234567890)?|letmein|iloveyou|correcthorsebatterystaple|(.{1,5})\1{2,})[!.@#]*$/i
export const pass = z
  .string()
  .refine((s) => size(s) >= 15 && size(s) <= 128, 'Use 15 to 128 characters.')
  .refine((s) => !common.test(s.replaceAll(' ', '')), 'Use a less common password.')
export const signIn = z.strictObject({ username, password: z.string().max(256) })
export const register = z.strictObject({ username, password: pass })
export const recover = z.strictObject({ username, key: z.string().max(100), password: pass })
export const passwordCheck = z.strictObject({ current: z.string().max(256) })
export const changePassword = passwordCheck.extend({ password: pass })
export const deleteAccount = passwordCheck.extend({ confirm: z.literal(true) })
export const join = z.strictObject({
  trip: z.uuid(),
  secret: z.string().regex(/^[\w-]{43}$/),
  consent: z.literal(true),
})
export const revision = z.number().int().positive()
export const operation = z.uuid()
