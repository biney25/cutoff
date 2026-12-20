import { HOSTED } from './hosted'
import { lazy, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Bookmark,
  Clock3,
  CloudFog,
  FileText,
  MailCheck,
  RotateCcw,
  Save,
  ShieldCheck,
  UsersRound,
} from 'lucide-react'
import { sample, steps } from '../../packages/domain/practice'
import { dateTime, local, shortDate, DAY } from '../../packages/domain/time'
import { termsOf, type Terms } from '../../packages/domain/types'
import { checked } from '../../packages/domain/work'
import { labels } from '../../packages/contracts/input'
import { command, get } from './api'
import { blank, useApp, type Screen } from './context'
import { Button, Choice, Confirm, Notice, Page, TextField, Title, useWrite, Back } from './ui'
import { WorkspaceContext, useClock, type View, type Workspace } from './workspace'
import { Decisions, MessageEditor } from './decisions'
import { BookingForm, BookingList } from './booking'
import { Compare } from './compare'
import { Intake, ArrivalForm } from './intake'

const Handoff = lazy(() => import('./handoff'))

export function Example() {
  const { username, setReturn, setGuest } = useApp()
  const go = useNavigate()
  const loc = useLocation()
  const [time, setTime] = useState('19:00')
  const [adjusted, moving] = useState(false),
    [ride, independent] = useState(true)
  const plan = sample(time, adjusted, ride)
  const view: View = loc.state?.view ?? 'decisions'
  const current = loc.state?.selected as string | undefined
  const goto: Workspace['goto'] = (view, selected, replace) =>
    go('/sample', { state: { view, selected }, replace })
  const context: Workspace = {
    plan,
    mode: 'sample',
    now: steps[0].ms,
    role: 'owner',
    fresh: true,
    trusted: true,
    goto,
    current,
  }
  function reset() {
    setTime('19:00')
    moving(false)
    independent(true)
    goto('decisions', undefined, true)
  }
  if (new URLSearchParams(loc.search).get('handoff') === '1') return <Handoff />
  const detail = view === 'detail'
  return (
    <WorkspaceContext.Provider value={context}>
      <Page className="example-page">
        <div className="mode-strip">
          <span>
            <Clock3 size={16} />
            Practice trip · simulated time
          </span>
          <b>19 Dec 2026 · 16:48 IST</b>
        </div>
        <div className="spread example-head">
          <div>
            <h1 tabIndex={-1}>
              {detail
                ? 'Booking details'
                : view === 'compare'
                  ? 'Compare arrivals'
                  : view === 'message'
                    ? 'Message preview'
                    : 'Delhi in the fog'}
            </h1>
            <p className="fine">
              <CloudFog size={17} />
              Example only · No sign-in or saved changes
            </p>
          </div>
          <div className="actions example-actions">
            {view === 'decisions' && (
              <Link className="btn secondary" to="/sample?handoff=1">
                <UsersRound size={16} /> Try the handoff
              </Link>
            )}
            <Button variant="text" onClick={reset} aria-label="Reset example">
              <RotateCcw size={16} />
              Reset<span>example</span>
            </Button>
          </div>
        </div>
        {view === 'compare' ? (
          <Compare
            switchExample={(time, ride) => {
              setTime(time)
              independent(ride)
              goto('decisions')
            }}
          />
        ) : view === 'message' ? (
          <MessageEditor />
        ) : (
          <Decisions
            detail={detail}
            extra={
              <div className="sample-controls">
                <div className="toggle-set" role="group" aria-label="Example pickup rule">
                  <button aria-pressed={!adjusted} onClick={() => moving(false)}>
                    Fixed pickup
                  </button>
                  <button aria-pressed={adjusted} onClick={() => moving(true)}>
                    Follows flight
                  </button>
                </div>
                {adjusted && <p className="hint">The driver has the flight details.</p>}
              </div>
            }
          />
        )}
        <div className="sample-next">
          <div>
            <h3>Try another delay</h3>
            <p>
              {HOSTED
                ? 'Try a fictional arrival and booking terms. Your check stays in this tab.'
                : 'Check fictional plans, or save a fresh practice trip starting at the original 17:15 arrival.'}
            </p>
          </div>
          <div className="actions">
            {!HOSTED && (
              <Button
                variant="secondary"
                onClick={() => {
                  setReturn('/trips')
                  go(username ? '/trips' : '/sign-in', { state: { practice: true } })
                }}
              >
                <Bookmark size={16} />
                Save a practice trip
              </Button>
            )}
            <Button
              onClick={() => {
                setGuest(blank())
                go('/check')
              }}
            >
              Check my own plans <ArrowRight size={16} />
            </Button>
          </div>
        </div>
      </Page>
    </WorkspaceContext.Provider>
  )
}

function useGuestClock() {
  const [origin, setOrigin] = useState<{ time: number; point: number; skew: boolean } | null>(null)
  const tick = useClock(0)
  const [off, offline] = useState(!navigator.onLine)
  const id = useRef(0)
  async function refresh() {
    if (HOSTED) return
    const index = ++id.current
    try {
      const { now } = await get<{ now: number }>('/time')
      if (index === id.current) {
        setOrigin({ time: now, point: performance.now(), skew: Math.abs(Date.now() - now) > 60000 })
        offline(false)
      }
    } catch {
      if (index === id.current) offline(true)
    }
  }
  useEffect(() => {
    if (HOSTED) return
    void refresh()
    function focus() {
      if (!document.hidden) void refresh()
    }
    function lost() {
      offline(true)
    }
    window.addEventListener('focus', focus)
    window.addEventListener('online', focus)
    window.addEventListener('offline', lost)
    document.addEventListener('visibilitychange', focus)
    const cancel = () => {
      id.current++
    }
    return () => {
      cancel()
      window.removeEventListener('focus', focus)
      window.removeEventListener('online', focus)
      window.removeEventListener('offline', lost)
      document.removeEventListener('visibilitychange', focus)
    }
  }, [])
  const trusted = !origin?.skew
  const now = off || !origin ? Date.now() : origin.time + Math.floor(Math.max(0, tick - origin.point))
  return { now, trusted, refresh, device: off || !origin }
}
function SaveCheck({ back }: { back: () => void }) {
  const { username, guest, setGuest, setReturn } = useApp()
  const go = useNavigate()
  const plan = guest.plan
  const [place, name] = useState(plan.place)
  const [title, setTitle] = useState(
    plan.title || (plan.place && plan.arrival ? `${plan.place} · ${shortDate(plan.arrival.date)}` : ''),
  )
  const [cause, setCause] = useState(plan.cause)
  const [discard, agree] = useState(false),
    [consent, allow] = useState(false),
    [error, fail] = useState('')
  const pending = guest.queue.length + guest.leftover.length
  const write = useWrite((r) => {
    setGuest({ ...blank(), savedId: r.trip.id })
    go('/check', { replace: true, state: { screen: 'kept' } })
  })
  function submit() {
    if (!plan.arrival) return
    const result = labels.safeParse({ title, place, cause })
    if (!result.success) {
      fail('Add a trip title and city. Remove personal details from all fields.')
      return
    }
    if (!username) {
      if (!consent) return
      setGuest({ ...blank(), plan: { ...plan, ...result.data }, transferUntil: Date.now() + 600000 })
      setReturn('/check')
      go('/sign-in')
    } else
      void write.run(
        command('/trips', {
          ...result.data,
          arrival: plan.arrival,
          baseline: plan.baseline ?? plan.arrival,
          bookings: plan.bookings.map(termsOf),
        }),
      )
  }
  return (
    <div className="stack">
      <div>
        <Back onClick={back}>Your check</Back>
        <Title
          kicker="Review before saving"
          sub="Only the reviewed details below will be saved. No one else gets access until you invite them."
        >
          Keep this trip
        </Title>
      </div>
      {!plan.arrival ? (
        <Notice tone="warn">
          Confirm your arrival before saving.{' '}
          <Button variant="text" onClick={() => go('/check', { state: { screen: 'arrival' } })}>
            Add arrival
          </Button>
        </Notice>
      ) : (
        <>
          <div className="panel stack">
            <TextField
              label="Trip title"
              value={title}
              maxLength={60}
              onChange={(e) => setTitle(e.target.value)}
            />
            <div className="fields">
              <TextField
                label="Arrival city"
                value={place}
                maxLength={60}
                onChange={(e) => name(e.target.value)}
              />
              <TextField
                label="Cause · optional"
                value={cause}
                maxLength={60}
                onChange={(e) => setCause(e.target.value)}
              />
            </div>
            <p>
              <b>Arrival</b> · {dateTime(plan.arrival)}
            </p>
            {plan.arrival.ms < Date.now() && (
              <Notice tone="warn">Your estimate is already in the past. Check its date before saving.</Notice>
            )}
            <p className="hint">
              Expires 30 days after saving, around{' '}
              {shortDate(local(Date.now() + DAY * 30, plan.arrival.zone).date, true)}.
            </p>
          </div>
          <h2>What stays with the trip</h2>
          {plan.bookings.map((b) => (
            <article key={b.id} className="panel stack tight">
              <h3>{b.label}</h3>
              <blockquote>{b.source || 'No terms supplied'}</blockquote>
              <p>
                {b.required ? 'Arrive by ' + dateTime(b.required) : 'No fixed arrival'} ·{' '}
                {b.rule
                  ? (['by', 'least'].includes(b.rule.op) ? 'Act by ' : 'Act before ') + dateTime(b.rule.at)
                  : 'No checked action deadline'}
              </p>
              {b.minutes !== null && (
                <p>
                  {b.minutes} min · {b.route} · {b.independent ? 'Independent' : 'Conditional'}
                </p>
              )}
            </article>
          ))}
          {!plan.bookings.length && <p>Only your trip and arrival. Add bookings later.</p>}
          {!!pending && (
            <Choice checked={discard} onChange={agree}>
              Discard {pending} unreviewed {pending === 1 ? 'item' : 'items'} before continuing.
            </Choice>
          )}
          <Notice>
            Chat, audio, unsent drafts and clipboard activity stay out of saved trips. Nothing will be marked
            sent. If you already acted, record it before inviting someone.
          </Notice>
          {!username ? (
            <Choice checked={consent} onChange={allow}>
              Keep this reviewed subset in this tab’s memory for up to ten minutes while I sign in. Reloading
              loses the check.
            </Choice>
          ) : (
            <p>
              Saving privately as <b>{username}</b>.
            </p>
          )}
          {error && <Notice tone="error">{error}</Notice>}
          {write.notice}
          <Button
            disabled={(!!pending && !discard) || (!username && !consent)}
            onClick={submit}
            busy={write.busy && 'Saving…'}
          >
            <Save size={17} />
            {username ? 'Save trip' : 'Continue to sign in'}
          </Button>
        </>
      )}
    </div>
  )
}
export function Check() {
  const { guest, setGuest } = useApp()
  const loc = useLocation(),
    go = useNavigate()
  const { queue, plan, leftover } = guest
  const clock = useGuestClock()
  const [reset, ask] = useState(false)
  const [notice, notify] = useState('')
  const screen = (loc.state?.screen as Screen | View | undefined) ?? 'setup'
  const current = loc.state?.selected
  const goto: Workspace['goto'] = (view, selected, replace = false) => {
    go(loc.pathname, { state: { screen: view, selected }, replace })
  }
  const waiting = queue.length
  function useBooking(b: Terms) {
    const id = current ?? crypto.randomUUID()
    const item = checked(b, id, 'owner', clock.now)
    const bookings = !b.label
      ? plan.bookings.filter((x) => x.id !== id)
      : current
        ? plan.bookings.map((x) => (x.id === id ? item : x))
        : [...plan.bookings, item]
    setGuest({
      ...guest,
      plan: { ...plan, bookings },
      input: '',
      intake: undefined,
      queue: screen === 'review' ? queue.slice(1) : queue,
      fromSpeech: false,
    })
    notify(b.label ? 'Booking reviewed. Nothing is saved yet.' : 'Booking removed.')
    goto(b.label ? 'decisions' : 'bookings', undefined, true)
  }
  const context: Workspace = {
    plan,
    current,
    mode: 'check',
    role: 'owner',
    now: clock.now,
    goto,
    fresh: true,
    trusted: clock.trusted,
    waiting,
    applyLocal: (plan) => setGuest((g) => ({ ...g, plan })),
  }
  const working =
    screen === 'decisions' || screen === 'detail' || screen === 'message' || screen === 'compare'
  if (screen === 'setup') return <Intake />
  if (screen === 'arrival') return <ArrivalForm />
  if (screen === 'kept' && guest.savedId)
    return (
      <Page narrow>
        <Title
          art="folio"
          kicker="Saved privately"
          sub="If you already contacted a provider, record it on the decision before handing it over."
        >
          Your trip is saved
        </Title>
        <div className="actions">
          <Link className="btn primary" to={'/trips/' + guest.savedId}>
            Continue alone
          </Link>
          <Link className="btn secondary" to={'/trips/' + guest.savedId + '/people'}>
            <UsersRound size={16} />
            Invite a companion
          </Link>
        </div>
      </Page>
    )
  return (
    <WorkspaceContext.Provider value={context}>
      <Page narrow={!working}>
        <div className="mode-strip temporary">
          <span>
            <Clock3 size={16} />
            Temporary check · unsaved
          </span>
          <span>
            {clock.device ? 'Device time' : 'Service time'} ·{' '}
            {local(clock.now, plan.arrival?.zone || Intl.DateTimeFormat().resolvedOptions().timeZone).time}
          </span>
        </div>
        {!clock.trusted && (
          <Notice tone="warn">
            Your device clock differs by over a minute. Check it before relying on a countdown.{' '}
            <Button variant="text" onClick={clock.refresh}>
              Refresh time
            </Button>
          </Notice>
        )}
        {working && (
          <>
            <Title
              kicker={plan.place}
              action={
                !HOSTED && (
                  <Button variant="text" onClick={clock.refresh}>
                    <RotateCcw size={16} />
                    Refresh time
                  </Button>
                )
              }
            >
              {screen === 'compare'
                ? 'Compare arrivals'
                : screen === 'detail'
                  ? 'Booking details'
                  : screen === 'message'
                    ? 'Message draft'
                    : 'Your decisions'}
            </Title>
            {plan.arrival && plan.arrival.ms < clock.now && (
              <Notice tone="warn">The arrival estimate is in the past. Check the date before acting.</Notice>
            )}
            {notice && (
              <div className="fine review-note" role="status">
                <ShieldCheck size={16} />
                {notice}
              </div>
            )}
          </>
        )}
        {!!leftover.length && (
          <details className="leftovers">
            <summary>{leftover.length} unmatched or skipped · review these words</summary>
            {leftover.map((text, i) => (
              <blockquote key={i}>{text}</blockquote>
            ))}
            <p>Copy the controlling line to a new booking when you have room.</p>
          </details>
        )}
        {screen === 'review' && !waiting ? (
          <BookingList />
        ) : screen === 'new' || screen === 'review' || screen === 'edit' ? (
          <BookingForm
            key={loc.key}
            piece={screen === 'review' ? queue[0] : undefined}
            save={useBooking}
            skip={
              screen === 'review'
                ? () => {
                    setGuest({
                      ...guest,
                      input: '',
                      intake: undefined,
                      fromSpeech: false,
                      queue: queue.slice(1),
                      leftover: [...leftover, queue[0].text],
                    })
                    goto(queue.length > 1 ? 'review' : 'decisions', undefined, true)
                  }
                : undefined
            }
            cancel={() => goto(screen === 'edit' ? 'detail' : 'bookings', current)}
          />
        ) : screen === 'bookings' ? (
          <BookingList>
            {!!waiting && (
              <Button onClick={() => goto('review')}>
                <FileText size={16} />
                Review {waiting} remaining
              </Button>
            )}
          </BookingList>
        ) : screen === 'save' && !HOSTED ? (
          <SaveCheck back={() => goto('decisions')} />
        ) : screen === 'message' ? (
          <MessageEditor />
        ) : screen === 'compare' && plan.arrival ? (
          <Compare />
        ) : (
          <Decisions detail={screen === 'detail'} />
        )}
        <div className="light-foot">
          {screen !== 'bookings' && (
            <Button variant="text" onClick={() => goto('bookings')}>
              <FileText size={16} />
              All bookings
            </Button>
          )}
          {screen !== 'decisions' && (
            <Button variant="text" onClick={() => goto('decisions')}>
              Decisions
            </Button>
          )}
          {!HOSTED && screen === 'bookings' && plan.arrival && (
            <Button variant="text" onClick={() => goto('save')}>
              <MailCheck size={17} />
              Save trip
            </Button>
          )}
          <Button variant="text" onClick={() => ask(true)}>
            Start over
          </Button>
        </div>
        {reset && (
          <Confirm
            title="Clear this temporary check?"
            cancel={() => ask(false)}
            confirm={() => {
              ask(false)
              setGuest(blank())
              goto('setup', undefined, true)
            }}
          >
            <p>This discards your arrival, bookings and unsaved work.</p>
          </Confirm>
        )}
      </Page>
    </WorkspaceContext.Provider>
  )
}
