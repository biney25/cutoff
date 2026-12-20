import { HOSTED } from './hosted'
import { TravelArt } from './travel-art'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AlarmClock,
  ArrowLeftRight,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  FileCheck2,
  History,
  Info,
  MessageSquareText,
  PenLine,
  PlaneLanding,
  Plus,
  ShieldCheck,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import {
  BIcon,
  Button,
  Back,
  useDirty,
  Confirm,
  CopyButton,
  Field,
  Loading,
  Modal,
  Notice,
  ShareLinks,
  Unavailable,
} from './ui'
import { bookingPath, status, useSpace } from './workspace'
import {
  acknowledged,
  canCompose,
  deadline,
  decide,
  difference,
  draftMessage,
  inclusive,
  intent,
  operator,
  rank,
  relative,
  relativeLabel,
  reportTitle,
} from '../../packages/domain/decide'
import {
  type Booking,
  type Decision,
  type Group,
  type Outcome,
  type Role,
  roleName,
  outcomeText,
} from '../../packages/domain/types'
import { allowedOutcomes } from '../../packages/domain/work'
import { dateTime, describe, local, remaining, shortDate, type Moment } from '../../packages/domain/time'
import { command, get, message, muse } from './api'
import { useAssist } from './assist-info'

const groupName: Record<Group, string> = {
  timed: 'Act soon',
  unknown: 'Needs checking',
  passed: 'Window passed',
  fits: 'Fits if',
  reported: 'Reported',
}
export function Status({ d }: { d: Decision }) {
  const { now, trusted } = useSpace()
  const Icon = {
    timed: Clock3,
    unknown: Info,
    passed: AlarmClock,
    fits: CheckCircle2,
    reported: MessageSquareText,
  }[d.group]
  const label =
    d.group === 'timed' && d.obligation && trusted
      ? remaining(d.obligation.cutoff, now, d.obligation.inclusive)
      : d.group === 'fits'
        ? difference(d)
        : d.group === 'reported'
          ? reportTitle(d.b)
          : d.group === 'timed'
            ? 'Check time'
            : groupName[d.group]
  return (
    <span
      className={
        'chip ' +
        { timed: 'urgency', passed: 'urgency', unknown: 'warning', fits: 'good', reported: 'info' }[d.group]
      }
    >
      <Icon size={15} />
      {label}
    </span>
  )
}
export function At({ value, tiny = false }: { value: Moment; tiny?: boolean }) {
  return (
    <time dateTime={new Date(value.ms).toISOString()} title={dateTime(value)} aria-label={dateTime(value)}>
      {tiny ? value.time : dateTime(value)}
    </time>
  )
}
export function Arrival({ children }: { children?: ReactNode }) {
  const { plan, mode, goto } = useSpace()
  const a = plan.arrival
  return (
    <div className="arrival-bar">
      <PlaneLanding size={22} />
      <div>
        <div className="micro">Estimated arrival {plan.place && '· ' + plan.place}</div>
        {a ? (
          <div className="arrival-value">
            {plan.baseline && a.ms !== plan.baseline.ms && (
              <>
                <del title={dateTime(plan.baseline!)}>
                  {describe(plan.baseline.ms, a, plan.baseline.zone)}
                </del>
                <ArrowRight size={15} />
              </>
            )}
            <b key={a.ms}>
              <At tiny value={a} />
            </b>
            <span>
              {shortDate(a.date, true)} · {a.zone.replaceAll('_', ' ')} (UTC{a.offset})
            </span>
          </div>
        ) : (
          <p>Arrival time unknown</p>
        )}
      </div>
      <Button variant="secondary" className="sm" onClick={() => goto(a ? 'compare' : 'arrival')}>
        <ArrowLeftRight size={16} />
        {a ? 'Compare arrival' : 'Add arrival'}
      </Button>
      {mode === 'sample' && <span className="sr-only">Simulated time</span>}
      {children}
    </div>
  )
}
export function BookLine({
  d,
  active = false,
  summary = false,
}: {
  d: Decision
  active?: boolean
  summary?: boolean
}) {
  const { goto, t } = useSpace()
  return (
    <button
      className={'book-line ' + (active ? 'selected' : '')}
      data-restore={d.b.id}
      aria-current={active || undefined}
      onClick={() => goto('detail', d.b.id)}
    >
      <BIcon type={d.b.type} />
      <span className="book-summary">
        <strong>{d.b.label}</strong>
        <span>
          {d.group === 'timed'
            ? intent(d.obligation!.kind, d.b) + ' ' + deadline(d.b)
            : d.group === 'fits'
              ? d.why
              : d.group === 'reported'
                ? roleName(d.b.work.report?.by) + ' · provider status unknown'
                : d.headline}
        </span>
        {t && d.obligation && (
          <small>
            {roleName(d.b.work.holder)}
            {d.b.work.holder ? ' · ' + status(d) : ''}
          </small>
        )}
        {summary && <small>{d.b.source || 'Terms missing'}</small>}
      </span>
      <Status d={d} />
      <ChevronRight size={17} />
    </button>
  )
}
function Person({ d }: { d: Decision }) {
  const { t, role } = useSpace()
  if (!t) return null
  const w = d.b.work
  if (w.report)
    return (
      <p className="holder">
        <UserRound size={16} />
        Reported by {roleName(w.report.by, role)} · {outcomeText[w.report.outcome]}
      </p>
    )
  if (!d.obligation) return null
  return (
    <div className="holder">
      <UserRound size={16} />
      {roleName(w.holder, role)}
      {w.holder && ' · ' + status(d)}
    </div>
  )
}
function Correction({ d }: { d: Decision }) {
  const { t, goto } = useSpace()
  const w = d.b.work
  const prev = w.previous ?? w.accepted
  if (!t || !d.obligation || !prev || acknowledged(d) || !d.b.rule) return null
  const old = local(prev.cutoff, d.b.rule.at.zone)
  const passed = d.group === 'passed' && prev.phase === 'open'
  return (
    <div className="correction">
      <strong>
        {passed
          ? 'Window closed · check options'
          : prev.cutoff !== d.obligation.cutoff
            ? 'Deadline changed · review again'
            : 'New review needed'}
      </strong>
      <div className="row">
        <del>
          {prev.inclusive ? 'by' : 'before'} {old.time}
        </del>
        <ArrowRight size={15} />
        <b>{deadline(d.b)}</b>
      </div>
      <span>{roleName(prev.by)} accepted the earlier terms. That acknowledgment no longer applies.</span>
      <button className="inline-link" onClick={() => goto('history')}>
        View history
      </button>
    </div>
  )
}
export function DecisionCard({ d, detail = false }: { d: Decision; detail?: boolean }) {
  const { plan, t, goto, role, mode, waiting } = useSpace()
  const { b } = d
  const at = b.rule?.at
  const timed = d.group === 'timed'
  const closed = d.group === 'passed'
  const hasReport = !!b.work.report
  const unknown = d.group === 'unknown'
  const fits = d.group === 'fits'
  return (
    <section className={'decision ' + d.group} aria-label={b.label}>
      <div className="spread">
        <div className="row">
          <BIcon type={b.type} />
          <strong>{b.label}</strong>
        </div>
        <Status d={d} />
      </div>
      {d.tie && <span className="micro">Same deadline as another booking</span>}
      <h2>
        {d.headline}
        {timed && at && (
          <>
            {' '}
            <span key={at.ms}>
              {operator(b.rule!.op)} <At value={at} tiny />
            </span>
          </>
        )}
      </h2>
      {(timed || closed) && at && (
        <div className="absolute">
          <CalendarDays size={15} />
          {closed ? 'Closed ' + deadline(b) + ' · ' : ''}
          {shortDate(at.date, true)} · {at.zone.replaceAll('_', ' ')} (UTC{at.offset})
        </div>
      )}
      <p className="reason">
        {d.why}
        {d.margin !== undefined && !fits && !hasReport && <b className="margin-tag"> · {difference(d)}</b>}
      </p>
      {fits && (
        <p className="assumption">
          If you allow {b.minutes} min · {b.route}
          {!b.rule ? ' · Change terms still unknown.' : ''}
        </p>
      )}
      {unknown && <p className="question">{d.question}</p>}
      {closed && <p className="hint">Check options directly. The original request window has passed.</p>}
      {timed && b.rule && (
        <div className="source-mini">
          <FileCheck2 size={17} />
          <span>“{b.rule.quote}”</span>
        </div>
      )}
      {!t && timed && (
        <div className="holder">
          <UserRound size={16} />
          {mode === 'sample' ? 'Example traveler' : 'You · temporary check'}
        </div>
      )}
      <Person d={d} />
      <Correction d={d} />
      {b.work.priorReport && (
        <Notice tone="warn">
          Earlier report by {roleName(b.work.priorReport.by, role)} ·{' '}
          {outcomeText[b.work.priorReport.outcome]}. Check before contacting again.
        </Notice>
      )}
      {!!waiting && (
        <p className="hint">
          First among checked bookings · {waiting} still to check. An earlier deadline may be missing.
        </p>
      )}
      <div className="decision-actions">
        <Responsibility d={d} />
        {!detail && (
          <Button variant="text" data-restore={b.id} onClick={() => goto('detail', b.id)}>
            {unknown ? 'Check terms' : 'Why this decision?'} <ChevronRight size={17} />
          </Button>
        )}
      </div>
      {detail && (
        <div className="actions detail-options">
          {detail && t && role === 'owner' && (
            <Button className="edit-terms" variant="text" onClick={() => goto('edit', b.id)}>
              <PenLine size={16} />
              Edit booking terms
            </Button>
          )}
          {detail && mode === 'check' && (
            <Button variant="text" onClick={() => goto('edit', b.id)}>
              <PenLine size={16} />
              Edit booking
            </Button>
          )}
          {detail && plan.arrival && (
            <Button variant="text" onClick={() => goto('compare', b.id)}>
              <ArrowLeftRight size={16} />
              Compare arrival
            </Button>
          )}
        </div>
      )}
    </section>
  )
}
function Responsibility({ d }: { d: Decision }) {
  const { role, mode, t, goto, fresh, pending, change } = useSpace()
  const [dialog, open] = useState<
    '' | 'assign' | 'report' | 'take' | 'acknowledge' | 'mistake' | 'close' | 'follow'
  >('')
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [target, setTarget] = useState<Role | null>(null)
  const b = d.b,
    w = b.work,
    ob = d.obligation
  const shared = t?.shared ?? false
  const owner = role === 'owner'
  const allowed = canCompose(d, shared, role)
  const myTurn = !!ob && w.holder === role
  const isAck = acknowledged(d)
  const previous = !!(w.previous || w.accepted)
  const disabled = !fresh || pending
  function done() {
    open('')
    setOutcome(null)
  }
  function post(task: string, body: object) {
    if (!t || disabled || !change) return
    change(command(bookingPath(t, b) + '/' + task, body, t.rev), done)
  }
  const draft = (
    <Button disabled={disabled} onClick={() => goto('message', b.id)}>
      <MessageSquareText size={17} />
      {mode === 'sample'
        ? 'Sample message'
        : d.group === 'unknown' || ob?.kind === 'conditional'
          ? 'Prepare question'
          : 'Prepare message'}
    </Button>
  )
  if (!t) return draft
  if (w.report) {
    const canReview = role === w.report.by || owner
    return (
      <div className="stack tight">
        <p className="hint">Provider status unknown. A traveler’s report doesn’t confirm a new booking.</p>
        {canReview && (
          <div className="actions">
            <Button disabled={disabled} onClick={() => open(w.report!.closed ? 'follow' : 'close')}>
              {w.report.closed ? 'Needs follow-up' : 'Check reply'}
            </Button>
            <Button variant="text" disabled={disabled} onClick={() => open('mistake')}>
              Correct report
            </Button>
          </div>
        )}
        {dialog && (
          <Confirm
            title={
              dialog === 'mistake'
                ? 'Reported by mistake?'
                : dialog === 'close'
                  ? 'Finish following up?'
                  : 'Reopen follow-up?'
            }
            danger={dialog === 'mistake'}
            cancel={done}
            accept={
              pending
                ? 'Saving…'
                : dialog === 'mistake'
                  ? 'Correct report'
                  : dialog === 'close'
                    ? 'I’ve finished following up'
                    : 'Needs follow-up'
            }
            confirm={() =>
              dialog === 'mistake'
                ? post('reopen', { version: w.version, reason: 'mistake' })
                : post('follow-up', { version: w.version, closed: dialog === 'close' })
            }
          >
            <p>
              {dialog === 'mistake'
                ? 'The report stays in history. The current task will require fresh review.'
                : 'Check the original booking channel for a reply. This only updates your own tracking. It cannot confirm a provider response.'}
            </p>
          </Confirm>
        )}
      </div>
    )
  }
  return (
    <div className="responsibility">
      <div className="actions">
        {allowed && draft}
        {ob && owner && !w.holder && (
          <Button
            variant={allowed ? 'secondary' : 'primary'}
            disabled={disabled}
            onClick={() => open('take')}
          >
            I’ll handle this deadline
          </Button>
        )}
        {ob && myTurn && !isAck && (
          <Button disabled={disabled} onClick={() => open('acknowledge')}>
            {previous ? 'Review new deadline' : 'I’ll handle it'}
          </Button>
        )}
        {ob && myTurn && isAck && (
          <Button variant="secondary" disabled={disabled} onClick={() => open('report')}>
            Record what happened
          </Button>
        )}
        {ob && owner && shared && (
          <Button
            variant="secondary"
            disabled={disabled}
            onClick={() => {
              setTarget(w.holder ?? 'companion')
              open('assign')
            }}
          >
            <UsersRound size={17} />
            {w.holder ? 'Change holder' : 'Assign companion'}
          </Button>
        )}
        {!ob && !owner && <span className="hint">Owner needs to check this.</span>}
        {w.priorReport && owner && (
          <Button variant="text" disabled={disabled} onClick={() => open('mistake')}>
            Correct earlier report
          </Button>
        )}
      </div>
      {ob && !allowed && !myTurn && (
        <p className="hint">
          {!w.holder
            ? 'The owner needs to assign this deadline.'
            : isAck
              ? roleName(w.holder) + ' is handling this. Only they can copy or report.'
              : 'Waiting for ' + roleName(w.holder).toLowerCase() + ' to acknowledge.'}
        </p>
      )}
      {dialog === 'assign' && (
        <Modal title="Who will handle it?" close={done} locked={pending}>
          <div className="stack">
            <p>
              {d.headline} · {deadline(b)}. A new holder must accept before reporting.
            </p>
            {(['companion', 'owner', null] as const).map((v) => (
              <label key={v ?? 'clear'} className="choice">
                <input type="radio" checked={target === v} onChange={() => setTarget(v)} name="holder" />
                {v ? roleName(v, role) : 'Clear assignment'}
              </label>
            ))}
            <Button
              disabled={disabled || w.holder === target}
              onClick={() => post('assign', { target, observed: ob })}
            >
              Save assignment
            </Button>
          </div>
        </Modal>
      )}
      {(dialog === 'take' || dialog === 'acknowledge') && ob && (
        <Modal
          title={previous ? 'Review this change' : 'Accept responsibility'}
          close={done}
          locked={pending}
        >
          <div className="stack">
            <Correction d={d} />
            <h3>
              {d.headline}
              {d.group === 'timed' ? ' ' + deadline(b) : ''}
            </h3>
            <p>
              <At value={b.rule!.at} />
            </p>
            <blockquote>{b.rule!.quote}</blockquote>
            <p>Only you will be responsible for this version. You still need to act outside Cutoff.</p>
            <Button disabled={disabled} onClick={() => post(dialog, { observed: ob })}>
              {d.group === 'passed' ? 'I’ll check options' : 'I’ll handle it ' + deadline(b)}
            </Button>
          </div>
        </Modal>
      )}
      {dialog === 'report' && (
        <Modal title="What happened?" close={done} locked={pending}>
          <div className="stack">
            <p>
              {b.label} · {deadline(b)}. Record only what you did. If no one answered, leave this open.
            </p>
            <fieldset>
              <legend>Choose your report</legend>
              {allowedOutcomes(d).map((v) => (
                <label key={v} className="choice">
                  <input type="radio" name="outcome" checked={v === outcome} onChange={() => setOutcome(v)} />
                  {outcomeText[v]}
                </label>
              ))}
            </fieldset>
            <p className="hint">This records a traveler’s action. The provider status remains unknown.</p>
            <Button
              disabled={!outcome || disabled}
              onClick={() => post('report', { observed: ob, outcome, confirm: true })}
            >
              Confirm report
            </Button>
          </div>
        </Modal>
      )}
      {dialog === 'mistake' && (
        <Confirm
          title="Correct the earlier report?"
          cancel={done}
          confirm={() => post('reopen', { version: w.version, reason: 'mistake' })}
          accept="Reported by mistake"
        >
          <p>Keep the correction in history and review the current obligation again.</p>
        </Confirm>
      )}
    </div>
  )
}
export function Evidence({ d, children }: { d: Decision; children?: ReactNode }) {
  const { plan, role, t, mode, goto } = useSpace()
  const { b } = d
  const rule = b.rule
  const a = plan.arrival
  const review = b.ruleReview ?? b.requirementReview
  const [ask, setAsk] = useState('')
  return (
    <aside className="panel evidence stack">
      <div className="spread">
        <h2>Why this decision?</h2>
        <FileCheck2 size={21} />
      </div>
      {b.source ? (
        <div className="quote">
          <div className="micro">
            {mode === 'sample' || review?.by === 'example' ? 'Example terms' : 'Booking excerpt'}
          </div>
          <blockquote>{b.source}</blockquote>
          <small>
            {rule
              ? 'Checked against excerpt'
              : b.required
                ? 'Arrival checked · contact rule unclear'
                : d.adjusted
                  ? 'Flight adjustment checked'
                  : 'Needs checking'}
            {review && (
              <>
                {' '}
                · {roleName(review.by, role)}
                {review.by !== 'example' && ' · ' + new Date(review.at).toLocaleString('en-GB')}
              </>
            )}
          </small>
        </div>
      ) : (
        <Notice tone="warn">No booking terms supplied.</Notice>
      )}
      <dl className="math">
        {a && (
          <>
            <dt>Arrival estimate</dt>
            <dd>
              <At value={a} />
            </dd>
          </>
        )}
        {b.type === 'transfer' && (
          <>
            <dt>Pickup rule</dt>
            <dd>
              {b.pickup === 'adjusts'
                ? 'Adjusts with flight · ' +
                  (b.condition === 'applies' ? 'condition confirmed' : 'confirm condition')
                : b.pickup === 'fixed'
                  ? 'Fixed time'
                  : 'Unclear'}
            </dd>
          </>
        )}
        {b.minutes !== null && (
          <>
            <dt>Allowance</dt>
            <dd>
              {b.minutes} min · {b.route}
              {!b.independent ? ' · dependent' : ''}
            </dd>
          </>
        )}
        {d.ready && (
          <>
            <dt>Ready about</dt>
            <dd>
              <At value={d.ready} />
            </dd>
          </>
        )}
        {b.required && (
          <>
            <dt>Arrive by</dt>
            <dd>
              <At value={b.required} />
            </dd>
          </>
        )}
        {d.margin !== undefined && (
          <>
            <dt>Margin</dt>
            <dd>
              <b>{difference(d)}</b>
            </dd>
          </>
        )}
        {rule && (
          <>
            <dt>Action rule</dt>
            <dd>
              {intent(rule.doing, b)} {operator(rule.op)} <At value={rule.at} /> ·{' '}
              {rule.trigger === 'late' ? 'if late' : 'even if on time'}
            </dd>
          </>
        )}
      </dl>
      {rule && relative(rule.op) && (
        <p className="hint">
          {relativeLabel(rule.op)} {rule.lead} min before pickup. {b.required?.time} − {rule.lead} min ={' '}
          {rule.at.time} · {inclusive(rule.op) ? 'includes that exact instant' : 'strictly before'}.
        </p>
      )}
      {d.group === 'fits' && (
        <p className="hint">
          This depends on your estimate. Cutoff doesn’t check road conditions or availability.
        </p>
      )}
      {mode !== 'sample' && (
        <details>
          <summary>
            Ask about this <ChevronDown size={17} />
          </summary>
          <div className="stack tight">
            <div className="actions">
              <Button variant="soft" onClick={() => setAsk('why')}>
                Why now?
              </Button>
              <Button variant="soft" onClick={() => setAsk('ask')}>
                What should I ask?
              </Button>
              <Button variant="soft" onClick={() => setAsk('called')}>
                I called already
              </Button>
            </div>
            {ask && (
              <Notice>
                {ask === 'why'
                  ? (d.obligation ? 'Ordered by the contact deadline, ' + deadline(b) + '. ' : '') + d.why
                  : ask === 'ask'
                    ? draftMessage(d, true)
                    : t
                      ? 'Only the current acknowledged holder can record an outcome. Use “Record what happened” in this decision.'
                      : HOSTED
                        ? 'You can record a call in a saved trip in the local version.'
                        : 'Save this check to record a call. Nothing has been reported yet.'}
              </Notice>
            )}
          </div>
        </details>
      )}
      {children}
      {t && mode === 'practice' && <PolicyCheck b={b} />}
      {t && (
        <Button variant="text" onClick={() => goto('history')}>
          <History size={17} />
          View history
        </Button>
      )}
    </aside>
  )
}
function PolicyCheck({ b }: { b: Booking }) {
  const { t, fresh } = useSpace()
  const [open, setOpen] = useState(false)
  const result = useQuery({
    queryKey: ['policy', t!.id, b.id, t!.rev],
    enabled: open && fresh,
    queryFn: () =>
      get<{
        engine: string
        bundleId: string
        allowed: boolean
        role: Role
        rev: number
        actionVersion: number
        ref: string
        reason: string
        aws?: { decision: 'allow' | 'deny' | 'unavailable'; engine: string }
      }>(bookingPath(t!, b) + '/access'),
  })
  const r = result.data
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)} className="proof">
      <summary>
        <ShieldCheck size={18} />
        View access check <ChevronDown size={17} />
      </summary>
      {open &&
        (!fresh ? (
          <p>Refresh the trip first.</p>
        ) : result.isPending ? (
          <Loading label="Checking access" />
        ) : !r ? (
          <Notice tone="error">{message(result.error)}</Notice>
        ) : (
          <div className="stack tight">
            <div className="micro">Local · AWS open-source Cedar</div>
            <h3>Report · {r.allowed ? 'Allow' : 'Deny'}</h3>
            <p>{r.reason}</p>
            <span>
              {roleName(r.role)} · Trip v{r.rev} · Task v{r.actionVersion}
            </span>
            {r.aws && (
              <p className="aws-check">
                <span className="micro">AWS cloud · {r.aws.engine}</span>
                <br />
                {r.aws.decision === 'unavailable'
                  ? 'Not reachable right now. The local decision above still applies.'
                  : `Report · ${r.aws.decision === 'allow' ? 'Allow' : 'Deny'} · ${
                      (r.aws.decision === 'allow') === r.allowed
                        ? 'matches local Cedar'
                        : 'differs from local Cedar'
                    }`}
              </p>
            )}
            <small>
              {r.engine} · Policy {r.bundleId}
              <br />
              Read-only preview · Ref {r.ref}
            </small>
          </div>
        ))}
    </details>
  )
}
export function Decisions({ detail = false, extra }: { detail?: boolean; extra?: ReactNode }) {
  const { plan, now, current, goto, role, mode, t, waiting } = useSpace()
  const list = rank(plan, now)
  const selected = detail ? list.find((d) => d.b.id === current) : list[0]
  const follow = list.filter((d) => d.b.work.report && !d.b.work.report.closed)
  const [compact, setCompact] = useState(() => matchMedia('(max-width:767px)').matches)
  useEffect(() => {
    const query = matchMedia('(max-width:767px)')
    const resize = () => setCompact(query.matches)
    query.addEventListener('change', resize)
    return () => query.removeEventListener('change', resize)
  }, [])
  if (detail && !selected)
    return (
      <div className="stack">
        <Notice>This booking is no longer available.</Notice>
        <Back onClick={() => goto('bookings')}>Back to bookings</Back>
      </div>
    )
  return (
    <div className="stack decision-stack">
      {!detail && (!compact || !selected) && <Arrival>{extra}</Arrival>}
      {detail && <Back onClick={() => goto('decisions')}>All decisions</Back>}
      {detail && extra}
      {!selected ? (
        <div className="panel stack">
          <h2>Which booking might you miss?</h2>
          <p>Look for a line about changes, notice or the latest arrival.</p>
          {role === 'owner' && (
            <Button onClick={() => goto('new')}>
              <Plus size={17} />
              Add booking
            </Button>
          )}
        </div>
      ) : (
        <>
          {!detail && (
            <div className="spread decision-label">
              <h2 className="micro">
                {selected.group === 'timed'
                  ? 'First to act on'
                  : selected.group === 'passed'
                    ? 'Check options now'
                    : selected.group === 'unknown'
                      ? 'First to check'
                      : 'Your decisions'}
              </h2>
              <div className="counts">
                {(['passed', 'unknown', 'reported'] as Group[]).map((group) => {
                  const items = list.filter((d) => d.group === group)
                  return items.length ? (
                    <button key={group} onClick={() => goto('detail', items[0].b.id)}>
                      {items.length}{' '}
                      {group === 'passed' ? 'passed' : group === 'reported' ? 'reported' : 'to check'}
                    </button>
                  ) : null
                })}
              </div>
            </div>
          )}
          <div className={'decision-layout ' + (detail ? 'single-detail' : '')}>
            <div className="stack list-col">
              <DecisionCard
                d={selected}
                detail={detail}
                key={selected.b.id + '-' + (t?.rev ?? 0) + '-' + selected.group}
              />
              {!detail && compact && <Arrival>{extra}</Arrival>}
              {!!waiting && (
                <Button variant="secondary" onClick={() => goto('review')}>
                  Check next booking <ArrowRight size={16} />
                </Button>
              )}
              {!detail && list.length > 1 && (
                <section className="others">
                  <h3>
                    Other bookings <span>{list.length - 1}</span>
                  </h3>
                  {list.slice(1).map((d) => (
                    <BookLine key={d.b.id} d={d} />
                  ))}
                </section>
              )}
              {!detail && !!follow.length && (
                <p className="hint">
                  {follow.length} {follow.length === 1 ? 'report needs' : 'reports need'} follow-up. Check the
                  original booking channel.
                </p>
              )}
              {!detail && mode !== 'sample' && (
                <div className="actions">
                  {role === 'owner' && plan.bookings.length < (t ? 8 : 3) && (
                    <Button variant="secondary" onClick={() => goto('new')}>
                      <Plus size={17} />
                      Add booking
                    </Button>
                  )}
                  {!t && !HOSTED && (
                    <Button variant="text" onClick={() => goto('save')}>
                      <UsersRound size={17} />
                      Save &amp; share
                    </Button>
                  )}
                </div>
              )}
            </div>
            <div className="evidence-col">
              <Evidence d={selected} key={selected.b.id} />
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export function MessageEditor() {
  const { plan, current, now, t, mode, fresh, role, refresh, goto } = useSpace()
  const b = plan.bookings.find((b) => b.id === current)
  const d = b && decide(b, plan.arrival, now)
  const [text, setText] = useState(() => (d ? draftMessage(d) : ''))
  const [shorter, setShort] = useState(false)
  const [issue, setIssue] = useState('')
  const [waiting, setWaiting] = useState(false)
  const origin = useRef({ rev: t?.rev, phase: d?.obligation?.phase, template: text })
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const stale =
    !d ||
    origin.current.rev !== t?.rev ||
    origin.current.phase !== d.obligation?.phase ||
    !canCompose(d, !!t?.shared, role)
  const example = mode === 'sample'
  const { labels: ai, canText } = useAssist(!example)
  const draftGuard = useDirty(text !== origin.current.template && !stale && !example, undefined, {
    title: 'Discard your draft?',
    description: 'Edits to this message aren’t saved.',
  })
  if (!b || !d) return <Unavailable privatePage={!!t} />
  const close = () => goto('detail', b.id)
  async function shorten() {
    setIssue('')
    setWaiting(true)
    const signal = (controller.current = new AbortController()).signal
    try {
      const r = await muse(
        { turn: crypto.randomUUID(), task: 'shorten', note: 'Make this shorter', excerpts: [] },
        signal,
      )
      if (!signal.aborted && r.variant === 'short') setText(draftMessage(d!, true))
    } catch (e) {
      if (!signal.aborted) setIssue(message(e))
    } finally {
      setWaiting(false)
    }
  }
  return (
    <section className="stack message-view">
      <Back onClick={close}>Back to booking</Back>
      <div className="decision-layout single-detail">
        <div className="panel stack">
          <div className="spread">
            <h2 className="message-title">
              <TravelArt item="paper" />
              {example ? 'Sample message' : 'Prepare a message'}
            </h2>
            <Status d={d} />
          </div>
          <h3>
            {b.label} {d.obligation ? '· ' + deadline(b) : ''}
          </h3>
          {stale ? (
            <Notice tone="warn">
              The trip or deadline changed. Don’t send an old copy.{' '}
              <Button variant="text" onClick={() => goto('detail', b.id)}>
                Review the latest terms
              </Button>
            </Notice>
          ) : (
            <>
              <p>
                {example
                  ? 'This is a fictional draft. Try the shorter version or copy it to see how it works.'
                  : 'Edit before copying. Leave out names, contact details and booking codes.'}
              </p>
              {!example && b.type === 'transfer' && (
                <p className="hint">
                  Use the change contact listed in the booking. If none is named, ask in the original booking
                  channel.
                  {b.rule && /\bwait(?:ing)?\b/i.test(b.source) && (
                    <>
                      {' '}
                      This check uses the {b.rule.at.time} cutoff. Ask whether waiting time also extends the
                      change window.
                    </>
                  )}
                </p>
              )}
              <Field label="Message">
                <textarea
                  rows={6}
                  maxLength={1000}
                  readOnly={example}
                  value={text}
                  onChange={(e) => {
                    controller.current?.abort()
                    setText(e.target.value)
                  }}
                />
              </Field>
              <div className="actions">
                {(example || canText) && (
                  <Button
                    variant="text"
                    busy={waiting && 'Shortening…'}
                    onClick={() => {
                      if (example) {
                        setShort(!shorter)
                        setText(draftMessage(d, !shorter))
                      } else void shorten()
                    }}
                  >
                    {example
                      ? shorter
                        ? 'Full version'
                        : 'Shorter version'
                      : `Make shorter · sends instruction only to ${ai.provider}`}
                  </Button>
                )}
                {!example && (
                  <Button
                    variant="text"
                    onClick={() => {
                      controller.current?.abort()
                      setText(draftMessage(d))
                    }}
                  >
                    Reset
                  </Button>
                )}
              </div>
              {issue && (
                <Notice tone="warn">
                  {issue}{' '}
                  <button className="inline-link" onClick={() => setText(draftMessage(d, true))}>
                    Use short template
                  </button>
                </Notice>
              )}
              <CopyButton
                disabled={!fresh}
                text={text}
                label="Copy message"
                success={
                  example
                    ? 'Sample copied. Nothing was sent.'
                    : 'Copied. Send it yourself in the original booking channel.'
                }
              />
              {!example && fresh && <ShareLinks text={text} subject={`Delayed arrival: ${b.label}`} />}
              <p className="hint">
                {example
                  ? 'Cutoff won’t send this or mark it complete. Provider status is unknown.'
                  : 'Cutoff won’t send this or mark it complete. WhatsApp and email open your own app with the text filled in, and you choose who gets it. Provider status is unknown.'}
              </p>
              {t && d.obligation && acknowledged(d) && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    draftGuard.allow()
                    goto('detail', b.id)
                  }}
                >
                  Return to record what happened
                </Button>
              )}
              {!fresh && (
                <Button variant="text" onClick={() => refresh?.()}>
                  Refresh before copying
                </Button>
              )}
            </>
          )}
        </div>
        <div className="evidence-col">
          <Evidence d={d} />
        </div>
      </div>
      {draftGuard.dialog}
    </section>
  )
}
