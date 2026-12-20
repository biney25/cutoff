import { useEffect, useRef, useState } from 'react'
import { Check, FileCheck2, Plus, ShieldCheck, Sparkles, Trash2, PenLine } from 'lucide-react'
import {
  Back,
  Button,
  Choice,
  Confirm,
  Field,
  Notice,
  TextField,
  TimeFields,
  Title,
  categoriesUI,
  useDirty,
  whenEmpty,
} from './ui'
import { bookingPath, useSpace } from './workspace'
import type { Piece } from './context'
import { useAssist } from './assist-info'
import {
  type Category,
  type Doing,
  type Terms,
  type Op,
  type Rule,
  type Reason,
  categories,
  newTerms,
} from '../../packages/domain/types'
import { local, dateTime, resolve, MINUTE, type Moment, type Wall } from '../../packages/domain/time'
import { terms } from '../../packages/contracts/input'
import {
  canBeFixed,
  clauses,
  clean,
  defaultLabels,
  distinctRules,
  hasConflict,
  hasAdjustment,
  privacyHint,
  safeText,
  suggest,
  writtenDate,
  writtenZone,
  type Hint,
} from '../../packages/domain/evidence'
import { relative, relativeLabel, intent, operator } from '../../packages/domain/decide'
import { command, message, muse } from './api'
import { practiceTerms } from '../../packages/domain/practice'
import type { Proposal } from '../../packages/contracts/assist'

const reasonLabels: Record<Reason, string> = {
  missing: 'Missing terms',
  condition: 'Condition to verify',
  conflict: 'Conflicting rules',
  unclear: 'Unclear timing',
  unsupported: 'Unsupported wording',
  unchecked: 'Not checked yet',
  none: 'Checked',
}
type Form = {
  label: string
  type: Category
  source: string
  pickup: Terms['pickup']
  condition: Terms['condition']
  verified: boolean
  due: Wall
  dueQuote: string
  minutes: string
  route: string
  independent: boolean
  action: Wall
  actionQuote: string
  doing: Doing
  op: Op
  trigger: Rule['trigger']
  lead: string
  unusual: boolean
  confirmed: boolean
  reason: Reason
}
function proposed(source: string, arrival: Moment | null, hint = suggest(source), preserve?: Form): Form {
  const base = {
    date: writtenDate(source) || arrival?.date || '',
    zone: writtenZone(source) || arrival?.zone || '',
  }
  const type = preserve?.type ?? hint.type
  return {
    source,
    type,
    label: preserve?.label || hint.label,
    pickup:
      type === 'transfer' && hint.pickup !== 'na' ? hint.pickup : type === 'transfer' ? 'unclear' : 'na',
    condition: 'unsure',
    verified: false,
    due: { ...base, time: hint.requiredTime },
    dueQuote: hint.requiredQuote,
    minutes: preserve?.minutes ?? '',
    route: preserve?.route ?? '',
    independent: preserve?.independent ?? false,
    action: { ...base, time: hint.actionTime },
    actionQuote: hint.actionQuote,
    doing: hint.doing,
    op: hint.op,
    trigger: preserve?.trigger ?? 'late',
    lead: hint.lead?.toString() ?? '',
    unusual: false,
    confirmed: false,
    reason: hint.reason,
  }
}
function editing(b: Terms, arrival: Moment | null): Form {
  return {
    label: b.label,
    type: b.type,
    source: b.source,
    pickup: b.pickup,
    condition: b.condition,
    verified: !!(b.required || b.pickup === 'adjusts' || b.pickup === 'fixed'),
    due: b.required ?? whenEmpty(arrival),
    dueQuote: b.requiredQuote,
    minutes: b.minutes === null ? '' : String(b.minutes),
    route: b.route,
    independent: b.independent,
    action: b.rule?.at ?? whenEmpty(arrival),
    actionQuote: b.rule?.quote ?? '',
    doing: b.rule?.doing ?? (b.type === 'stay' ? 'notify' : 'change'),
    op: b.rule?.op ?? 'before',
    lead: b.rule?.lead?.toString() ?? '',
    trigger: b.rule?.trigger ?? 'late',
    unusual: b.rule?.unusual ?? false,
    confirmed: !!b.rule,
    reason: b.reason,
  }
}
const unknown = (reason: Reason): Reason => (reason === 'none' ? 'unchecked' : reason)
function attempt(fn: () => Moment) {
  try {
    return fn()
  } catch {
    return null
  }
}
function relativeAt(f: Form) {
  const n = Number(f.lead)
  if (!Number.isInteger(n) || n < 1 || n > 1440 || f.pickup !== 'fixed') return null
  return attempt(() => local(resolve(f.due).ms - n * MINUTE, f.due.zone))
}
export function reviewed(f: Form, omit = false): Terms {
  const source = clean(f.source)
  const pickup = f.type !== 'transfer' ? 'na' : f.verified && !omit ? f.pickup : 'unclear'
  const required =
    f.verified && !omit && f.due.time && ['fixed', 'na'].includes(pickup) ? resolve(f.due) : null
  const isRelative = relative(f.op)
  const at = f.confirmed && !omit ? (isRelative ? relativeAt(f) : resolve(f.action)) : null
  if (f.confirmed && !omit && !at)
    throw Error('Check the fixed pickup and exact notice in whole minutes first.')
  if (!omit && f.type === 'transfer' && ['fixed', 'adjusts'].includes(f.pickup) && !f.verified)
    throw Error('Check the pickup behavior against the words, or keep this booking unresolved.')
  if (!omit && f.due.time && !f.verified && f.pickup === 'na')
    throw Error('Check the required arrival, or clear its time to keep it unknown.')
  if (!omit && f.minutes && !/^\d+$/.test(f.minutes))
    throw Error('Use whole minutes from 0 to 1,440, or leave this blank.')
  const b: Terms = {
    ...newTerms(),
    label: f.label,
    source,
    type: f.type,
    pickup,
    condition: pickup === 'adjusts' ? f.condition : 'unsure',
    required,
    requiredQuote: required ? f.dueQuote || source : '',
    minutes: f.minutes && !omit ? Number(f.minutes) : null,
    route: f.minutes && !omit ? f.route : '',
    independent: !!f.minutes && !omit && f.independent,
    rule: at
      ? {
          at,
          op: f.op,
          doing: f.doing,
          lead: isRelative ? Number(f.lead) : null,
          quote: f.actionQuote || source,
          trigger: f.trigger,
          unusual: f.unusual,
        }
      : null,
    reason: at ? 'none' : !source ? 'missing' : hasConflict(source) ? 'conflict' : unknown(f.reason),
  }
  const result = terms.safeParse(b)
  if (!result.success) throw Error(result.error.issues[0].message)
  return result.data
}

export function BookingForm({
  piece,
  save,
  skip,
  cancel,
}: {
  piece?: Piece
  save?: (b: Terms) => void
  skip?: () => void
  cancel?: () => void
}) {
  const { t, current, plan, goto, mode, change, pending, fresh, waiting } = useSpace()
  const { labels: ai, canText, canCompare } = useAssist(mode !== 'sample')
  const existing = plan.bookings.find((b) => b.id === current)
  const was = useRef(t?.rev)
  const [f, set] = useState<Form>(() =>
    existing
      ? editing(existing, plan.arrival)
      : piece
        ? proposed(
            piece.text,
            plan.arrival,
            piece.hint ?? (piece.via?.startsWith('Unmatched') ? undefined : suggest(piece.text)),
          )
        : editing(newTerms(), plan.arrival),
  )
  const [dirty, mark] = useState(false),
    [error, fail] = useState(''),
    [askRemove, remove] = useState(false)
  const [duplicate, setDuplicate] = useState(false),
    [missing, setMissing] = useState(!piece && !existing ? false : !f.source)
  const [confirmUnknown, setUnknown] = useState(false)
  const [expanded, expand] = useState(!piece)
  const [ctrl, control] = useState<AbortController | null>(null),
    [assistant, answer] = useState('')
  const [contrast, diff] = useState<Proposal['differences']>()
  const [sourceLabel, labelSource] = useState(piece?.via)
  const [missingRule, setMissingRule] = useState(false)
  const firstError = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLTextAreaElement>(null)
  const protection = useDirty(dirty)
  const latest = was.current !== t?.rev
  const [reviewNew, setNew] = useState(false)
  const source = clean(f.source)
  const conflict = hasConflict(source)
  const linked = relative(f.op)
  const time = linked ? relativeAt(f) : attempt(() => resolve(f.action))
  const requirement = attempt(() => resolve(f.due))
  const unusual = !!(requirement && time && time.ms > requirement.ms)
  const quick =
    !expanded &&
    !!requirement &&
    !!time &&
    !!f.actionQuote &&
    !!f.dueQuote &&
    !unusual &&
    !conflict &&
    (f.pickup === 'fixed' || f.pickup === 'na') &&
    safeText(source)
  const lines = clauses(source)
  const other = plan.bookings.some(
    (b) =>
      b.id !== current &&
      b.label.toLowerCase() === clean(f.label).toLowerCase() &&
      (b.required?.time ?? '') === (f.due.time ?? ''),
  )
  const leave = () => (cancel ? cancel() : goto(existing ? 'detail' : 'bookings', existing?.id))
  const disabled = !!pending || !fresh || latest
  useEffect(() => () => ctrl?.abort(), [ctrl])
  useEffect(() => {
    if (latest) {
      ctrl?.abort()
      control(null)
    }
  }, [latest, ctrl])
  useEffect(() => {
    if (error) firstError.current?.focus()
  }, [error])
  function reset() {
    ctrl?.abort()
    control(null)
    answer('')
    diff(undefined)
    mark(true)
    fail('')
    setDuplicate(false)
    setMissingRule(false)
  }
  function changeField(patch: Partial<Form>, review?: 'both' | 'required' | 'action') {
    reset()
    set({
      ...f,
      ...patch,
      ...(review === 'both' || review === 'required' ? { verified: false } : {}),
      ...(review === 'both' || review === 'action' || (review === 'required' && linked)
        ? { confirmed: false, unusual: false }
        : {}),
    })
  }
  function sourceChanged(text: string, hint?: Hint, model?: string) {
    reset()
    labelSource(model ?? (piece ? 'Edited here' : undefined))
    const h = hint ?? suggest(text)
    const infer = !existing && (!source || f.label === defaultLabels[f.type])
    const next = proposed(
      text,
      plan.arrival,
      h,
      infer
        ? { ...f, type: h.type === 'other' ? f.type : h.type, label: h.type === 'other' ? f.label : h.label }
        : f,
    )
    set(next)
    setMissing(false)
  }
  function submit(omit = false, force = false) {
    if (disabled) return
    if (!source && !missing) {
      fail('Add a redacted excerpt or select “I don’t have the terms”.')
      return
    }
    if (other && !duplicate) {
      fail('Another booking has this label and time. Confirm it’s a separate booking.')
      return
    }
    if (omit && !force) {
      setUnknown(true)
      return
    }
    if (!omit && !force && source && !f.confirmed && (f.action.time || f.actionQuote || linked)) {
      setMissingRule(true)
      return
    }
    try {
      const data = reviewed(f, omit)
      protection.allow()
      if (t && change) {
        change(
          command(
            existing ? bookingPath(t, existing) : '/trips/' + t.id + '/bookings',
            { booking: data },
            was.current,
            existing ? 'PATCH' : 'POST',
          ),
          (r) => {
            protection.allow()
            mark(false)
            goto('detail', existing?.id ?? r.trip.bookings.at(-1)?.id, true)
          },
        )
      } else save?.(data)
    } catch (e) {
      expand(true)
      fail(message(e))
    }
  }
  async function assist(compare = false) {
    const c = new AbortController()
    control(c)
    answer('')
    try {
      const termsToCompare = distinctRules(source).slice(0, 2)
      if (compare && termsToCompare.length < 2) {
        answer('Keep both conflicting lines together. Confirm the replacement with the provider.')
        return
      }
      const r = await muse(
        {
          turn: crypto.randomUUID(),
          task: compare ? 'contrast' : 'review',
          note: '',
          excerpts: compare ? termsToCompare : [source],
        },
        c.signal,
      )
      if (c.signal.aborted || latest) return
      if (compare) {
        diff(r.differences)
        answer(`${ai.name} compared these two clauses. Verify which clause controls.`)
        return
      }
      if (r.candidates.length === 1 && r.candidates[0].start === 0 && r.candidates[0].end === source.length) {
        sourceChanged(source, r.candidates[0].hint, r.model)
        answer(`${ai.name} suggestions are ready. Check them against the original words.`)
      } else answer('Keep one booking per excerpt. Review the fields yourself.')
    } catch (e) {
      if (!c.signal.aborted) answer(message(e))
    } finally {
      control((current) => (current === c ? null : current))
    }
  }
  function chooseMinutes(minutes: string) {
    const value = minutes.trim()
    changeField({
      minutes: value,
      independent: !!value && (f.type === 'transfer' || f.independent),
      route: value
        ? f.route || (f.type === 'transfer' ? 'Exit the terminal and reach the pickup point' : '')
        : '',
    })
  }
  return (
    <div className="stack form-stack">
      <div>
        <Back onClick={leave}>{existing ? 'Back to booking' : 'Back to bookings'}</Back>
        <Title
          nested={!!t}
          kicker={piece ? `Review · ${waiting} left` : existing ? 'Booking details' : 'New booking'}
          sub={
            t
              ? 'Current trip unchanged until you save.'
              : piece?.via
                ? 'Review each suggestion against the original words.'
                : 'Use only the relevant lines from one fictional booking.'
          }
        >
          {existing ? 'Edit booking' : piece ? 'Check this rule' : 'Add a booking'}
        </Title>
      </div>
      {latest && (
        <Notice tone="warn">
          This trip changed. Your draft is still here.{' '}
          <Button variant="text" onClick={() => setNew(!reviewNew)}>
            Review changes
          </Button>
          {reviewNew && (
            <div className="stack tight">
              <p>Latest saved terms</p>
              <blockquote>{existing?.source || 'No saved excerpt'}</blockquote>
              <p>Latest arrival · {dateTime(t!.arrival)}</p>
              {(!current || existing) && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    was.current = t!.rev
                    setNew(false)
                    changeField({}, 'both')
                  }}
                >
                  Keep my draft for a new review
                </Button>
              )}
            </div>
          )}
        </Notice>
      )}
      {mode === 'practice' &&
        existing?.type === 'transfer' &&
        t?.practice === 2 &&
        existing.rule?.at.time === '17:00' && (
          <Notice>
            A corrected practice clause is available.{' '}
            <Button variant="text" onClick={() => sourceChanged(practiceTerms(false, true)[0].source)}>
              Load 16:55 correction
            </Button>
          </Notice>
        )}
      {error && (
        <div tabIndex={-1} ref={firstError}>
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      {quick && requirement && time ? (
        <section className="panel stack quick-review">
          <div className="spread">
            <div>
              <span className="micro">{sourceLabel || 'Suggestion'}</span>
              <h2>{f.label}</h2>
            </div>
            <Button variant="text" onClick={() => expand(true)}>
              <PenLine size={16} />
              Edit details
            </Button>
          </div>
          <div className="review-pair">
            <div>
              <h3>
                {f.pickup === 'fixed' ? 'Fixed pickup' : 'Arrive'} by {requirement.time}
              </h3>
              <p className="hint">{dateTime(requirement)}</p>
              <blockquote>{f.dueQuote}</blockquote>
            </div>
            <Choice checked={f.verified} onChange={(verified) => changeField({ verified })}>
              I checked this requirement, date and zone.
            </Choice>
          </div>
          <div className="review-pair">
            <div>
              <h3>
                {intent(f.doing, { ...newTerms(), type: f.type })} {operator(f.op)} {time.time}
              </h3>
              <p className="hint">
                {dateTime(time)} · {f.trigger === 'late' ? 'If running late' : 'Even if on time'}
              </p>
              {linked && (
                <p>
                  {requirement.time} − {f.lead} min = {time.time} · {relativeLabel(f.op).toLowerCase()}{' '}
                  {f.lead} min before pickup
                </p>
              )}
              <blockquote>{f.actionQuote}</blockquote>
            </div>
            <Choice checked={f.confirmed} onChange={(confirmed) => changeField({ confirmed })}>
              I checked the action, deadline and zone.
            </Choice>
          </div>
          <details>
            <summary>Full booking terms</summary>
            <blockquote>{source}</blockquote>
          </details>
          <div className="stack tight">
            <h3>How long from arrival?</h3>
            <div className="actions">
              {[20, 45, 70].map((n) => (
                <Button
                  key={n}
                  aria-pressed={f.minutes === String(n)}
                  variant={f.minutes === String(n) ? 'primary' : 'secondary'}
                  onClick={() => chooseMinutes(String(n))}
                >
                  {n} min
                </Button>
              ))}
              <Button variant="text" onClick={() => expand(true)}>
                Other
              </Button>
              <Button variant="text" onClick={() => chooseMinutes('')}>
                I don’t know
              </Button>
            </div>
            {f.minutes ? (
              <>
                <TextField
                  label="Route assumption"
                  value={f.route}
                  placeholder="Exit and take a separate ride"
                  maxLength={120}
                  onChange={(e) => changeField({ route: e.target.value })}
                />
                <Choice checked={f.independent} onChange={(independent) => changeField({ independent })}>
                  Independent of other bookings
                </Choice>
              </>
            ) : (
              <p className="hint">Unknown timing keeps this decision conditional.</p>
            )}
          </div>
          {other && (
            <Choice checked={duplicate} onChange={setDuplicate}>
              This is a separate booking with the same label and time.
            </Choice>
          )}
        </section>
      ) : (
        <>
          <section className="panel stack">
            <div className="fields">
              <Field label="Booking type">
                <select
                  value={f.type}
                  onChange={(e) => {
                    const type = e.target.value as Category
                    changeField(
                      {
                        type,
                        label: f.label === defaultLabels[f.type] ? defaultLabels[type] : f.label,
                        pickup: type === 'transfer' ? 'unclear' : 'na',
                        doing: type === 'stay' ? 'notify' : 'change',
                        condition: 'unsure',
                      },
                      'both',
                    )
                  }}
                >
                  {categories.map((t) => (
                    <option key={t} value={t}>
                      {categoriesUI[t]}
                    </option>
                  ))}
                </select>
              </Field>
              <TextField
                label="Booking label"
                value={f.label}
                maxLength={60}
                onChange={(e) => changeField({ label: e.target.value })}
              />
            </div>
            {sourceLabel && <span className="micro">{sourceLabel}</span>}
            <Field
              label="Booking terms"
              hint={`${Array.from(f.source).length}/500 · Remove names, IDs and contact details.`}
            >
              <textarea
                ref={anchor}
                rows={4}
                value={f.source}
                maxLength={500}
                placeholder="Fixed pickup by 18:00. Request a pickup change before 17:00."
                onChange={(e) => sourceChanged(e.target.value)}
              />
            </Field>
            {!source && (
              <Choice checked={missing} onChange={setMissing}>
                I don’t have the terms
              </Choice>
            )}
            {!safeText(f.source) && <Notice tone="error">{privacyHint}</Notice>}
            {source && safeText(f.source) && (conflict ? canCompare : canText) && (
              <div className="actions">
                <Button variant="text" busy={!!ctrl && 'Checking…'} onClick={() => assist(conflict)}>
                  <Sparkles size={16} />
                  {conflict
                    ? `What differs? · sends both clauses to ${ai.provider}`
                    : `Review with ${ai.name} · sends excerpt to ${ai.provider}`}
                </Button>
                {ctrl && (
                  <Button
                    variant="text"
                    onClick={() => {
                      ctrl.abort()
                      control(null)
                    }}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            )}
            {assistant && <Notice>{assistant}</Notice>}
            {contrast && (
              <div className="stack tight clause-difference">
                <b>Difference · {contrast.field}</b>
                <blockquote>{contrast.first}</blockquote>
                <blockquote>{contrast.second}</blockquote>
              </div>
            )}
            {conflict && (
              <Notice tone="warn">
                These clauses conflict. Until you replace them with the controlling words, this booking stays
                untimed.
              </Notice>
            )}
            {other && (
              <Choice checked={duplicate} onChange={setDuplicate}>
                This matches another label and time. It’s a separate booking.
              </Choice>
            )}
          </section>
          {source && (
            <>
              <section className="panel stack">
                <h2>When must you be there?</h2>
                {f.type === 'transfer' && (
                  <>
                    <Field label="How does pickup work?">
                      <select
                        value={f.pickup}
                        onChange={(e) =>
                          changeField(
                            { pickup: e.target.value as Terms['pickup'], condition: 'unsure' },
                            'both',
                          )
                        }
                      >
                        <option value="unclear">Unclear · check with provider</option>
                        <option value="fixed">Fixed time</option>
                        <option value="adjusts">Adjusts with my flight</option>
                      </select>
                    </Field>
                    {f.pickup === 'adjusts' && (
                      <>
                        <Field label="Does the adjustment condition apply?">
                          <select
                            value={f.condition}
                            onChange={(e) =>
                              changeField({ condition: e.target.value as Terms['condition'] }, 'both')
                            }
                          >
                            <option value="unsure">I don’t know</option>
                            <option value="applies">Yes, I meet the condition</option>
                            <option value="excluded">No, check directly</option>
                          </select>
                        </Field>
                        <Notice>
                          {hasAdjustment(source)
                            ? 'No miss will be inferred from the old printed time.'
                            : 'Include the exact wording that moves the pickup. Tracking is insufficient.'}
                        </Notice>
                      </>
                    )}
                    {f.pickup === 'fixed' && !canBeFixed(source) && (
                      <Notice tone="warn">
                        Paste the words that establish a fixed pickup. A tracking message alone can’t do that.
                      </Notice>
                    )}
                  </>
                )}
                {['fixed', 'na'].includes(f.pickup) && (
                  <>
                    {f.dueQuote && <blockquote className="source-text">{f.dueQuote}</blockquote>}
                    <TimeFields
                      title="Required arrival · by"
                      value={f.due}
                      change={(due) => changeField({ due }, 'required')}
                    />
                    {lines.length > 1 && (
                      <Field label="Supporting words for arrival">
                        <select
                          value={f.dueQuote}
                          onChange={(e) => changeField({ dueQuote: e.target.value }, 'required')}
                        >
                          <option value="">Full excerpt</option>
                          {lines.map((line, i) => (
                            <option key={i} value={line}>
                              {line}
                            </option>
                          ))}
                        </select>
                      </Field>
                    )}
                    <p className="hint">
                      Use the latest permitted arrival. Leave blank if only a start or opening time is listed.
                    </p>
                  </>
                )}
                {f.pickup !== 'unclear' && (f.pickup !== 'na' || f.due.time) && (
                  <Choice checked={f.verified} onChange={(verified) => changeField({ verified })}>
                    {f.pickup === 'adjusts'
                      ? 'I checked the adjustment and its condition against the terms.'
                      : 'I checked this requirement, date, time and zone against the terms.'}
                  </Choice>
                )}
              </section>
              {f.pickup !== 'adjusts' && (
                <section className="panel stack">
                  <h2>How long from arrival?</h2>
                  <p>Include the whole journey from the plane to this booking.</p>
                  <div className="actions">
                    {[20, 45, 70].map((n) => (
                      <Button
                        key={n}
                        variant={f.minutes === String(n) ? 'primary' : 'secondary'}
                        onClick={() => chooseMinutes(String(n))}
                      >
                        {n} min
                      </Button>
                    ))}
                    <Button variant="text" onClick={() => chooseMinutes('')}>
                      I don’t know
                    </Button>
                  </div>
                  <TextField
                    label="Total minutes · 0 to 1,440"
                    inputMode="numeric"
                    value={f.minutes}
                    maxLength={4}
                    placeholder="Unknown"
                    onChange={(e) => chooseMinutes(e.target.value)}
                  />
                  {f.minutes && (
                    <>
                      <TextField
                        label="What does this assume?"
                        value={f.route}
                        maxLength={120}
                        placeholder="Exit and take a separate taxi"
                        onChange={(e) => changeField({ route: e.target.value })}
                      />
                      <Choice
                        checked={f.independent}
                        onChange={(independent) => changeField({ independent })}
                      >
                        This estimate works independently of my other bookings.
                      </Choice>
                      {!f.independent && (
                        <Notice>
                          This arrival stays conditional. Add an independent way to get there when you have
                          one.
                        </Notice>
                      )}
                    </>
                  )}
                </section>
              )}
              {!conflict && (
                <section className="panel stack">
                  <h2>When must you act?</h2>
                  {f.actionQuote && <blockquote className="source-text">{f.actionQuote}</blockquote>}
                  <div className="fields">
                    <Field label="Action">
                      <select
                        value={f.doing}
                        onChange={(e) => changeField({ doing: e.target.value as Doing }, 'action')}
                      >
                        <option value="change">Request change</option>
                        <option value="notify">Notify late arrival</option>
                        <option value="check">Check with provider</option>
                      </select>
                    </Field>
                    <Field label="When it applies">
                      <select
                        value={f.trigger}
                        onChange={(e) =>
                          changeField({ trigger: e.target.value as Rule['trigger'] }, 'action')
                        }
                      >
                        <option value="late">Only if running late</option>
                        <option value="always">Even if on time</option>
                      </select>
                    </Field>
                  </div>
                  <Field label="Deadline wording">
                    <select
                      value={f.op}
                      onChange={(e) => changeField({ op: e.target.value as Op }, 'action')}
                    >
                      <option value="before">Before · strict</option>
                      <option value="by">By · exact instant included</option>
                      {f.pickup === 'fixed' && (
                        <>
                          <option value="more">More than … minutes before pickup</option>
                          <option value="least">At least … minutes before pickup</option>
                        </>
                      )}
                    </select>
                  </Field>
                  {linked ? (
                    <>
                      <TextField
                        label={relativeLabel(f.op) + ' this many minutes before pickup'}
                        value={f.lead}
                        inputMode="numeric"
                        onChange={(e) => changeField({ lead: e.target.value }, 'action')}
                      />
                      {time ? (
                        <Notice>
                          {f.due.time} − {f.lead} min = {dateTime(time)}.{' '}
                          {f.op === 'least' ? 'Includes that instant.' : 'Strictly before this time.'}
                        </Notice>
                      ) : (
                        <p>Confirm a fixed pickup time and the number of minutes first.</p>
                      )}
                    </>
                  ) : (
                    <TimeFields
                      title="Action deadline"
                      value={f.action}
                      change={(action) => changeField({ action }, 'action')}
                    />
                  )}
                  {lines.length > 1 && (
                    <Field label="Supporting words for the action">
                      <select
                        value={f.actionQuote}
                        onChange={(e) => changeField({ actionQuote: e.target.value }, 'action')}
                      >
                        <option value="">Full excerpt</option>
                        {lines.map((line, i) => (
                          <option key={i} value={line}>
                            {line}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                  {unusual && (
                    <Choice checked={f.unusual} onChange={(unusual) => changeField({ unusual })}>
                      The action deadline really is after the required arrival.
                    </Choice>
                  )}
                  <Choice checked={f.confirmed} onChange={(confirmed) => changeField({ confirmed })}>
                    I checked the action, date, time and zone against these words.
                  </Choice>
                  {!f.confirmed && (
                    <Field label="If the deadline stays unconfirmed">
                      <select
                        value={unknown(f.reason)}
                        onChange={(e) => changeField({ reason: e.target.value as Reason })}
                      >
                        {Object.entries(reasonLabels)
                          .filter(([k]) => k !== 'none')
                          .map(([key, label]) => (
                            <option key={key} value={key}>
                              {label}
                            </option>
                          ))}
                      </select>
                    </Field>
                  )}
                </section>
              )}
            </>
          )}
        </>
      )}
      <div className="stack tight form-end">
        <p className="hint row">
          <ShieldCheck size={16} />
          Only confirmed rules can create a deadline. Nothing is sent to a provider.
        </p>
        <div className="actions">
          <Button disabled={disabled || conflict} onClick={() => submit()} busy={pending && 'Saving…'}>
            <Check size={17} />
            {existing ? 'Save booking' : 'Use this booking'}
          </Button>
          <Button variant="secondary" disabled={disabled} onClick={() => submit(true)}>
            Keep as unknown
          </Button>
          {skip && (
            <Button
              variant="text"
              onClick={() => {
                protection.allow()
                skip()
              }}
            >
              Skip for now
            </Button>
          )}
          {existing && (
            <Button variant="danger" disabled={disabled} onClick={() => remove(true)}>
              <Trash2 size={16} />
              Remove
            </Button>
          )}
        </div>
      </div>
      {protection.dialog}
      {askRemove && existing && (
        <Confirm
          title="Remove this booking?"
          cancel={() => remove(false)}
          accept="Remove booking"
          confirm={() => {
            protection.allow()
            if (t && change)
              change(command(bookingPath(t, existing), { confirm: true }, was.current, 'DELETE'), () => {
                protection.allow()
                goto('bookings', undefined, true)
              })
            else {
              save?.({ ...newTerms(), label: '' })
            }
          }}
        >
          <p>
            {existing.label}, its excerpt and current task will be removed. Earlier summary events may remain.
          </p>
        </Confirm>
      )}
      {confirmUnknown && (
        <Confirm
          title="Keep without a deadline?"
          danger={false}
          cancel={() => setUnknown(false)}
          confirm={() => {
            setUnknown(false)
            submit(true, true)
          }}
          accept="Keep as unknown"
        >
          <p>
            Keep only the label, booking type, redacted excerpt and what’s missing. Timing and current
            responsibility will be cleared.
          </p>
        </Confirm>
      )}
      {missingRule && (
        <Confirm
          title="Leave this action unconfirmed?"
          danger={false}
          cancel={() => setMissingRule(false)}
          confirm={() => {
            setMissingRule(false)
            submit(false, true)
          }}
          accept="Continue without deadline"
        >
          <p>Only the checked arrival information will be used. The action won’t get a countdown.</p>
        </Confirm>
      )}
    </div>
  )
}

export function BookingList({ children }: { children?: React.ReactNode }) {
  const { plan, role, t, goto, now } = useSpace()
  return (
    <div className="stack">
      <Title
        nested={!!t}
        kicker={t ? 'Saved trip' : 'Temporary check'}
        sub={
          plan.bookings.length
            ? `${plan.bookings.length} of ${t ? 8 : 3} bookings used.${role === 'companion' ? ' Only the owner can edit terms.' : ''}`
            : 'Paste a line about changes, pickup or late arrival.'
        }
      >
        {plan.bookings.length ? 'Bookings' : 'Which booking might you miss?'}
      </Title>
      {children}
      {plan.bookings.map((b) => (
        <div key={b.id} className="panel stack tight">
          <div className="spread">
            <h3>{b.label}</h3>
            <span className="chip">
              <FileCheck2 size={16} />
              {b.rule ? 'Checked rule' : reasonLabels[b.reason]}
            </span>
          </div>
          <blockquote>{b.source || 'No terms supplied'}</blockquote>
          <div className="actions">
            <Button variant="text" data-restore={b.id} onClick={() => goto('detail', b.id)}>
              View decision
            </Button>
            {role === 'owner' && (
              <Button variant="text" onClick={() => goto('edit', b.id)}>
                Edit booking
              </Button>
            )}
          </div>
        </div>
      ))}
      {role === 'owner' && plan.bookings.length < (t ? 8 : 3) && (
        <Button onClick={() => goto('new')}>
          <Plus size={17} />
          Add booking
        </Button>
      )}
      {!t && (
        <div className="actions">
          <Button variant="text" onClick={() => goto('setup')}>
            Paste more terms
          </Button>
          <Button variant="text" onClick={() => goto('decisions')}>
            View decisions
          </Button>
          {plan.arrival && plan.arrival.ms <= now && (
            <Notice tone="warn">
              Your arrival estimate is in the past. Confirm that it’s still correct.
            </Notice>
          )}
        </div>
      )}
    </div>
  )
}
